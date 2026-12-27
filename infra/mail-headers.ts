/** Leitura de cabeçalhos e trechos de e-mail, como a API do Gmail os entrega. */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** O trecho da conversa vem com entidades HTML (`&#39;`, `&amp;`). */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi,
    (
      entity,
      decimal: string | undefined,
      hex: string | undefined,
      name: string,
    ) => {
      if (decimal) return codePointToText(Number(decimal), entity);
      if (hex) return codePointToText(Number.parseInt(hex, 16), entity);
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    },
  );
}

function codePointToText(codePoint: number, fallback: string): string {
  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return fallback;
  }
}

/**
 * Decodifica "palavras codificadas" de cabeçalho (RFC 2047), como
 * `=?UTF-8?B?T2zDoQ==?=`. Texto que já veio legível passa sem alteração.
 */
export function decodeHeader(value: string): string {
  return value
    .replace(/(\?=)\s+(=\?)/g, "$1$2")
    .replace(
      /=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,
      (encoded, charset: string, encoding: string, text: string) => {
        try {
          const bytes =
            encoding.toLowerCase() === "b"
              ? Buffer.from(text, "base64")
              : Buffer.from(
                  text
                    .replace(/_/g, " ")
                    .replace(/=([0-9a-f]{2})/gi, (_match, hex: string) =>
                      String.fromCharCode(Number.parseInt(hex, 16)),
                    ),
                  "latin1",
                );
          return new TextDecoder(charset).decode(bytes);
        } catch {
          return encoded;
        }
      },
    );
}

/** `"Ana Souza" <ana@exemplo.com>` → nome e endereço. */
export function parseSender(from: string): {
  name: string | null;
  email: string | null;
} {
  const decoded = decodeHeader(from).trim();
  const match = /^(.*?)\s*<([^<>]+)>$/.exec(decoded);

  if (!match) {
    return decoded.includes("@")
      ? { name: null, email: decoded }
      : { name: decoded || null, email: null };
  }

  const name = match[1]
    .replace(/^"(.*)"$/, "$1")
    .replace(/\\(.)/g, "$1")
    .trim();
  return { name: name || null, email: match[2].trim() };
}
