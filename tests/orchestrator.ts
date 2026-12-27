import { request as httpRequest } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Client, type QueryResult, type QueryResultRow } from "pg";
import type { Board } from "@/models/board";
import type {
  FakeGitHubIssue,
  FakeGitHubRequest,
  FakeGitHubState,
} from "./fakes/github-server";
import type { FakeGoogleRequest, FakeGoogleState } from "./fakes/google-server";
import type { Connection, ConnectionProvider } from "@/models/connection";
import {
  COMPOSE_FILE,
  COMPOSE_PROJECT,
  DATABASE_PORT,
  DATABASE_URL,
  GITHUB_SERVER_URL,
  GOOGLE_SERVER_URL,
  PROJECT_ROOT,
  WEB_SERVER_URL,
} from "./environment";

const execFileAsync = promisify(execFile);

const WEB_SERVER_TIMEOUT_MS = 90_000;

async function waitForAllServices(): Promise<void> {
  await waitForWebServer();
}

/**
 * Espera o endpoint de status responder 200, o que só acontece com o Next
 * compilado e o banco aceitando conexões.
 */
async function waitForWebServer(): Promise<void> {
  const deadline = Date.now() + WEB_SERVER_TIMEOUT_MS;
  let lastFailure = "nenhuma resposta";

  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${WEB_SERVER_URL}/api/v1/status`);
      if (response.status === 200) return;
      lastFailure = `status HTTP ${response.status}`;
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }

  throw new Error(
    `O servidor web em ${WEB_SERVER_URL} não ficou pronto em ${WEB_SERVER_TIMEOUT_MS / 1000}s (${lastFailure}).`,
  );
}

async function isWebServerRunning(): Promise<boolean> {
  try {
    await fetch(WEB_SERVER_URL, { signal: AbortSignal.timeout(2_000) });
    return true;
  } catch {
    return false;
  }
}

async function compose(...args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(
    "docker",
    [
      "compose",
      "--project-name",
      COMPOSE_PROJECT,
      "--file",
      COMPOSE_FILE,
      ...args,
    ],
    {
      cwd: PROJECT_ROOT,
      env: { ...process.env, BORD_TEST_DATABASE_PORT: String(DATABASE_PORT) },
    },
  );
  return stdout;
}

/** Sobe o Postgres de testes e só retorna quando o healthcheck passa. */
async function startDatabase(): Promise<void> {
  await compose("up", "--detach", "--wait", "database");
}

/** Para o Postgres de testes mantendo os dados, para simular o banco fora do ar. */
async function stopDatabase(): Promise<void> {
  await compose("stop", "database");
}

/** Remove o container e o volume do Postgres de testes. */
async function removeDatabase(): Promise<void> {
  await compose("down", "--volumes");
}

/** Aplica as migrations pendentes no banco de testes. */
async function runPendingMigrations(): Promise<void> {
  await execFileAsync("npm", ["run", "migrations:up"], {
    cwd: PROJECT_ROOT,
    // O dotenv não sobrescreve variáveis já definidas: vale o banco de testes.
    env: { ...process.env, DATABASE_URL },
  });
}

/** Consulta direta ao banco de testes, para preparar ou conferir dados. */
async function query<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[],
): Promise<QueryResult<Row>> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    return await client.query<Row>(text, values);
  } finally {
    await client.end();
  }
}

/** Esvazia todas as tabelas da aplicação, preservando o schema. */
async function clearDatabase(): Promise<void> {
  const tables = await query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> 'pgmigrations';`,
  );
  if (tables.rows.length === 0) return;

  const tableNames = tables.rows.map((row) => `"${row.tablename}"`).join(", ");
  await query(`TRUNCATE TABLE ${tableNames} RESTART IDENTITY CASCADE;`);
}

