import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  // Cópia local das conversas da caixa de entrada de cada conta do Google.
  // Guarda só o que a lista mostra: o corpo dos e-mails nunca é baixado.
  pgm.createTable("gmail_threads", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("uuidv7()") },
    connection_id: {
      type: "uuid",
      notNull: true,
      references: "connections",
      onDelete: "CASCADE",
    },
    thread_id: { type: "varchar(64)", notNull: true },
    // Muda a cada alteração na conversa; evita baixar de novo o que não mudou.
    history_id: { type: "varchar(32)", notNull: true },
    subject: { type: "text", notNull: true },
    sender_name: { type: "text" },
    sender_email: { type: "text" },
    snippet: { type: "text", notNull: true },
    message_count: { type: "integer", notNull: true },
    is_unread: { type: "boolean", notNull: true },
    last_message_at: { type: "timestamptz", notNull: true },
    synced_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("gmail_threads", "gmail_threads_connection_thread_id_key", {
    unique: ["connection_id", "thread_id"],
  });
  pgm.createIndex("gmail_threads", [{ name: "last_message_at", sort: "DESC" }]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("gmail_threads");
}
