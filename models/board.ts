import * as z from "zod";
import database from "@/infra/database";
import { NotFoundError } from "@/infra/errors";
import storage from "@/infra/storage";
import validator from "@/infra/validator";

/** Cena do Excalidraw. O conteúdo dos elementos é opaco para o servidor. */
export type BoardDocument = {
  elements: Record<string, unknown>[];
  appState: Record<string, unknown>;
};

export type BoardSummary = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type Board = BoardSummary & { document: BoardDocument };

export const DEFAULT_NAME = "Quadro sem título";
export const MAX_DOCUMENT_BYTES = 10_000_000;

const nameSchema = z
  .string({ error: "O nome do quadro precisa ser um texto." })
  .trim()
  .min(1, { error: "O nome do quadro não pode ficar vazio." })
  .max(120, { error: "O nome do quadro pode ter no máximo 120 caracteres." });

const documentSchema = z.object(
  {
    elements: z.array(z.record(z.string(), z.unknown()), {
      error: "O documento do quadro precisa ter a lista de elementos.",
    }),
    appState: z.record(z.string(), z.unknown(), {
      error: "O documento do quadro precisa ter o estado da tela.",
    }),
  },
  { error: "O documento do quadro precisa ser um objeto." },
);

const createSchema = z.object(
  { name: nameSchema.optional() },
  { error: "Os dados do quadro precisam ser um objeto." },
);

const updateSchema = z
  .object(
    { name: nameSchema.optional(), document: documentSchema.optional() },
    { error: "Os dados do quadro precisam ser um objeto." },
  )
  .refine((data) => data.name !== undefined || data.document !== undefined, {
    error: "Informe o nome ou o documento do quadro para atualizar.",
  });

type BoardRow = {
  id: string;
  name: string;
  document: BoardDocument;
  created_at: Date;
  updated_at: Date;
};

const SUMMARY_COLUMNS = "id, name, created_at, updated_at";

async function findAll(): Promise<BoardSummary[]> {
  const result = await database.query<Omit<BoardRow, "document">>(
    `SELECT ${SUMMARY_COLUMNS} FROM boards ORDER BY updated_at DESC, id DESC;`,
  );

  return result.rows.map(toSummary);
}

async function findOneById(id: string): Promise<Board> {
  const result = await database.query<BoardRow>(
    `SELECT ${SUMMARY_COLUMNS}, document FROM boards WHERE id = $1;`,
    [parseId(id)],
  );

  return toBoard(result.rows[0] ?? throwNotFound());
}

async function create(input: unknown): Promise<Board> {
  const { name } = validator.validate(input, createSchema);

  const result = await database.query<BoardRow>(
    `INSERT INTO boards (name) VALUES ($1)
     RETURNING ${SUMMARY_COLUMNS}, document;`,
    [name ?? DEFAULT_NAME],
  );

  return toBoard(result.rows[0]);
}

async function update(id: string, input: unknown): Promise<Board> {
  const { name, document } = validator.validate(input, updateSchema);

  const result = await database.query<BoardRow>(
    `UPDATE boards
     SET name = COALESCE($2, name),
         document = COALESCE($3::jsonb, document),
         updated_at = now()
     WHERE id = $1
     RETURNING ${SUMMARY_COLUMNS}, document;`,
    [
      parseId(id),
      name ?? null,
      document === undefined ? null : JSON.stringify(document),
    ],
  );

  return toBoard(result.rows[0] ?? throwNotFound());
}

async function remove(id: string): Promise<BoardSummary> {
  const result = await database.query<Omit<BoardRow, "document">>(
    `DELETE FROM boards WHERE id = $1 RETURNING ${SUMMARY_COLUMNS};`,
    [parseId(id)],
  );

  const removedBoard = toSummary(result.rows[0] ?? throwNotFound());

  // As linhas das imagens saem em cascata; falta apagar os arquivos.
  await storage.remove(["boards", removedBoard.id]);

  return removedBoard;
}

/** Um id que nem é UUID não existe: responde 404 em vez de quebrar a query. */
function parseId(id: string): string {
  const result = z.uuid().safeParse(id);
  return result.success ? result.data : throwNotFound();
}

function throwNotFound(): never {
  throw new NotFoundError({
    message: "O quadro informado não foi encontrado no sistema.",
    action: "Verifique se o id do quadro está correto.",
  });
}

function toSummary(row: Omit<BoardRow, "document">): BoardSummary {
  return {
    id: row.id,
    name: row.name,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toBoard(row: BoardRow): Board {
  return { ...toSummary(row), document: row.document };
}

const board = { findAll, findOneById, create, update, remove };

export default board;
