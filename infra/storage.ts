import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Arquivos enviados pelo usuário (hoje, as imagens dos quadros). Ficam fora
 * do banco, em uma pasta local: `BORD_STORAGE_DIR` ou `storage/` na raiz.
 */

type Key = readonly string[];

const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;

function getRootDirectory(): string {
  return (
    process.env.BORD_STORAGE_DIR ??
    path.join(/* turbopackIgnore: true */ process.cwd(), "storage")
  );
}

/** Cada parte da chave vira uma pasta; nada de `..` ou barras no caminho. */
function resolvePath(key: Key): string {
  if (key.length === 0 || !key.every((segment) => SAFE_SEGMENT.test(segment))) {
    throw new Error(`Chave de armazenamento inválida: ${key.join("/")}`);
  }

  return path.join(getRootDirectory(), ...key);
}

/** Grava em um arquivo temporário e renomeia, para nunca deixar pela metade. */
async function write(key: Key, content: Uint8Array): Promise<void> {
  const filePath = resolvePath(key);
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;

  await mkdir(path.dirname(filePath), { recursive: true });

  try {
    await writeFile(temporaryPath, content);
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}

/** Devolve o conteúdo ou `null` quando o arquivo não existe. */
async function read(key: Key): Promise<Buffer | null> {
  try {
    return await readFile(resolvePath(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** Apaga um arquivo ou uma pasta inteira. Não falha se já não existir. */
async function remove(key: Key): Promise<void> {
  await rm(resolvePath(key), { recursive: true, force: true });
}

const storage = { write, read, remove };

export default storage;
