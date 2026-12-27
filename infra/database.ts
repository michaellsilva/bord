import { Pool, type QueryResult, type QueryResultRow } from "pg";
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

async function query<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[],
): Promise<QueryResult<Row>> {
  let client;

  try {
    client = await getPool().connect();
  } catch (error) {
    throw new ServiceError({
      cause: error,
      message: "Erro na conexão com o Banco de Dados.",
    });
  }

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

const database = { query };

export default database;
