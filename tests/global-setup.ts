import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import orchestrator from "./orchestrator";

const NEXT_BIN = createRequire(import.meta.url).resolve("next/dist/bin/next");
const WEB_SERVER_PORT = new URL(orchestrator.webServerUrl).port;

/**
 * Prepara o ambiente dos testes de integração: Postgres no Docker, com as
 * migrations aplicadas, e o Next rodando. O que já estava no ar é reaproveitado
 * e continua no ar depois; o que este setup subiu, ele mesmo derruba no final.
 */
export default async function setup() {
  const databaseWasRunning = await orchestrator.isDatabaseRunning();
  await orchestrator.startDatabase();
  await orchestrator.runPendingMigrations();

  const webServer = (await orchestrator.isWebServerRunning())
    ? undefined
    : startWebServer();

  try {
    await Promise.race([
      orchestrator.waitForAllServices(),
      ...(webServer ? [webServer.exitedEarly] : []),
    ]);
  } catch (error) {
    if (webServer) {
      console.error(`\nSaída do "next dev":\n${webServer.output()}`);
      await webServer.stop();
    }
    if (!databaseWasRunning) await orchestrator.stopDatabase();
    throw error;
  }

  return async function teardown() {
    await webServer?.stop();
    // Um teste pode ter parado o banco; garante o estado em que ele foi encontrado.
    if (databaseWasRunning) {
      await orchestrator.startDatabase();
    } else {
      await orchestrator.stopDatabase();
    }
  };
}

function startWebServer() {
  const child: ChildProcess = spawn(
    process.execPath,
    [NEXT_BIN, "dev", "--port", WEB_SERVER_PORT],
    {
      cwd: orchestrator.projectRoot,
      // O Vitest roda com NODE_ENV=test; o `next dev` precisa de "development"
      // para carregar o .env.development.
      env: { ...process.env, NODE_ENV: "development" },
      stdio: ["ignore", "pipe", "pipe"],
      // Grupo de processos próprio, para encerrar o Next e os filhos dele juntos.
      detached: true,
    },
  );

  const outputChunks: string[] = [];
  child.stdout?.on("data", (chunk) => outputChunks.push(String(chunk)));
  child.stderr?.on("data", (chunk) => outputChunks.push(String(chunk)));

  const exited = once(child, "exit");

  const exitedEarly = exited.then(([code]) => {
    throw new Error(
      `O "next dev" encerrou antes de ficar pronto (código ${code}).`,
    );
  });
  // A rejeição só interessa enquanto o setup espera o servidor subir.
  exitedEarly.catch(() => {});

  async function stop() {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      process.kill(-child.pid, "SIGTERM");
    }
    await exited;
  }

  return { exitedEarly, stop, output: () => outputChunks.join("") };
}
