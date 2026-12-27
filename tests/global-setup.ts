import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import {
  DIST_DIR,
  GITHUB_SERVER_PORT,
  GOOGLE_CLIENT,
  GOOGLE_SERVER_PORT,
  IS_E2E,
  PROJECT_ROOT,
  SERVER_ENVIRONMENT,
  STORAGE_DIR,
  WEB_SERVER_HOST,
  WEB_SERVER_PORT,
  WEB_SERVER_URL,
} from "./environment";
import { startGitHubServer } from "./fakes/github-server";
import { startGoogleServer } from "./fakes/google-server";
import orchestrator from "./orchestrator";

const NEXT_BIN = resolve(PROJECT_ROOT, "node_modules/next/dist/bin/next");
const PID_FILE = resolve(PROJECT_ROOT, DIST_DIR, "web-server.pid");

const execFileAsync = promisify(execFile);

/**
 * Prepara um ambiente só da suíte que está rodando (integração ou E2E):
 * Postgres próprio, com as migrations aplicadas do zero, um Next próprio em
 * outra porta e serviços locais no lugar das APIs externas. Nada aqui usa o
 * banco nem o servidor de desenvolvimento, que podem continuar abertos. No
 * final, tudo o que subiu é derrubado.
 */
export default async function setup() {
  await stopLeftoverWebServer();

  rmSync(STORAGE_DIR, { recursive: true, force: true });

  await Promise.all([prepareDatabase(), IS_E2E ? buildWebServer() : null]);

  // Serviços externos de mentira: o bord fala com eles como falaria com os
  // de verdade, só que em outro endereço.
  const gitHubServer = await startGitHubServer(
    WEB_SERVER_HOST,
    GITHUB_SERVER_PORT,
  );

  const googleServer = await startGoogleServer(
    WEB_SERVER_HOST,
    GOOGLE_SERVER_PORT,
    GOOGLE_CLIENT,
  );

  const webServer = startWebServer();

  async function stopEverything() {
    await webServer.stop();
    await gitHubServer.stop();
    await googleServer.stop();
    await orchestrator.removeDatabase();
  }

  try {
    await Promise.race([
      orchestrator.waitForAllServices(),
      webServer.exitedEarly,
    ]);
  } catch (error) {
    console.error(`\nSaída do Next:\n${webServer.output()}`);
    await stopEverything();
    throw error;
  }

  return stopEverything;
}

async function prepareDatabase(): Promise<void> {
  await orchestrator.startDatabase();
  await orchestrator.runPendingMigrations();
}

/** A suíte E2E testa o que vai para o ar: o build de produção. */
async function buildWebServer(): Promise<void> {
  await execFileAsync(process.execPath, [NEXT_BIN, "build"], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, ...SERVER_ENVIRONMENT },
  });
}

function startWebServer() {
  const child: ChildProcess = spawn(
    process.execPath,
    [
      NEXT_BIN,
      IS_E2E ? "start" : "dev",
      "--hostname",
      WEB_SERVER_HOST,
      "--port",
      String(WEB_SERVER_PORT),
    ],
    {
      cwd: PROJECT_ROOT,
      env: { ...process.env, ...SERVER_ENVIRONMENT },
      stdio: ["ignore", "pipe", "pipe"],
      // Grupo de processos próprio, para encerrar o Next e os filhos dele juntos.
      detached: true,
    },
  );

  mkdirSync(resolve(PROJECT_ROOT, DIST_DIR), { recursive: true });
  writeFileSync(PID_FILE, String(child.pid));

  const outputChunks: string[] = [];
  child.stdout?.on("data", (chunk) => outputChunks.push(String(chunk)));
  child.stderr?.on("data", (chunk) => outputChunks.push(String(chunk)));

  const exited = once(child, "exit");

  const exitedEarly = exited.then(([code]) => {
    throw new Error(`O Next encerrou antes de ficar pronto (código ${code}).`);
  });
  // A rejeição só interessa enquanto o setup espera o servidor subir.
  exitedEarly.catch(() => {});

  async function stop() {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      process.kill(-child.pid, "SIGTERM");
    }
    await exited;
    rmSync(PID_FILE, { force: true });
  }

  return { exitedEarly, stop, output: () => outputChunks.join("") };
}

/**
 * Se uma execução anterior foi interrompida, o servidor dela pode ter ficado
 * no ar ocupando a porta. O PID gravado permite encerrá-lo antes de começar.
 */
async function stopLeftoverWebServer(): Promise<void> {
  let leftoverPid: number | undefined;
  try {
    leftoverPid = Number(readFileSync(PID_FILE, "utf8"));
  } catch {
    // Sem arquivo de PID: a execução anterior terminou normalmente.
  }

  if (leftoverPid) {
    try {
      process.kill(-leftoverPid, "SIGTERM");
    } catch {
      // O processo já não existe.
    }
    rmSync(PID_FILE, { force: true });
  }

  const deadline = Date.now() + 10_000;
  while (await orchestrator.isWebServerRunning()) {
    if (Date.now() > deadline) {
      throw new Error(
        `A porta de ${WEB_SERVER_URL} está ocupada por outro processo. Encerre-o e rode os testes de novo.`,
      );
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
}
