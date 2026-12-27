import { createHash } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";

/**
 * Serviço local que responde como o Google, só no que o bord usa: o fluxo
 * OAuth 2.0 (consentimento, troca e renovação de tokens, revogação) e a
 * leitura do Gmail (perfil e conversas da caixa de entrada). O servidor de
 * testes do bord aponta para ele pelas variáveis `GOOGLE_*_URL` e
 * `GMAIL_API_URL`. Os testes controlam as contas pelos endpoints `/__control`.
 */

export type FakeGmailMessage = {
  id: string;
  from: string;
  subject: string;
  /** Data de recebimento, em ISO 8601. */
  date: string;
  snippet: string;
  unread?: boolean;
  /**
   * Rótulos da mensagem. Padrão: `INBOX`, mais `UNREAD` se `unread`. Serve para
   * respostas enviadas (`SENT`) e rascunhos (`DRAFT`) dentro da conversa.
   */
  labels?: string[];
};

export type FakeGmailThread = {
  id: string;
  historyId: string;
  messages: FakeGmailMessage[];
};

export type FakeGoogleAccount = {
  threads?: FakeGmailThread[];
  /** Escopos concedidos no consentimento. Padrão: leitura do Gmail. */
  grantedScope?: string;
  /** Simula o Google não devolvendo o refresh token. */
  omitRefreshToken?: boolean;
  /** O usuário removeu o acesso do app: renovar falha com `invalid_grant`. */
  revoked?: boolean;
  gmailBehavior?:
    | "ok"
    | "rate_limited"
    | "server_error"
    /** A API do Gmail não foi ativada no projeto do Google Cloud. */
    | "api_disabled"
    /** O token não tem o escopo do Gmail. */
    | "insufficient_scope"
    /** Cota diária, que o Google devolve como 403. */
    | "daily_limit"
    /** Recusa por política do domínio (Workspace). */
    | "refused"
    /** Resposta 200 cortada no meio. */
    | "broken_body";
};

export type FakeGoogleState = {
  accounts: Record<string, FakeGoogleAccount>;
  /** Conta que "clica em permitir" na tela de consentimento; `null` recusa. */
  consentAs?: string | null;
  /** Validade dos tokens de acesso, em segundos. */
  accessTokenLifetime?: number;
};

export type FakeGoogleRequest = {
  method: string;
  path: string;
  authorization: string | null;
  /** Corpo de formulário, para os endpoints de token. */
  form: Record<string, string>;
};

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

