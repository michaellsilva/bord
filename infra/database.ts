import {
  Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from "pg";
import { ServiceError } from "@/infra/errors";

// O pool fica no `globalThis` para sobreviver ao hot reload do `next dev`,
// que reavalia os módulos e, sem isso, abriria um pool novo a cada alteração.
const globalForDatabase = globalThis as typeof globalThis & {
  bordDatabasePool?: Pool;
};

function getPool(): Pool {
  if (!globalForDatabase.bordDatabasePool) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5_000,
    });

    // Conexões ociosas emitem `error` quando o banco cai. Sem este listener
    // o evento derrubaria o processo inteiro do Node.
    pool.on("error", (error) => {
      // Só a mensagem: o objeto do erro carrega o client inteiro do `pg`.
      console.error(
        `Conexão ociosa com o Banco de Dados encerrada: ${error.message}`,
      );
    });

    globalForDatabase.bordDatabasePool = pool;
  }

  return globalForDatabase.bordDatabasePool;
}

async function connect(): Promise<PoolClient> {
  try {
    return await getPool().connect();
  } catch (error) {
    throw new ServiceError({
      cause: error,
      message: "Erro na conexão com o Banco de Dados.",
    });
  }
}

async function query<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[],
): Promise<QueryResult<Row>> {
  const client = await connect();
  let queryFailed = false;

  try {
    return await client.query<Row>(text, values);
  } catch (error) {
    queryFailed = true;
    throw error;
  } finally {
    // Uma conexão que falhou pode estar quebrada: `release(true)` a descarta.
    client.release(queryFailed);
  }
}

export type TransactionQuery = <Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[],
) => Promise<QueryResult<Row>>;

/**
 * Roda várias queries na mesma transação: ou todas valem, ou nenhuma. O
 * `callback` recebe a função de query presa à conexão da transação.
 */
async function transaction<Result>(
  callback: (query: TransactionQuery) => Promise<Result>,
): Promise<Result> {
  const client = await connect();
  let failed = false;

  try {
    await client.query("BEGIN");
    const result = await callback((text, values) => client.query(text, values));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    failed = true;
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release(failed);
  }
}

const database = { query, transaction };

export default database;