/** Cria um quadro pela API e devolve o corpo da resposta. */
async function createBoard(input: { name?: string } = {}): Promise<Board> {
  const response = await fetch(`${WEB_SERVER_URL}/api/v1/boards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (response.status !== 201) {
    throw new Error(`Não foi possível criar o quadro: HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * Insere uma conta conectada direto no banco. As credenciais são um texto
 * qualquer: serve para testar o que não precisa falar com o serviço externo.
 */
async function createConnection(
  input: {
    provider?: ConnectionProvider;
    accountId?: string;
    accountName?: string;
  } = {},
): Promise<Connection> {
  const result = await query<{ id: string }>(
    `INSERT INTO connections (provider, account_id, account_name, credentials)
     VALUES ($1, $2, $3, 'credenciais-de-teste')
     RETURNING id;`,
    [
      input.provider ?? "github",
      input.accountId ?? "1001",
      input.accountName ?? "octocat",
    ],
  );

  const response = await fetch(`${WEB_SERVER_URL}/api/v1/connections`);
  const connections: Connection[] = await response.json();

  return connections.find(({ id }) => id === result.rows[0].id)!;
}

/**
 * Requisição HTTP sem as regras do `fetch`, para mandar cabeçalhos que ele
 * controla sozinho (`Host`, `Origin`).
 */
function rawRequest(input: {
  method: string;
  path: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      `${WEB_SERVER_URL}${input.path}`,
      { method: input.method, headers: input.headers },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    request.on("error", reject);
    request.end(input.body);
  });
}

/** Define o que cada token enxerga no GitHub de mentira e zera o histórico. */
async function setGitHubState(state: FakeGitHubState): Promise<void> {
  const response = await fetch(`${GITHUB_SERVER_URL}/__control/state`, {
    method: "PUT",
    body: JSON.stringify(state),
  });
  if (!response.ok) {
    throw new Error(`GitHub de mentira respondeu HTTP ${response.status}`);
  }
}

/** Requisições que o bord fez ao GitHub de mentira desde o último estado. */
async function getGitHubRequests(): Promise<FakeGitHubRequest[]> {
  const response = await fetch(`${GITHUB_SERVER_URL}/__control/requests`);
  return response.json();
}

let lastGitHubIssueId = 9000;

/** Monta uma issue no formato da API do GitHub. */
function buildGitHubIssue(
  input: {
    repository?: string;
    number?: number;
    title?: string;
    state?: string;
    author?: string;
    labels?: { name: string; color: string }[];
    comments?: number;
    createdAt?: string;
    updatedAt?: string;
    pullRequest?: boolean;
    id?: number;
  } = {},
): FakeGitHubIssue {
  const id = input.id ?? ++lastGitHubIssueId;
  const repository = input.repository ?? "octo-org/painel";
  const number = input.number ?? id - 9000;
  const path = input.pullRequest ? "pull" : "issues";
  const htmlUrl = `https://github.com/${repository}/${path}/${number}`;

  return {
    id,
    number,
    title: input.title ?? `Issue ${number}`,
    state: input.state ?? "open",
    html_url: htmlUrl,
    comments: input.comments ?? 0,
    created_at: input.createdAt ?? "2026-12-01T10:00:00Z",
    updated_at: input.updatedAt ?? "2026-12-20T15:30:00Z",
    user: { login: input.author ?? "octocat" },
    assignees: [],
    labels: input.labels ?? [],
    repository: { full_name: repository },
    repository_url: `https://api.github.com/repos/${repository}`,
    ...(input.pullRequest ? { pull_request: { html_url: htmlUrl } } : {}),
  };
}

/** Conecta uma conta do GitHub pela API do bord e devolve a conexão. */
async function connectGitHub(token: string): Promise<Connection> {
  const response = await fetch(`${WEB_SERVER_URL}/api/v1/connections/github`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) {
    throw new Error(
      `Não foi possível conectar o GitHub: HTTP ${response.status}`,
    );
  }
  return response.json();
}

async function controlGoogle(
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const response = await fetch(`${GOOGLE_SERVER_URL}/__control/${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Google de mentira respondeu HTTP ${response.status}`);
  }
  return response;
}

/** Zera o Google de mentira: contas, tokens emitidos e histórico. */
async function setGoogleState(state: FakeGoogleState): Promise<void> {
  await controlGoogle("PUT", "state", state);
}

