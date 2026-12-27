import * as z from "zod";
import database from "@/infra/database";
import { NotFoundError, ValidationError } from "@/infra/errors";
import storage from "@/infra/storage";
import validator from "@/infra/validator";

export type BoardAsset = {
  board_id: string;
  file_id: string;
  mime_type: string;
  byte_size: number;
  created_at: string;
};

export const MAX_ASSET_BYTES = 10_000_000;

// Ids que o Excalidraw gera: hash SHA-1 em hexadecimal ou um nanoid.
const fileIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, {
  error: "O identificador da imagem é inválido.",
});

type BoardAssetRow = Omit<BoardAsset, "created_at"> & { created_at: Date };

const COLUMNS = "board_id, file_id, mime_type, byte_size, created_at";
const FOREIGN_KEY_VIOLATION = "23503";

/**
 * Guarda uma imagem de um quadro. O tipo é decidido pelo conteúdo, nunca pelo
 * que o cliente declara. Reenviar o mesmo arquivo não cria nada de novo.
 */
async function save(
  boardId: string,
  fileId: string,
  content: Uint8Array,
): Promise<{ asset: BoardAsset; created: boolean }> {
  const validBoardId = parseBoardId(boardId);
  const validFileId = validator.validate(fileId, fileIdSchema);

  if (content.byteLength === 0) {
    throw new ValidationError({
      message: "A imagem enviada está vazia.",
      action: "Envie o conteúdo da imagem no corpo da requisição.",
    });
  }
  if (content.byteLength > MAX_ASSET_BYTES) {
    throw new ValidationError({
      message: `A imagem excede o limite de ${validator.formatMegabytes(MAX_ASSET_BYTES)}.`,
      action: "Envie uma imagem menor.",
    });
  }

  const mimeType = detectMimeType(content);
  if (!mimeType) {
    throw new ValidationError({
      message: "O arquivo enviado não é uma imagem suportada.",
      action: "Envie uma imagem PNG, JPEG, GIF, WebP, AVIF ou SVG.",
    });
  }

  await assertBoardExists(validBoardId);

  const existing = await findRow(validBoardId, validFileId);
  if (existing) return { asset: toAsset(existing), created: false };

  const key = toStorageKey(validBoardId, validFileId);
  await storage.write(key, content);

  try {
    const result = await database.query<BoardAssetRow>(
      `INSERT INTO board_assets (board_id, file_id, mime_type, byte_size)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (board_id, file_id) DO UPDATE SET file_id = EXCLUDED.file_id
       RETURNING ${COLUMNS};`,
      [validBoardId, validFileId, mimeType, content.byteLength],
    );

    return { asset: toAsset(result.rows[0]), created: true };
  } catch (error) {
    // O quadro foi excluído entre a checagem e a gravação.
    if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) {
      await storage.remove(key);
      throwBoardNotFound(error);
    }
    throw error;
  }
}

/** Devolve os dados da imagem e o conteúdo dela. */
async function findOneWithContent(
  boardId: string,
  fileId: string,
): Promise<{ asset: BoardAsset; content: Buffer }> {
  const validBoardId = parseBoardId(boardId);
  const parsedFileId = fileIdSchema.safeParse(fileId);
  if (!parsedFileId.success) throwAssetNotFound();

  const row = await findRow(validBoardId, parsedFileId.data);
  if (!row) throwAssetNotFound();

  const content = await storage.read(
    toStorageKey(validBoardId, parsedFileId.data),
  );
  if (!content) throwAssetNotFound();

  return { asset: toAsset(row), content };
}

async function findRow(
  boardId: string,
  fileId: string,
): Promise<BoardAssetRow | undefined> {
  const result = await database.query<BoardAssetRow>(
    `SELECT ${COLUMNS} FROM board_assets WHERE board_id = $1 AND file_id = $2;`,
    [boardId, fileId],
  );

  return result.rows[0];
}

async function assertBoardExists(boardId: string): Promise<void> {
  const result = await database.query("SELECT 1 FROM boards WHERE id = $1;", [
    boardId,
  ]);

  if (result.rowCount === 0) throwBoardNotFound();
}

function parseBoardId(boardId: string): string {
  const result = z.uuid().safeParse(boardId);
  return result.success ? result.data.toLowerCase() : throwBoardNotFound();
}

function toStorageKey(boardId: string, fileId: string): string[] {
  return ["boards", boardId, fileId];
}

function throwBoardNotFound(cause?: unknown): never {
  throw new NotFoundError({
    cause,
    message: "O quadro informado não foi encontrado no sistema.",
    action: "Verifique se o id do quadro está correto.",
  });
}

function throwAssetNotFound(): never {
  throw new NotFoundError({
    message: "A imagem informada não foi encontrada neste quadro.",
    action: "Verifique se o id do quadro e o da imagem estão corretos.",
  });
}

function toAsset(row: BoardAssetRow): BoardAsset {
  return { ...row, created_at: row.created_at.toISOString() };
}

/** Reconhece o formato pelos primeiros bytes do arquivo. */
function detectMimeType(content: Uint8Array): string | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => content[offset + index] === byte);
  const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(ascii("GIF87a")) || startsWith(ascii("GIF89a"))) {
    return "image/gif";
  }
  if (startsWith(ascii("RIFF")) && startsWith(ascii("WEBP"), 8)) {
    return "image/webp";
  }
  if (startsWith(ascii("ftypavif"), 4)) return "image/avif";

  // SVG é texto: basta a tag raiz aparecer no começo do arquivo.
  const head = new TextDecoder().decode(content.subarray(0, 1024));
  if (
    /^\uFEFF?\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(
      head,
    )
  ) {
    return "image/svg+xml";
  }

  return null;
}

const boardAsset = { save, findOneWithContent };

export default boardAsset;
