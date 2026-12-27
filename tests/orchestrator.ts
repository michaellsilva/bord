import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PROJECT_ROOT = resolve(import.meta.dirname, "..");
const COMPOSE_FILE = resolve(PROJECT_ROOT, "infra/compose.yaml");
const WEB_SERVER_URL = "http://localhost:3000";
const WEB_SERVER_TIMEOUT_MS = 60_000;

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

async function isDatabaseRunning(): Promise<boolean> {
  const containerIds = await compose(
    "ps",
    "--status",
    "running",
    "--quiet",
    "database",
  );
  return containerIds.trim() !== "";
}

/** Sobe o Postgres e só retorna quando o healthcheck passa. */
async function startDatabase(): Promise<void> {
  await compose("up", "--detach", "--wait", "database");
}

async function stopDatabase(): Promise<void> {
  await compose("stop", "database");
}

/** Aplica as migrations pendentes, do mesmo jeito que o `npm run dev`. */
async function runPendingMigrations(): Promise<void> {
  await execFileAsync("npm", ["run", "migrations:up"], { cwd: PROJECT_ROOT });
}

const orchestrator = {
  projectRoot: PROJECT_ROOT,
  webServerUrl: WEB_SERVER_URL,
  waitForAllServices,
  isWebServerRunning,
  isDatabaseRunning,
  startDatabase,
  stopDatabase,
  runPendingMigrations,
};

export default orchestrator;
