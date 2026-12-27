import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  // Cópia local das issues e pull requests abertos de cada conta conectada.
  // É refeita a cada sincronização; a fonte da verdade continua no GitHub.
  pgm.createTable("github_issues", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("uuidv7()") },
    connection_id: {
      type: "uuid",
      notNull: true,
      references: "connections",
      onDelete: "CASCADE",
    },
    github_id: { type: "bigint", notNull: true },
    kind: { type: "varchar(20)", notNull: true },
    repository: { type: "varchar(255)", notNull: true },
    number: { type: "integer", notNull: true },
    title: { type: "text", notNull: true },
    html_url: { type: "text", notNull: true },
    author_login: { type: "varchar(255)" },
    labels: { type: "jsonb", notNull: true, default: pgm.func("'[]'::jsonb") },
    comments: { type: "integer", notNull: true, default: 0 },
    // Por que a issue aparece para o usuário; uma mesma issue pode ter vários.
    is_assigned: { type: "boolean", notNull: true, default: false },
    is_created: { type: "boolean", notNull: true, default: false },
    is_mentioned: { type: "boolean", notNull: true, default: false },
    github_created_at: { type: "timestamptz", notNull: true },
    github_updated_at: { type: "timestamptz", notNull: true },
    synced_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("github_issues", "github_issues_connection_github_id_key", {
    unique: ["connection_id", "github_id"],
  });
  pgm.addConstraint("github_issues", "github_issues_kind_check", {
    check: "kind IN ('issue', 'pull_request')",
  });
  pgm.createIndex("github_issues", [
    { name: "github_updated_at", sort: "DESC" },
  ]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("github_issues");
}
