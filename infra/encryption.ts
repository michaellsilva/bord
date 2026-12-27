import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ServiceError } from "@/infra/errors";

/**
 * Criptografia dos segredos guardados no banco (tokens das contas conectadas),
 * com AES-256-GCM. A chave vem de `BORD_SECRET_KEY`: 32 bytes em base64,
 * criados no `.env.local` pelo `npm run dev`.
 *
 * Formato do texto cifrado: `v1.<iv>.<tag>.<dados>`, cada parte em base64url.
 */

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;

function getKey(): Buffer {
  const key = Buffer.from(process.env.BORD_SECRET_KEY ?? "", "base64");

  if (key.byteLength !== KEY_BYTES) {
    throw new ServiceError({
      message: "A chave de criptografia do bord não está configurada.",
      action:
        "Rode `npm run dev` para criar a BORD_SECRET_KEY no arquivo .env.local.",
    });
  }

  return key;
}

/**
 * Cifra um texto. `context` amarra o resultado ao lugar onde ele é guardado:
 * um valor copiado para outro contexto não é aceito na hora de decifrar.
 */
function encrypt(plaintext: string, context: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  cipher.setAAD(Buffer.from(context));

  const data = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) =>
      typeof part === "string" ? part : part.toString("base64url"),
    )
    .join(".");
}

/** Decifra o que `encrypt` gerou. Lança erro se a chave ou o contexto mudou. */
function decrypt(payload: string, context: string): string {
  const [version, iv, tag, data] = payload.split(".");

  if (version !== VERSION || !iv || !tag || data === undefined) {
    throw new Error("Formato de texto cifrado desconhecido.");
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

const encryption = { encrypt, decrypt };

export default encryption;
