import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";

/**
 * Serviço local que responde como a API REST do GitHub, só no que o bord usa:
 * `GET /user` e `GET /issues`. O servidor de testes do bord aponta para ele
 * por `GITHUB_API_URL`. Os testes dizem o que cada token enxerga pelos
 * endpoints `/__control`.
 */

export type FakeGitHubIssue = {
  id: number;
  number: number;
  title: string;
  state: string;
  html_url: string;
  comments: number;
  created_at: string;
  updated_at: string;
  user: { login: string };
  assignees: { login: string }[];
  labels: { name: string; color: string }[];
  repository: { full_name: string };
  repository_url: string;
  pull_request?: { html_url: string };
};

export type FakeGitHubToken = {
  user: { id: number; login: string; name: string | null; html_url: string };
  /** Cabeçalho `X-OAuth-Scopes` (tokens clássicos). Omitido: não é enviado. */
  scopes?: string;
  /** Cabeçalho `github-authentication-token-expiration`. */
  expiration?: string;
  issues?: Partial<
    Record<"assigned" | "created" | "mentioned", FakeGitHubIssue[]>
  >;
  /** Comportamento de `GET /issues` para este token. */
  issuesBehavior?: "ok" | "forbidden" | "rate_limited" | "server_error";
  /** Comportamento de `GET /user` para este token. */
  userBehavior?: "ok" | "server_error";
};

export type FakeGitHubState = {
  tokens: Record<string, FakeGitHubToken>;
  /** Teto de itens por página, para exercitar a paginação com poucos dados. */
  maxPerPage?: number;
};

export type FakeGitHubRequest = {
  method: string;
  path: string;
  authorization: string | null;
  apiVersion: string | null;
  userAgent: string | null;
};

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

export async function startGitHubServer(
  host: string,
  port: number,
): Promise<{ stop: () => Promise<void> }> {
  let state: FakeGitHubState = { tokens: {} };
  let requests: FakeGitHubRequest[] = [];

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", `http://${host}:${port}`);
    const send = (
      status: number,
      body: unknown,
      headers: Record<string, string> = {},
    ) => {
      response.writeHead(status, { ...JSON_HEADERS, ...headers });
      response.end(JSON.stringify(body));
    };

    // Controle, usado só pelos testes.
    if (url.pathname === "/__control/state" && request.method === "PUT") {
      state = JSON.parse(await readBody(request));
      requests = [];
      return send(200, { ok: true });
    }
    if (url.pathname === "/__control/requests" && request.method === "GET") {
      return send(200, requests);
    }

    const authorization = request.headers.authorization ?? null;
    requests.push({
      method: request.method ?? "",
      path: `${url.pathname}${url.search}`,
      authorization,
      apiVersion: headerValue(request, "x-github-api-version"),
      userAgent: headerValue(request, "user-agent"),
    });

    const token = state.tokens[authorization?.replace(/^Bearer /, "") ?? ""];
    if (!token) {
      return send(401, {
        message: "Bad credentials",
        documentation_url: "https://docs.github.com/rest",
        status: "401",
      });
    }

    const rateLimitHeaders = {
      "X-RateLimit-Limit": "5000",
      "X-RateLimit-Remaining": "4999",
      "X-RateLimit-Reset": String(Math.floor(Date.now() / 1000) + 3600),
    };

    if (url.pathname === "/user" && request.method === "GET") {
      if (token.userBehavior === "server_error") {
        return send(500, { message: "Server Error" });
      }

      return send(200, token.user, {
        ...rateLimitHeaders,
        ...(token.scopes === undefined
          ? {}
          : { "X-OAuth-Scopes": token.scopes }),
        ...(token.expiration === undefined
          ? {}
          : { "github-authentication-token-expiration": token.expiration }),
      });
    }

    if (url.pathname === "/issues" && request.method === "GET") {
      switch (token.issuesBehavior) {
        case "forbidden":
          return send(
            403,
            { message: "Resource not accessible by personal access token" },
            rateLimitHeaders,
          );
        case "rate_limited":
          return send(
            403,
            { message: "API rate limit exceeded" },
            {
              "X-RateLimit-Limit": "5000",
              "X-RateLimit-Remaining": "0",
              // Sempre às 12:00 UTC de amanhã, para a mensagem ser previsível.
              "X-RateLimit-Reset": String(nextNoonUtc()),
            },
          );
        case "server_error":
          return send(502, { message: "Bad Gateway" });
      }

      const filter = url.searchParams.get("filter") ?? "assigned";
      const all = token.issues?.[filter as "assigned"] ?? [];
      const open = all.filter(
        (issue) =>
          (url.searchParams.get("state") ?? "open") === "all" ||
          issue.state === (url.searchParams.get("state") ?? "open"),
      );

      const perPage = Math.min(
        Number(url.searchParams.get("per_page") ?? 30),
        state.maxPerPage ?? 100,
      );
      const page = Number(url.searchParams.get("page") ?? 1);
      const items = open.slice((page - 1) * perPage, page * perPage);

      const headers: Record<string, string> = { ...rateLimitHeaders };
      if (page * perPage < open.length) {
        const next = new URL(url);
        next.searchParams.set("page", String(page + 1));
        headers.Link = `<${next.href}>; rel="next"`;
      }

      return send(200, items, headers);
    }

    return send(404, { message: "Not Found" });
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

function headerValue(request: IncomingMessage, name: string): string | null {
  const value = request.headers[name];
  return typeof value === "string" ? value : null;
}

function nextNoonUtc(): number {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(12, 0, 0, 0);
  return Math.floor(date.getTime() / 1000);
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}
