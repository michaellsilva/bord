import * as z from "zod";
import { ServiceError, ValidationError } from "@/infra/errors";
import github, { GitHubError } from "@/infra/github";
import validator from "@/infra/validator";
import connection, { type Connection } from "@/models/connection";

export type GitHubCredentials = { token: string };

const connectSchema = z.object(
  {
    token: z
      .string({ error: "Informe o token de acesso do GitHub." })
      .trim()
      .min(1, { error: "Informe o token de acesso do GitHub." })
      .max(255, { error: "O token de acesso do GitHub é longo demais." })
      // Só caracteres visíveis: o token vai dentro de um cabeçalho HTTP.
      .regex(/^[\x21-\x7E]+$/, {
        error: "O token de acesso do GitHub tem caracteres inválidos.",
      }),
  },
  { error: "Informe o token de acesso do GitHub." },
);

/**
 * Conecta uma conta do GitHub a partir de um token de acesso pessoal. O token
 * é testado antes de ser guardado: precisa identificar o usuário e conseguir
 * ler issues.
 */
async function connect(
  input: unknown,
): Promise<{ connection: Connection; created: boolean }> {
  const { token } = validator.validate(input, connectSchema);

  try {
    const { user, tokenInfo } = await github.getAuthenticatedUser(token);
    await github.listOpenIssues(token, "assigned", { maxPages: 1 });

    return await connection.save<GitHubCredentials>({
      provider: "github",
      accountId: String(user.id),
      accountName: user.login,
      credentials: { token },
      metadata: {
        name: user.name,
        html_url: user.html_url,
        scopes: tokenInfo.scopes,
        token_expires_at: tokenInfo.expiresAt,
      },
    });
  } catch (error) {
    throw toPublicError(error);
  }
}

/** Traduz uma falha do GitHub para o contrato de erro da API do bord. */
export function toPublicError(error: unknown): unknown {
  if (!(error instanceof GitHubError)) return error;

  switch (error.kind) {
    case "unauthorized":
      return new ValidationError({
        cause: error,
        message: "O GitHub não reconheceu este token.",
        action: "Confira se o token foi copiado inteiro e se não expirou.",
      });
    case "forbidden":
      return new ValidationError({
        cause: error,
        message: "Este token não tem permissão para ler issues.",
        action: "Crie o token com a permissão de leitura de issues.",
      });
    case "rate_limited":
      return new ServiceError({
        cause: error,
        message: "O limite de requisições do GitHub foi atingido.",
        action: `Tente de novo depois das ${formatTime(error.resetAt)}.`,
      });
    case "unavailable":
      return new ServiceError({
        cause: error,
        message: "Não foi possível falar com o GitHub.",
        action: "Verifique sua conexão com a internet e tente de novo.",
      });
  }
}

function formatTime(date: Date | undefined): string {
  return new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" }).format(
    date ?? new Date(Date.now() + 60_000),
  );
}

const githubAccount = { connect };

export default githubAccount;
