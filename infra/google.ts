/**
 * Cliente do Google: o fluxo OAuth 2.0 de aplicativo web e a leitura do Gmail.
 * Os endereços podem ser trocados por variáveis de ambiente, o que permite
 * apontar para um serviço local nos testes.
 */

export const GMAIL_READONLY_SCOPE =
  "https://www.googleapis.com/auth/gmail.readonly";

const TIMEOUT_MS = 15_000;

export type GoogleErrorKind =
  | "invalid_grant"
  | "invalid_client"
  | "unauthorized"
  | "forbidden"
  | "rate_limited"
  | "unavailable";

/** Falha ao falar com o Google. Os models traduzem para os erros públicos. */
export class GoogleError extends Error {
  readonly kind: GoogleErrorKind;

  constructor(kind: GoogleErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "GoogleError";
    this.kind = kind;
  }
}

export type GoogleTokens = {
  accessToken: string;
  /** Momento em que o token de acesso deixa de valer (ISO 8601). */
  expiresAt: string;
  /** Só vem na primeira troca do código; é o que permite renovar o acesso. */
  refreshToken: string | null;
  scopes: string[];
};

export type GmailThreadSummary = { id: string; historyId: string };

export type GmailMessage = {
  id: string;
  labelIds?: string[];
  snippet?: string;
  /** Data de recebimento, em milissegundos, como texto. */
  internalDate?: string;
  payload?: { headers?: { name: string; value: string }[] };
};

export type GmailThread = {
  id: string;
  historyId: string;
  messages?: GmailMessage[];
};

function getEndpoints() {
  return {
    auth:
      process.env.GOOGLE_AUTH_URL ??
      "https://accounts.google.com/o/oauth2/v2/auth",
    token:
      process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token",
    revoke:
      process.env.GOOGLE_REVOKE_URL ?? "https://oauth2.googleapis.com/revoke",
    gmail: (
      process.env.GMAIL_API_URL ?? "https://gmail.googleapis.com"
    ).replace(/\/+$/, ""),
  };
}

function getClient(): { id: string; secret: string } | null {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;

  return id && secret ? { id, secret } : null;
}

function isConfigured(): boolean {
  return getClient() !== null;
}

function requireClient(): { id: string; secret: string } {
  const client = getClient();
  if (!client) {
    throw new GoogleError(
      "invalid_client",
      "GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET não estão configurados.",
    );
  }
  return client;
}

/** Endereço da tela de consentimento do Google. */
function getAuthorizationUrl(input: {
  redirectUri: string;
  state: string;
  codeChallenge: string;
  loginHint?: string;
}): string {
  const url = new URL(getEndpoints().auth);

  url.search = new URLSearchParams({
    client_id: requireClient().id,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: GMAIL_READONLY_SCOPE,
    // `offline` pede o refresh token; `consent` garante que ele venha mesmo
    // quando a conta já autorizou o app antes.
    access_type: "offline",
    prompt: "consent",
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
    ...(input.loginHint ? { login_hint: input.loginHint } : {}),
  }).toString();

  return url.href;
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new GoogleError("unavailable", "Sem resposta do Google.", error);
  }
}

async function requestTokens(
  params: Record<string, string>,
): Promise<GoogleTokens> {
  const client = requireClient();
  const response = await send(getEndpoints().token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...params,
      client_id: client.id,
      client_secret: client.secret,
    }),
  });

  if (!response.ok) {
    const body: { error?: string } = await response.json().catch(() => ({}));

    if (body.error === "invalid_grant") {
      throw new GoogleError("invalid_grant", "A autorização não vale mais.");
    }
    if (
      body.error === "invalid_client" ||
      body.error === "unauthorized_client"
    ) {
      throw new GoogleError("invalid_client", "O Google recusou o cliente.");
    }
    throw new GoogleError(
      "unavailable",
      `O Google respondeu com o status ${response.status}.`,
    );
  }

  const body: {
    access_token: string;
    expires_in: number;
    refresh_token?: string;
    scope?: string;
  } = await response.json();

  return {
    accessToken: body.access_token,
    expiresAt: new Date(Date.now() + body.expires_in * 1000).toISOString(),
    refreshToken: body.refresh_token ?? null,
    scopes: (body.scope ?? "").split(" ").filter(Boolean),
  };
}

/** Troca o código que voltou do consentimento pelos tokens. */
function exchangeCode(input: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<GoogleTokens> {
  return requestTokens({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
  });
}

/** Pede um token de acesso novo. `invalid_grant` = acesso revogado ou expirado. */
function refreshAccessToken(refreshToken: string): Promise<GoogleTokens> {
  return requestTokens({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

/** Avisa o Google que o acesso não será mais usado. Falha aqui não impede nada. */
async function revokeToken(token: string): Promise<void> {
  try {
    const response = await send(getEndpoints().revoke, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
    await response.body?.cancel();
  } catch {
    // O acesso também pode ser removido na conta do Google.
  }
}

async function gmailRequest<Body>(
  accessToken: string,
  path: string,
): Promise<Body> {
  const response = await send(`${getEndpoints().gmail}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.ok) return response.json();

  const body: { error?: { status?: string; errors?: { reason?: string }[] } } =
    await response.json().catch(() => ({}));
  const reasons = body.error?.errors?.map(({ reason }) => reason) ?? [];

  if (response.status === 401) {
    throw new GoogleError(
      "unauthorized",
      "O Google recusou o token de acesso.",
    );
  }
  if (
    response.status === 429 ||
    body.error?.status === "RESOURCE_EXHAUSTED" ||
    reasons.some((reason) => reason?.toLowerCase().includes("ratelimit"))
  ) {
    throw new GoogleError("rate_limited", "Cota da API do Gmail atingida.");
  }
  if (response.status === 403) {
    throw new GoogleError("forbidden", "O acesso ao Gmail não foi permitido.");
  }
  throw new GoogleError(
    "unavailable",
    `O Gmail respondeu com o status ${response.status}.`,
  );
}

/** O endereço da conta dona do token. */
async function getProfile(
  accessToken: string,
): Promise<{ emailAddress: string }> {
  return gmailRequest(accessToken, "/gmail/v1/users/me/profile");
}

/** As conversas mais recentes da caixa de entrada (só os identificadores). */
async function listInboxThreads(
  accessToken: string,
  maxResults: number,
): Promise<GmailThreadSummary[]> {
  const body = await gmailRequest<{ threads?: GmailThreadSummary[] }>(
    accessToken,
    `/gmail/v1/users/me/threads?labelIds=INBOX&maxResults=${maxResults}`,
  );

  // Caixa vazia: a API omite o campo `threads`.
  return body.threads ?? [];
}

/** Uma conversa com os cabeçalhos das mensagens, sem o corpo. */
function getThread(
  accessToken: string,
  threadId: string,
): Promise<GmailThread> {
  return gmailRequest(
    accessToken,
    `/gmail/v1/users/me/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`,
  );
}

const google = {
  isConfigured,
  getAuthorizationUrl,
  exchangeCode,
  refreshAccessToken,
  revokeToken,
  getProfile,
  listInboxThreads,
  getThread,
};

export default google;
