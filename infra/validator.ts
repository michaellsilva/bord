import type * as z from "zod";
import { ValidationError } from "@/infra/errors";

const DEFAULT_MAX_BYTES = 1_000_000;

/** Valida um valor com um schema do zod; a primeira falha vira `ValidationError`. */
function validate<Schema extends z.ZodType>(
  value: unknown,
  schema: Schema,
): z.output<Schema> {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new ValidationError({
      cause: result.error,
      message: result.error.issues[0].message,
    });
  }

  return result.data;
}

/**
 * Lê o corpo JSON de uma requisição e o valida. Corpo vazio vale como `{}`,
 * para endpoints em que todos os campos são opcionais.
 */
async function parseJsonBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
  { maxBytes = DEFAULT_MAX_BYTES }: { maxBytes?: number } = {},
): Promise<z.output<Schema>> {
  const text = await request.text();

  if (Buffer.byteLength(text) > maxBytes) {
    throw new ValidationError({
      message: `O conteúdo enviado excede o limite de ${formatMegabytes(maxBytes)}.`,
      action: "Envie um conteúdo menor.",
    });
  }

  let body: unknown;
  try {
    body = text === "" ? {} : JSON.parse(text);
  } catch (error) {
    throw new ValidationError({
      cause: error,
      message: "O corpo da requisição precisa ser um JSON válido.",
      action: "Corrija o JSON enviado e tente novamente.",
    });
  }

  return validate(body, schema);
}

function formatMegabytes(bytes: number): string {
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(bytes / 1_000_000)} MB`;
}

const validator = { validate, parseJsonBody, formatMegabytes };

export default validator;
