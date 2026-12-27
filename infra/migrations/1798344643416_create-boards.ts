import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("boards", {
    // uuidv7 é ordenável pelo momento da criação.
    id: { type: "uuid", primaryKey: true, default: pgm.func("uuidv7()") },
    name: { type: "varchar(120)", notNull: true },
    // Cena do Excalidraw: elementos e o estado da tela.
    document: {
      type: "jsonb",
      notNull: true,
      default: pgm.func(`'{"elements": [], "appState": {}}'::jsonb`),
    },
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
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("boards");
}
