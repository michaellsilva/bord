import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Client, type QueryResult, type QueryResultRow } from "pg";
import type { Board } from "@/models/board";
import {
  COMPOSE_FILE,
  DATABASE_URL,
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
    ["compose", "--file", COMPOSE_FILE, ...args],
    { cwd: PROJECT_ROOT },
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
};

export default orchestrator;
