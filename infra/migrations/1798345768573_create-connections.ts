import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  // Contas de serviços externos que o bord pode ler (GitHub, Google).
  pgm.createTable("connections", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("uuidv7()") },
    provider: { type: "varchar(30)", notNull: true },
    // Identificador da conta no serviço (não muda se o usuário trocar o nome).
    account_id: { type: "varchar(255)", notNull: true },
    // Nome para exibir: login do GitHub, endereço do Gmail.
    account_name: { type: "varchar(255)", notNull: true },
    // Credenciais criptografadas com AES-256-GCM (ver infra/encryption.ts).
    credentials: { type: "text", notNull: true },
    // Dados da conexão que não são segredo (escopos, por exemplo).
    metadata: {
      type: "jsonb",
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
    },
    status: { type: "varchar(20)", notNull: true, default: "active" },
    status_message: { type: "text" },
    last_synced_at: { type: "timestamptz" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("connections", "connections_provider_account_id_key", {
    unique: ["provider", "account_id"],
  });
  pgm.addConstraint("connections", "connections_status_check", {
    check: "status IN ('active', 'error')",
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("connections");
}
