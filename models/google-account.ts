import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import encryption from "@/infra/encryption";
import google, { GMAIL_READONLY_SCOPE, GoogleError } from "@/infra/google";
import connection, { type Connection } from "@/models/connection";

export type GoogleCredentials = {
  refresh_token: string;
  access_token: string;
  access_token_expires_at: string;
};

/** Por que uma tentativa de conectar não deu certo; vai para a URL de volta. */
export type GoogleConnectFailure =
  | "not_configured"
  | "access_denied"
  | "expired"
  | "state_mismatch"
  | "no_refresh_token"
  | "missing_scope"
  | "api_disabled"
  | "refused"
  | "invalid_client"
  | "unavailable";

export const AUTHORIZATION_COOKIE = "bord_google_oauth";
export const AUTHORIZATION_COOKIE_PATH = "/api/v1/connections/google";
export const AUTHORIZATION_MAX_AGE_SECONDS = 10 * 60;

const CALLBACK_PATH = "/api/v1/connections/google/callback";
const COOKIE_CONTEXT = "oauth:google";
/** Renova o token de acesso um pouco antes de ele vencer. */
const EXPIRY_MARGIN_MS = 60_000;

type PendingAuthorization = {
  state: string;
  codeVerifier: string;
  createdAt: number;
};

function getRedirectUri(origin: string): string {
  return `${origin}${CALLBACK_PATH}`;
}

/** O que a página Conexões precisa saber para oferecer o botão do Google. */
function getSetup(origin: string) {
  return {
    configured: google.isConfigured(),
    redirect_uri: getRedirectUri(origin),
  };
}

/**
 * Começa a conexão de uma conta: devolve o endereço do consentimento e o
 * conteúdo do cookie que amarra a volta a este navegador (`state`) e a esta
 * tentativa (PKCE). Devolve `null` se as credenciais do app não existem.
 */
function startAuthorization(input: {
  origin: string;
  loginHint?: string;
}): { url: string; cookie: string } | null {
  if (!google.isConfigured()) return null;

  const pending: PendingAuthorization = {
    state: randomBytes(32).toString("base64url"),
    codeVerifier: randomBytes(32).toString("base64url"),
    createdAt: Date.now(),
  };

  return {
    url: google.getAuthorizationUrl({
      redirectUri: getRedirectUri(input.origin),
      state: pending.state,
      codeChallenge: createHash("sha256")
        .update(pending.codeVerifier)
        .digest("base64url"),
      loginHint: input.loginHint,
    }),
    cookie: encryption.encrypt(JSON.stringify(pending), COOKIE_CONTEXT),
  };
}

/** Termina a conexão quando o Google devolve o usuário ao bord. */
async function finishAuthorization(input: {
  origin: string;
  code: string | null;
  state: string | null;
  error: string | null;
  cookie: string | undefined;
}): Promise<
  | { ok: true; connection: Connection }
  | { ok: false; reason: GoogleConnectFailure }
> {
  const fail = (reason: GoogleConnectFailure) =>
    ({ ok: false, reason }) as const;

  if (!google.isConfigured()) return fail("not_configured");

  const pending = readPendingAuthorization(input.cookie);
  if (!pending) return fail("expired");
  if (!input.state || !isSameText(input.state, pending.state)) {
    return fail("state_mismatch");
  }
  if (input.error || !input.code) return fail("access_denied");

  try {
    const tokens = await google.exchangeCode({
      code: input.code,
      redirectUri: getRedirectUri(input.origin),
      codeVerifier: pending.codeVerifier,
    });

    // O usuário pode desmarcar a permissão na tela de consentimento.
    if (!tokens.scopes.includes(GMAIL_READONLY_SCOPE)) {
      await google.revokeToken(tokens.refreshToken ?? tokens.accessToken);
      return fail("missing_scope");
    }
    if (!tokens.refreshToken) return fail("no_refresh_token");

    const profile = await google.getProfile(tokens.accessToken);
    const email = profile.emailAddress.toLowerCase();

    const saved = await connection.save<GoogleCredentials>({
      provider: "google",
      accountId: email,
      accountName: email,
      credentials: {
        refresh_token: tokens.refreshToken,
        access_token: tokens.accessToken,
        access_token_expires_at: tokens.expiresAt,
      },
      metadata: { scopes: tokens.scopes },
    });

    return { ok: true, connection: saved.connection };
  } catch (error) {
    if (!(error instanceof GoogleError)) throw error;

    switch (error.kind) {
      case "invalid_grant":
        return fail("expired");
      case "invalid_client":
        return fail("invalid_client");
      case "forbidden":
        return fail("missing_scope");
      case "api_disabled":
        return fail("api_disabled");
      case "refused":
        return fail("refused");
      default:
        return fail("unavailable");
    }
  }
}

function readPendingAuthorization(
  cookie: string | undefined,
): PendingAuthorization | null {
  if (!cookie) return null;

  try {
    const pending = JSON.parse(
      encryption.decrypt(cookie, COOKIE_CONTEXT),
    ) as PendingAuthorization;
    const age = Date.now() - pending.createdAt;

    return age >= 0 && age <= AUTHORIZATION_MAX_AGE_SECONDS * 1000
      ? pending
      : null;
  } catch {
    return null;
  }
}

function isSameText(received: string, expected: string): boolean {
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);

  return (
    receivedBytes.byteLength === expectedBytes.byteLength &&
    timingSafeEqual(receivedBytes, expectedBytes)
  );
}

/**
 * Token de acesso válido para uma conta, renovado quando está para vencer.
 * Se o Google não aceitar mais a autorização, a conta fica marcada para
 * reconectar e o erro sobe como `GoogleError("invalid_grant")`.
 */
async function getAccessToken(
  connectionId: string,
  { forceRefresh = false }: { forceRefresh?: boolean } = {},
): Promise<string> {
  const credentials =
    await connection.getCredentials<GoogleCredentials>(connectionId);

  const isFresh =
    Date.parse(credentials.access_token_expires_at) - Date.now() >
    EXPIRY_MARGIN_MS;
  if (isFresh && !forceRefresh) return credentials.access_token;

  try {
    const tokens = await google.refreshAccessToken(credentials.refresh_token);

    await connection.updateCredentials<GoogleCredentials>(connectionId, {
      // O Google pode trocar o refresh token; se não trocar, o atual continua.
      refresh_token: tokens.refreshToken ?? credentials.refresh_token,
      access_token: tokens.accessToken,
      access_token_expires_at: tokens.expiresAt,
    });

    return tokens.accessToken;
  } catch (error) {
    if (error instanceof GoogleError && error.kind === "invalid_grant") {
      await connection.markError(connectionId, RECONNECT_MESSAGE);
    }
    throw error;
  }
}

export const RECONNECT_MESSAGE =
  "O Google não aceita mais a autorização desta conta. Conecte de novo.";

/** Ao desconectar, avisa o Google. Nunca impede a desconexão. */
async function revokeAccess(connectionId: string): Promise<void> {
  try {
    const credentials =
      await connection.getCredentials<GoogleCredentials>(connectionId);
    await google.revokeToken(credentials.refresh_token);
  } catch {
    // Sem as credenciais não há o que revogar daqui.
  }
}

const googleAccount = {
  getSetup,
  startAuthorization,
  finishAuthorization,
  getAccessToken,
  revokeAccess,
};

export default googleAccount;