export async function startGoogleServer(
  host: string,
  port: number,
  client: { id: string; secret: string },
): Promise<{ stop: () => Promise<void> }> {
  let state: FakeGoogleState = { accounts: {} };
  let requests: FakeGoogleRequest[] = [];
  let sequence = 0;

  const codes = new Map<
    string,
    { email: string; redirectUri: string; codeChallenge: string }
  >();
  const refreshTokens = new Map<string, string>();
  const accessTokens = new Map<string, string>();
  const revokedTokens = new Set<string>();

  function issueAccessToken(email: string): string {
    const token = `at_${++sequence}`;
    accessTokens.set(token, email);
    return token;
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", `http://${host}:${port}`);
    const method = request.method ?? "";
    const send = (
      status: number,
      body: unknown,
      headers: Record<string, string> = {},
    ) => {
      response.writeHead(status, { ...JSON_HEADERS, ...headers });
      response.end(body === null ? undefined : JSON.stringify(body));
    };

    // Controle, usado só pelos testes.
    if (url.pathname === "/__control/state" && method === "PUT") {
      state = JSON.parse(await readBody(request));
      requests = [];
      codes.clear();
      refreshTokens.clear();
      accessTokens.clear();
      revokedTokens.clear();
      return send(200, { ok: true });
    }
    if (url.pathname === "/__control/state" && method === "PATCH") {
      // Mescla no estado atual, sem invalidar os tokens já emitidos.
      const patch: FakeGoogleState = JSON.parse(await readBody(request));
      state = {
        ...state,
        ...patch,
        accounts: { ...state.accounts, ...patch.accounts },
      };
      requests = [];
      return send(200, { ok: true });
    }
    if (
      url.pathname === "/__control/expire-access-tokens" &&
      method === "POST"
    ) {
      accessTokens.clear();
      return send(200, { ok: true });
    }
    if (url.pathname === "/__control/requests" && method === "GET") {
      return send(200, requests);
    }
    if (url.pathname === "/__control/revoked-tokens" && method === "GET") {
      return send(200, [...revokedTokens]);
    }

    const rawBody = method === "POST" ? await readBody(request) : "";
    const form = Object.fromEntries(new URLSearchParams(rawBody));
    const authorization = request.headers.authorization ?? null;
    requests.push({
      method,
      path: `${url.pathname}${url.search}`,
      authorization,
      form,
    });

    // Tela de consentimento: responde como se o usuário já tivesse decidido.
    if (url.pathname === "/o/oauth2/v2/auth" && method === "GET") {
      const redirectUri = url.searchParams.get("redirect_uri");
      if (
        url.searchParams.get("client_id") !== client.id ||
        url.searchParams.get("response_type") !== "code" ||
        !redirectUri
      ) {
        return send(400, { error: "invalid_request" });
      }

      const back = new URL(redirectUri);
      back.searchParams.set("state", url.searchParams.get("state") ?? "");

      const email = state.consentAs;
      if (!email || !state.accounts[email]) {
        back.searchParams.set("error", "access_denied");
      } else {
        const code = `code_${++sequence}`;
        codes.set(code, {
          email,
          redirectUri,
          codeChallenge: url.searchParams.get("code_challenge") ?? "",
        });
        back.searchParams.set("code", code);
      }

      response.writeHead(302, { Location: back.href });
      return response.end();
    }

    if (url.pathname === "/token" && method === "POST") {
      if (
        form.client_id !== client.id ||
        form.client_secret !== client.secret
      ) {
        return send(401, { error: "invalid_client" });
      }
      const expiresIn = state.accessTokenLifetime ?? 3600;

      if (form.grant_type === "authorization_code") {
        const pending = codes.get(form.code);
        codes.delete(form.code);

        const challenge = createHash("sha256")
          .update(form.code_verifier ?? "")
          .digest("base64url");
        if (
          !pending ||
          pending.redirectUri !== form.redirect_uri ||
          pending.codeChallenge !== challenge
        ) {
          return send(400, {
            error: "invalid_grant",
            error_description: "Bad Request",
          });
        }

        const account = state.accounts[pending.email];
        const refreshToken = `rt_${++sequence}`;
        refreshTokens.set(refreshToken, pending.email);

        return send(200, {
          access_token: issueAccessToken(pending.email),
          expires_in: expiresIn,
          scope: account.grantedScope ?? GMAIL_SCOPE,
          token_type: "Bearer",
          ...(account.omitRefreshToken ? {} : { refresh_token: refreshToken }),
        });
      }

      if (form.grant_type === "refresh_token") {
        const email = refreshTokens.get(form.refresh_token);
        if (
          !email ||
          revokedTokens.has(form.refresh_token) ||
          state.accounts[email]?.revoked
        ) {
          return send(400, {
            error: "invalid_grant",
            error_description: "Token has been expired or revoked.",
          });
        }

        return send(200, {
          access_token: issueAccessToken(email),
          expires_in: expiresIn,
          scope: state.accounts[email].grantedScope ?? GMAIL_SCOPE,
          token_type: "Bearer",
        });
      }

      return send(400, { error: "unsupported_grant_type" });
    }

    if (url.pathname === "/revoke" && method === "POST") {
      revokedTokens.add(form.token);
      return send(200, {});
    }

    if (url.pathname.startsWith("/gmail/v1/users/me/") && method === "GET") {
      const email = accessTokens.get(
        authorization?.replace(/^Bearer /, "") ?? "",
      );
      const account = email ? state.accounts[email] : undefined;
      if (!email || !account) {
        return send(401, {
          error: {
            code: 401,
            status: "UNAUTHENTICATED",
            message: "Invalid Credentials",
          },
        });
      }
      if (account.gmailBehavior === "rate_limited") {
        return send(429, {
          error: {
            code: 429,
            status: "RESOURCE_EXHAUSTED",
            errors: [{ reason: "rateLimitExceeded" }],
          },
        });
      }
      if (account.gmailBehavior === "server_error") {
        return send(503, { error: { code: 503, status: "UNAVAILABLE" } });
      }
      if (account.gmailBehavior === "api_disabled") {
        return send(403, {
          error: {
            code: 403,
            message:
              "Gmail API has not been used in project 1 before or it is disabled.",
            status: "PERMISSION_DENIED",
            errors: [{ domain: "usageLimits", reason: "accessNotConfigured" }],
            details: [{ reason: "SERVICE_DISABLED" }],
          },
        });
      }
      if (account.gmailBehavior === "insufficient_scope") {
        return send(403, {
          error: {
            code: 403,
            message: "Request had insufficient authentication scopes.",
            status: "PERMISSION_DENIED",
            errors: [{ domain: "global", reason: "insufficientPermissions" }],
            details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }],
          },
        });
      }
      if (account.gmailBehavior === "daily_limit") {
        return send(403, {
          error: {
            code: 403,
            errors: [{ domain: "usageLimits", reason: "dailyLimitExceeded" }],
          },
        });
      }
      if (account.gmailBehavior === "refused") {
        return send(403, {
          error: {
            code: 403,
            status: "PERMISSION_DENIED",
            errors: [{ domain: "global", reason: "domainPolicy" }],
          },
        });
      }
      if (account.gmailBehavior === "broken_body") {
        response.writeHead(200, JSON_HEADERS);
        return response.end('{"threads": [');
      }

      const threads = [...(account.threads ?? [])].sort(
        (a, b) => latestDate(b) - latestDate(a),
      );
      const resource = url.pathname.replace("/gmail/v1/users/me/", "");

      if (resource === "profile") {
        return send(200, {
          emailAddress: email,
          messagesTotal: threads.flatMap(({ messages }) => messages).length,
          threadsTotal: threads.length,
          historyId: "1",
        });
      }

      if (resource === "threads") {
        const maxResults = Number(url.searchParams.get("maxResults") ?? 100);
        const page = threads.slice(0, maxResults);

        // Como na API de verdade, caixa vazia vem sem o campo `threads`.
        return send(200, {
          ...(page.length > 0
            ? {
                threads: page.map(({ id, historyId, messages }) => ({
                  id,
                  historyId,
                  snippet: messages.at(-1)?.snippet ?? "",
                })),
              }
            : {}),
          resultSizeEstimate: page.length,
        });
      }

      if (resource.startsWith("threads/")) {
        const thread = threads.find(
          ({ id }) => id === decodeURIComponent(resource.slice(8)),
        );
        if (!thread) {
          return send(404, { error: { code: 404, status: "NOT_FOUND" } });
        }

        return send(200, {
          id: thread.id,
          historyId: thread.historyId,
          messages: thread.messages.map((message) => ({
            id: message.id,
            threadId: thread.id,
            labelIds: message.labels ?? [
              "INBOX",
              ...(message.unread ? ["UNREAD"] : []),
            ],
            snippet: message.snippet,
            internalDate: String(Date.parse(message.date)),
            payload: {
              headers: [
                { name: "From", value: message.from },
                { name: "Subject", value: message.subject },
              ],
            },
          })),
        });
      }
    }

    return send(404, { error: "not_found" });
  }

  const server: Server = createServer((request, response) => {
    void handle(request, response);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });

  return {
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

function latestDate(thread: FakeGmailThread): number {
  return Math.max(...thread.messages.map(({ date }) => Date.parse(date)));
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}
