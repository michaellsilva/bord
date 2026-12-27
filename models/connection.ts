import * as z from "zod";
import database from "@/infra/database";
import encryption from "@/infra/encryption";
import { NotFoundError, ServiceError } from "@/infra/errors";

export type ConnectionProvider = "github" | "google";

/** O que pode ir para o navegador. As credenciais nunca fazem parte disto. */
export type Connection = {
  id: string;
  provider: ConnectionProvider;
  account_id: string;
  account_name: string;
  metadata: Record<string, unknown>;
  status: "active" | "error";
  status_message: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

type ConnectionRow = Omit<
  Connection,
  "last_synced_at" | "created_at" | "updated_at"
> & {
  last_synced_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const PUBLIC_COLUMNS =
  "id, provider, account_id, account_name, metadata, status, status_message, last_synced_at, created_at, updated_at";

async function findAll(): Promise<Connection[]> {
  const result = await database.query<ConnectionRow>(
    `SELECT ${PUBLIC_COLUMNS} FROM connections
     ORDER BY provider, lower(account_name), id;`,
  );

  return result.rows.map(toConnection);
}

async function findAllByProvider(
  provider: ConnectionProvider,
): Promise<Connection[]> {
  const result = await database.query<ConnectionRow>(
    `SELECT ${PUBLIC_COLUMNS} FROM connections
     WHERE provider = $1
     ORDER BY lower(account_name), id;`,
    [provider],
  );

  return result.rows.map(toConnection);
}

async function findOneById(id: string): Promise<Connection> {
  const result = await database.query<ConnectionRow>(
    `SELECT ${PUBLIC_COLUMNS} FROM connections WHERE id = $1;`,
    [parseId(id)],
  );

  return toConnection(result.rows[0] ?? throwNotFound());
}

/**
 * Guarda uma conta conectada, com as credenciais cifradas. Conectar de novo a
 * mesma conta atualiza as credenciais e limpa o estado de erro.
 */
async function save<Credentials>(input: {
  provider: ConnectionProvider;
  accountId: string;
  accountName: string;
  credentials: Credentials;
  metadata?: Record<string, unknown>;
}): Promise<{ connection: Connection; created: boolean }> {
  const result = await database.query<ConnectionRow & { created: boolean }>(
    `INSERT INTO connections
       (provider, account_id, account_name, credentials, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     ON CONFLICT (provider, account_id) DO UPDATE SET
       account_name = EXCLUDED.account_name,
       credentials = EXCLUDED.credentials,
       metadata = EXCLUDED.metadata,
       status = 'active',
       status_message = NULL,
       updated_at = now()
     RETURNING ${PUBLIC_COLUMNS}, (xmax = 0) AS created;`,
    [
      input.provider,
      input.accountId,
      input.accountName,
      encryptCredentials(input.provider, input.credentials),
      JSON.stringify(input.metadata ?? {}),
    ],
  );

  const { created, ...row } = result.rows[0];
  return { connection: toConnection(row), created };
}

/** Só para uso no servidor: nunca devolva o resultado em uma resposta. */
async function getCredentials<Credentials>(id: string): Promise<Credentials> {
  const result = await database.query<{
    provider: ConnectionProvider;
    credentials: string;
  }>("SELECT provider, credentials FROM connections WHERE id = $1;", [
    parseId(id),
  ]);
  const row = result.rows[0] ?? throwNotFound();

  try {
    return JSON.parse(
      encryption.decrypt(row.credentials, toContext(row.provider)),
    ) as Credentials;
  } catch (error) {
    if (error instanceof ServiceError) throw error;

    throw new ServiceError({
      cause: error,
      message: "Não foi possível ler as credenciais desta conexão.",
      action: "Desconecte a conta e conecte de novo.",
    });
  }
}

/** Troca as credenciais (por exemplo, ao renovar um token de acesso). */
async function updateCredentials<Credentials>(
  id: string,
  credentials: Credentials,
): Promise<void> {
  const { provider } = await findOneById(id);

  await database.query(
    "UPDATE connections SET credentials = $2, updated_at = now() WHERE id = $1;",
    [id, encryptCredentials(provider, credentials)],
  );
}

async function markSynced(id: string): Promise<Connection> {
  const result = await database.query<ConnectionRow>(
    `UPDATE connections
     SET status = 'active', status_message = NULL, last_synced_at = now()
     WHERE id = $1
     RETURNING ${PUBLIC_COLUMNS};`,
    [parseId(id)],
  );

  return toConnection(result.rows[0] ?? throwNotFound());
}

/** Registra que a conta parou de funcionar (token revogado, por exemplo). */
async function markError(id: string, message: string): Promise<Connection> {
  const result = await database.query<ConnectionRow>(
    `UPDATE connections
     SET status = 'error', status_message = $2
     WHERE id = $1
     RETURNING ${PUBLIC_COLUMNS};`,
    [parseId(id), message],
  );

  return toConnection(result.rows[0] ?? throwNotFound());
}

async function remove(id: string): Promise<Connection> {
  const result = await database.query<ConnectionRow>(
    `DELETE FROM connections WHERE id = $1 RETURNING ${PUBLIC_COLUMNS};`,
    [parseId(id)],
  );

  return toConnection(result.rows[0] ?? throwNotFound());
}

function encryptCredentials(
  provider: ConnectionProvider,
  credentials: unknown,
): string {
  return encryption.encrypt(JSON.stringify(credentials), toContext(provider));
}

function toContext(provider: ConnectionProvider): string {
  return `connections:${provider}`;
}

function parseId(id: string): string {
  const result = z.uuid().safeParse(id);
  return result.success ? result.data : throwNotFound();
}

function throwNotFound(): never {
  throw new NotFoundError({
    message: "A conexão informada não foi encontrada no sistema.",
    action: "Verifique se o id da conexão está correto.",
  });
}

function toConnection(row: ConnectionRow): Connection {
  return {
    ...row,
    last_synced_at: row.last_synced_at?.toISOString() ?? null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

const connection = {
  findAll,
  findAllByProvider,
  findOneById,
  save,
  getCredentials,
  updateCredentials,
  markSynced,
  markError,
  remove,
};

export default connection;
