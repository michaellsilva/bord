import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  // Índice das imagens de cada quadro. O conteúdo fica em disco, na pasta de
  // armazenamento (ver infra/storage.ts).
  pgm.createTable(
    "board_assets",
    {
      board_id: {
        type: "uuid",
        notNull: true,
        references: "boards",
        onDelete: "CASCADE",
      },
      // Id que o Excalidraw dá ao arquivo (hash do conteúdo).
      file_id: { type: "varchar(64)", notNull: true },
      mime_type: { type: "varchar(50)", notNull: true },
      byte_size: { type: "integer", notNull: true },
      created_at: {
        type: "timestamptz",
        notNull: true,
        default: pgm.func("now()"),
      },
    },
    { constraints: { primaryKey: ["board_id", "file_id"] } },
  );
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("board_assets");
}