/** Altera contas do Google de mentira sem invalidar os tokens já emitidos. */
async function updateGoogleState(
  state: Partial<FakeGoogleState>,
): Promise<void> {
  await controlGoogle("PATCH", "state", state);
}

/** Faz todos os tokens de acesso emitidos deixarem de valer. */
async function expireGoogleAccessTokens(): Promise<void> {
  await controlGoogle("POST", "expire-access-tokens");
}

async function getGoogleRequests(): Promise<FakeGoogleRequest[]> {
  return (await controlGoogle("GET", "requests")).json();
}

async function getGoogleRevokedTokens(): Promise<string[]> {
  return (await controlGoogle("GET", "revoked-tokens")).json();
}

/**
 * Percorre o fluxo de conexão do Google como o navegador faria: pede a
 * autorização ao bord, "consente" no Google de mentira e volta ao bord com o
 * código. Devolve cada resposta, para os testes olharem o que quiserem.
 */
async function runGoogleAuthorization(
  input: {
    /** Conta que consente; `null` recusa o acesso. */
    consentAs?: string | null;
    loginHint?: string;
    /** Altera a URL de volta antes de chamá-la (para simular ataques). */
    tamperCallback?: (callbackUrl: URL) => void;
    /** `false` volta ao bord sem o cookie da tentativa. */
    sendCookie?: boolean;
  } = {},
) {
  if (input.consentAs !== undefined) {
    await updateGoogleState({ consentAs: input.consentAs });
  }

  const authorize = await fetch(
    `${WEB_SERVER_URL}/api/v1/connections/google/authorize${
      input.loginHint
        ? `?login_hint=${encodeURIComponent(input.loginHint)}`
        : ""
    }`,
    { redirect: "manual" },
  );
  const cookie = authorize.headers.getSetCookie()[0]?.split(";")[0] ?? "";
  const consentUrl = new URL(authorize.headers.get("location") ?? "");

  const consent = await fetch(consentUrl, { redirect: "manual" });
  const callbackUrl = new URL(consent.headers.get("location") ?? "");
  input.tamperCallback?.(callbackUrl);

  const callback = await fetch(callbackUrl, {
    redirect: "manual",
    headers: input.sendCookie === false ? {} : { Cookie: cookie },
  });

  return {
    authorize,
    consentUrl,
    callbackUrl,
    callback,
    /** Para onde o bord manda o navegador no fim (página Conexões). */
    destination: new URL(callback.headers.get("location") ?? ""),
  };
}

/** Conecta uma conta do Google e devolve a conexão criada. */
async function connectGoogle(email: string): Promise<Connection> {
  const { destination } = await runGoogleAuthorization({ consentAs: email });
  if (destination.searchParams.get("google_connected") !== email) {
    throw new Error(
      `Não foi possível conectar o Google: ${destination.search}`,
    );
  }

  const response = await fetch(`${WEB_SERVER_URL}/api/v1/connections`);
  const connections: Connection[] = await response.json();

  return connections.find(({ account_name }) => account_name === email)!;
}

/** Um PNG válido de 1×1 pixel, para os testes de imagem. */
const PNG_IMAGE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** Envia uma imagem para um quadro pela API e devolve a resposta. */
function uploadBoardAsset(
  boardId: string,
  fileId: string,
  content: Uint8Array = PNG_IMAGE,
): Promise<Response> {
  return fetch(`${WEB_SERVER_URL}/api/v1/boards/${boardId}/assets/${fileId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Blob([new Uint8Array(content)]),
  });
}

const orchestrator = {
  webServerUrl: WEB_SERVER_URL,
  waitForAllServices,
  isWebServerRunning,
  startDatabase,
  stopDatabase,
  removeDatabase,
  runPendingMigrations,
  query,
  clearDatabase,
  createBoard,
  uploadBoardAsset,
  PNG_IMAGE,
  createConnection,
  rawRequest,
  setGitHubState,
  getGitHubRequests,
  buildGitHubIssue,
  connectGitHub,
  setGoogleState,
  updateGoogleState,
  expireGoogleAccessTokens,
  getGoogleRequests,
  getGoogleRevokedTokens,
  runGoogleAuthorization,
  connectGoogle,
};

export default orchestrator;
