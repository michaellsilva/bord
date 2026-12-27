import { resolve } from "node:path";

export const PROJECT_ROOT = resolve(import.meta.dirname, "..");
export const COMPOSE_FILE = resolve(PROJECT_ROOT, "infra/compose.test.yaml");

export const WEB_SERVER_HOST = "127.0.0.1";
export const WEB_SERVER_PORT = 3100;
export const WEB_SERVER_URL = `http://${WEB_SERVER_HOST}:${WEB_SERVER_PORT}`;

/** Serviço local que responde como a API do GitHub (tests/fakes). */
export const GITHUB_SERVER_PORT = 3101;
export const GITHUB_SERVER_URL = `http://${WEB_SERVER_HOST}:${GITHUB_SERVER_PORT}`;

/** Serviço local que responde como o Google: OAuth e Gmail (tests/fakes). */
export const GOOGLE_SERVER_PORT = 3102;
export const GOOGLE_SERVER_URL = `http://${WEB_SERVER_HOST}:${GOOGLE_SERVER_PORT}`;
export const GOOGLE_CLIENT = {
  id: "cliente-de-teste.apps.googleusercontent.com",
  secret: "segredo-de-teste",
};

/** Pasta de build do servidor de testes (ver `distDir` em next.config.ts). */
export const DIST_DIR = ".next-test";

/** Mesmas credenciais de infra/compose.test.yaml. */
export const DATABASE_URL =
  "postgres://test_user:test_password@127.0.0.1:5433/test_db";

/** Pasta dos arquivos enviados durante os testes; é apagada a cada execução. */
export const STORAGE_DIR = resolve(PROJECT_ROOT, DIST_DIR, "storage");

/**
 * Ambiente do servidor Next usado nos testes. Tudo o que a aplicação lê de
 * `process.env` precisa aparecer aqui: o que faltar seria herdado do
 * `.env.development` e do `.env.local` de quem está desenvolvendo.
 */
export const SERVER_ENVIRONMENT: Record<string, string> = {
  NODE_ENV: "development",
  BORD_DIST_DIR: DIST_DIR,
  DATABASE_URL,
  BORD_STORAGE_DIR: STORAGE_DIR,
  // Chave fixa, só dos testes: 32 bytes em base64.
  BORD_SECRET_KEY: Buffer.alloc(32, "bord-test-key").toString("base64"),
  BORD_ALLOWED_HOSTS: "",
  GITHUB_API_URL: GITHUB_SERVER_URL,
  GOOGLE_CLIENT_ID: GOOGLE_CLIENT.id,
  GOOGLE_CLIENT_SECRET: GOOGLE_CLIENT.secret,
  GOOGLE_AUTH_URL: `${GOOGLE_SERVER_URL}/o/oauth2/v2/auth`,
  GOOGLE_TOKEN_URL: `${GOOGLE_SERVER_URL}/token`,
  GOOGLE_REVOKE_URL: `${GOOGLE_SERVER_URL}/revoke`,
  GMAIL_API_URL: GOOGLE_SERVER_URL,
};
