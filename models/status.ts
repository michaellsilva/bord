import database from "@/infra/database";

export type Status = {
  updated_at: string;
  dependencies: {
    database: {
      version: string;
      max_connections: number;
      opened_connections: number;
    };
  };
};

type DatabaseStatusRow = Status["dependencies"]["database"];

async function get(): Promise<Status> {
  const updatedAt = new Date().toISOString();

  // Uma única ida ao banco traz as três informações.
  const result = await database.query<DatabaseStatusRow>(`
    SELECT
      current_setting('server_version') AS version,
      current_setting('max_connections')::int AS max_connections,
      (
        SELECT count(*)::int
        FROM pg_stat_activity
        WHERE datname = current_database()
      ) AS opened_connections;
  `);

  const databaseStatus = result.rows[0];

  return {
    updated_at: updatedAt,
    dependencies: {
      database: {
        version: databaseStatus.version,
        max_connections: databaseStatus.max_connections,
        opened_connections: databaseStatus.opened_connections,
      },
    },
  };
}

const status = { get };

export default status;
