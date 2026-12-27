/**
 * Cliente da API REST do GitHub. Só leitura. O endereço vem de
 * `GITHUB_API_URL`, o que permite apontar para um serviço local nos testes.
 */

// As respostas são lidas de forma tolerante (sem `assignee` no singular, que
// saiu nesta versão), então a anterior, 2022-11-28, também serviria.
const API_VERSION = "2026-03-10";
const TIMEOUT_MS = 15_000;
const PER_PAGE = 100;
/** Teto de páginas por consulta, para uma conta enorme não travar a sincronização. */
const MAX_PAGES = 10;

export type GitHubErrorKind =
  "unauthorized" | "forbidden" | "rate_limited" | "unavailable";

/** Falha ao falar com o GitHub. Os models traduzem para os erros públicos. */
export class GitHubError extends Error {
  readonly kind: GitHubErrorKind;
  /** Quando o limite de requisições volta a liberar. */
  readonly resetAt?: Date;

  constructor(
    kind: GitHubErrorKind,
    message: string,
    options: { cause?: unknown; resetAt?: Date } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "GitHubError";
    this.kind = kind;
    this.resetAt = options.resetAt;
  }
}

export type GitHubUser = {
  id: number;
  login: string;
  name: string | null;
  html_url: string;
};

export type GitHubIssue = {
  id: number;
  number: number;
  title: string;
  state: string;
  html_url: string;
  comments?: number;
  created_at: string;
  updated_at: string;
  user?: { login: string } | null;
  labels?: ({ name?: string; color?: string | null } | string)[];
  repository?: { full_name: string } | null;
  repository_url?: string;
  /** Presente quando o item é um pull request. */
  pull_request?: object | null;
};

export type GitHubIssueFilter = "assigned" | "created" | "mentioned";

export type GitHubTokenInfo = {
  /** Escopos de um token clássico; `null` em tokens de granularidade fina. */
  scopes: string[] | null;
  expiresAt: string | null;
};

function getApiUrl(): string {
  return (process.env.GITHUB_API_URL ?? "https://api.github.com").replace(
    /\/+$/,
    "",
  );
}

async function request(token: string, url: string): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": "local-dashboard",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new GitHubError("unavailable", "Sem resposta do GitHub.", {
      cause: error,
    });
  }

  if (response.ok) return response;

  // Lê e descarta o corpo: a mensagem do GitHub não vai para o usuário.
  await response.body?.cancel();

  if (response.status === 401) {
    throw new GitHubError("unauthorized", "O GitHub recusou o token.");
  }

  if (response.status === 403 || response.status === 429) {
    const resetAt = getRateLimitReset(response.headers);
    if (resetAt) {
      throw new GitHubError("rate_limited", "Limite de requisições atingido.", {
        resetAt,
      });
    }
    throw new GitHubError("forbidden", "O token não tem esta permissão.");
  }

  // Recurso fora do alcance do token costuma vir como 404.
  if (response.status === 404) {
    throw new GitHubError("forbidden", "O token não alcança este recurso.");
  }

  throw new GitHubError(
    "unavailable",
    `O GitHub respondeu com o status ${response.status}.`,
  );
}

function getRateLimitReset(headers: Headers): Date | null {
  const retryAfter = Number(headers.get("retry-after"));
  if (headers.has("retry-after") && Number.isFinite(retryAfter)) {
    return new Date(Date.now() + retryAfter * 1000);
  }

  if (headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(headers.get("x-ratelimit-reset"));
    return new Date(
      Number.isFinite(reset) && reset > 0 ? reset * 1000 : Date.now() + 60_000,
    );
  }

  return null;
}

/** `Link: <https://…?page=2>; rel="next", …` → a URL da próxima página. */
function getNextPageUrl(headers: Headers): string | null {
  const match = /<([^>]+)>;\s*rel="next"/.exec(headers.get("link") ?? "");
  if (!match) return null;

  // O token só segue para o mesmo servidor de onde veio a primeira página.
  const nextUrl = new URL(match[1], getApiUrl());
  return nextUrl.origin === new URL(getApiUrl()).origin ? nextUrl.href : null;
}

/** Quem é o dono do token, e o que os cabeçalhos dizem sobre o token. */
async function getAuthenticatedUser(
  token: string,
): Promise<{ user: GitHubUser; tokenInfo: GitHubTokenInfo }> {
  const response = await request(token, `${getApiUrl()}/user`);
  const user = (await response.json()) as GitHubUser;

  const scopes = response.headers.get("x-oauth-scopes");
  const expiration = response.headers.get(
    "github-authentication-token-expiration",
  );
  const expiresAt = expiration
    ? new Date(expiration.replace(" UTC", "Z").replace(" ", "T"))
    : null;

  return {
    user,
    tokenInfo: {
      scopes:
        scopes === null
          ? null
          : scopes
              .split(",")
              .map((scope) => scope.trim())
              .filter(Boolean),
      expiresAt:
        expiresAt && !Number.isNaN(expiresAt.getTime())
          ? expiresAt.toISOString()
          : null,
    },
  };
}

/**
 * Issues e pull requests abertos do usuário, em todos os repositórios que o
 * token enxerga. Segue a paginação até o fim (ou até `MAX_PAGES`).
 */
async function listOpenIssues(
  token: string,
  filter: GitHubIssueFilter,
  { maxPages = MAX_PAGES }: { maxPages?: number } = {},
): Promise<GitHubIssue[]> {
  const issues: GitHubIssue[] = [];
  let url: string | null =
    `${getApiUrl()}/issues?filter=${filter}&state=open&sort=updated&direction=desc&per_page=${PER_PAGE}`;

  for (let page = 0; url !== null && page < maxPages; page++) {
    const response = await request(token, url);
    issues.push(...((await response.json()) as GitHubIssue[]));
    url = getNextPageUrl(response.headers);
  }

  return issues;
}

const github = { getAuthenticatedUser, listOpenIssues };

export default github;
