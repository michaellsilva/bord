import * as z from "zod";
import database from "@/infra/database";
import { PublicError } from "@/infra/errors";
import github, {
  GitHubError,
  type GitHubIssue,
  type GitHubIssueFilter,
} from "@/infra/github";
import { containsPattern } from "@/infra/sql";
import validator from "@/infra/validator";
import connection, { type Connection } from "@/models/connection";
import { toPublicError, type GitHubCredentials } from "@/models/github-account";

export type GitHubIssueKind = "issue" | "pull_request";
export type GitHubIssueRelation = GitHubIssueFilter;

export type GitHubIssueItem = {
  id: string;
  connection_id: string;
  account_name: string;
  kind: GitHubIssueKind;
  repository: string;
  number: number;
  title: string;
  html_url: string;
  author_login: string | null;
  labels: { name: string; color: string | null }[];
  comments: number;
  relations: GitHubIssueRelation[];
  created_at: string;
  updated_at: string;
};

export type GitHubIssueCounts = Record<
  GitHubIssueKind,
  Record<GitHubIssueRelation, number>
>;

export type GitHubIssueList = {
  items: GitHubIssueItem[];
  /** Repositórios com alguma issue guardada, para o filtro. */
  repositories: string[];
  /** Totais por tipo e por relação, sem os filtros de repositório e de busca. */
  counts: GitHubIssueCounts;
  connections: Connection[];
};

export type GitHubSyncResult = {
  connection_id: string;
  account_name: string;
  status: "synced" | "failed";
  issues: number;
  pull_requests: number;
  message: string | null;
  action: string | null;
};

const RELATIONS = ["assigned", "created", "mentioned"] as const;
const KINDS = ["issue", "pull_request"] as const;
const MAX_ITEMS = 500;

const listSchema = z.object({
  relation: z
    .enum(RELATIONS, {
      error: "O filtro relation aceita assigned, created ou mentioned.",
    })
    .optional(),
  kind: z
    .enum(KINDS, { error: "O filtro kind aceita issue ou pull_request." })
    .optional(),
  repository: z
    .string()
    .trim()
    .max(255, { error: "O filtro repository é longo demais." })
    .optional(),
  q: z
    .string()
    .trim()
    .max(200, { error: "A busca pode ter no máximo 200 caracteres." })
    .optional(),
  limit: z.coerce
    .number({ error: "O limite precisa ser um número." })
    .int({ error: "O limite precisa ser um número inteiro." })
    .min(1, { error: "O limite precisa ser de pelo menos 1." })
    .max(MAX_ITEMS, { error: `O limite pode ser de no máximo ${MAX_ITEMS}.` })
    .default(MAX_ITEMS),
});

type IssueRow = {
  id: string;
  connection_id: string;
  account_name: string;
  kind: GitHubIssueKind;
  repository: string;
  number: number;
  title: string;
  html_url: string;
  author_login: string | null;
  labels: GitHubIssueItem["labels"];
  comments: number;
  is_assigned: boolean;
  is_created: boolean;
  is_mentioned: boolean;
  github_created_at: Date;
  github_updated_at: Date;
};

const RELATION_COLUMN: Record<GitHubIssueRelation, string> = {
  assigned: "is_assigned",
  created: "is_created",
  mentioned: "is_mentioned",
};

/** Lista as issues guardadas, da atualizada mais recentemente para a mais antiga. */
async function findAll(input: unknown = {}): Promise<GitHubIssueList> {
  const filters = validator.validate(input, listSchema);

  const conditions: string[] = [];
  const values: unknown[] = [];
  const addCondition = (sql: string, value: unknown) => {
    values.push(value);
    conditions.push(sql.replace("?", `$${values.length}`));
  };

  if (filters.relation) {
    conditions.push(`issues.${RELATION_COLUMN[filters.relation]}`);
  }
  if (filters.kind) addCondition("issues.kind = ?", filters.kind);
  if (filters.repository) {
    addCondition("issues.repository = ?", filters.repository);
  }
  if (filters.q) {
    addCondition("issues.title ILIKE ?", containsPattern(filters.q));
  }
  values.push(filters.limit);

  const [items, repositories, counts, connections] = await Promise.all([
    database.query<IssueRow>(
      `SELECT issues.id, issues.connection_id, connections.account_name,
              issues.kind, issues.repository, issues.number, issues.title,
              issues.html_url, issues.author_login, issues.labels,
              issues.comments, issues.is_assigned, issues.is_created,
              issues.is_mentioned, issues.github_created_at,
              issues.github_updated_at
       FROM github_issues AS issues
       JOIN connections ON connections.id = issues.connection_id
       ${conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY issues.github_updated_at DESC, issues.github_id DESC
       LIMIT $${values.length};`,
      values,
    ),
    database.query<{ repository: string }>(
      `SELECT DISTINCT repository FROM github_issues
       ORDER BY repository;`,
    ),
    database.query<{
      kind: GitHubIssueKind;
      assigned: number;
      created: number;
      mentioned: number;
    }>(
      `SELECT kind,
              count(*) FILTER (WHERE is_assigned)::int AS assigned,
              count(*) FILTER (WHERE is_created)::int AS created,
              count(*) FILTER (WHERE is_mentioned)::int AS mentioned
       FROM github_issues
       GROUP BY kind;`,
    ),
    connection.findAllByProvider("github"),
  ]);

  const emptyCounts = { assigned: 0, created: 0, mentioned: 0 };

  return {
    items: items.rows.map(toItem),
    repositories: repositories.rows.map(({ repository }) => repository),
    counts: {
      issue: { ...emptyCounts },
      pull_request: { ...emptyCounts },
      ...Object.fromEntries(
        counts.rows.map(({ kind, ...relationCounts }) => [
          kind,
          relationCounts,
        ]),
      ),
    },
    connections,
  };
}

// Uma sincronização por conta de cada vez: pedidos simultâneos (a página e o
// Início abertos, por exemplo) esperam a mesma. Fica no `globalThis` para
// sobreviver ao hot reload.
const globalForSync = globalThis as typeof globalThis & {
  bordGitHubSyncs?: Map<string, Promise<GitHubSyncResult>>;
};
const runningSyncs = (globalForSync.bordGitHubSyncs ??= new Map<
  string,
  Promise<GitHubSyncResult>
>());

/** Sincroniza todas as contas do GitHub conectadas, uma depois da outra. */
async function syncAll(): Promise<GitHubSyncResult[]> {
  const connections = await connection.findAllByProvider("github");
  const results: GitHubSyncResult[] = [];

  for (const githubConnection of connections) {
    results.push(await syncConnection(githubConnection));
  }

  return results;
}

function syncConnection(
  githubConnection: Connection,
): Promise<GitHubSyncResult> {
  const running = runningSyncs.get(githubConnection.id);
  if (running) return running;

  const sync = runSync(githubConnection).finally(() =>
    runningSyncs.delete(githubConnection.id),
  );
  runningSyncs.set(githubConnection.id, sync);

  return sync;
}

async function runSync(
  githubConnection: Connection,
): Promise<GitHubSyncResult> {
  const result = {
    connection_id: githubConnection.id,
    account_name: githubConnection.account_name,
  };

  try {
    const { token } = await connection.getCredentials<GitHubCredentials>(
      githubConnection.id,
    );

    // Uma consulta de cada vez: o GitHub pede para evitar requisições em
    // paralelo com o mesmo token.
    const fetched = new Map<number, StoredIssue>();
    for (const relation of RELATIONS) {
      for (const issue of await github.listOpenIssues(token, relation)) {
        const stored = fetched.get(issue.id) ?? toStoredIssue(issue);
        stored[RELATION_COLUMN[relation] as "is_assigned"] = true;
        fetched.set(issue.id, stored);
      }
    }

    const issues = [...fetched.values()];
    await store(githubConnection.id, issues);
    await connection.markSynced(githubConnection.id);

    return {
      ...result,
      status: "synced",
      issues: issues.filter(({ kind }) => kind === "issue").length,
      pull_requests: issues.filter(({ kind }) => kind === "pull_request")
        .length,
      message: null,
      action: null,
    };
  } catch (error) {
    const failure = toSyncFailure(error);

    // Token recusado não se resolve sozinho: a conta fica marcada com erro
    // até o usuário conectar de novo.
    if (
      error instanceof GitHubError &&
      (error.kind === "unauthorized" || error.kind === "forbidden")
    ) {
      await connection.markError(
        githubConnection.id,
        `${failure.message} ${failure.action}`,
      );
    }

    return {
      ...result,
      status: "failed",
      issues: 0,
      pull_requests: 0,
      message: failure.message,
      action: failure.action,
    };
  }
}

function toSyncFailure(error: unknown): { message: string; action: string } {
  if (error instanceof GitHubError && error.kind === "unauthorized") {
    return {
      message: "O GitHub recusou o token desta conta (expirado ou revogado).",
      action: "Cole um token novo em Conexões.",
    };
  }
  if (error instanceof GitHubError && error.kind === "forbidden") {
    return {
      message: "O token desta conta não tem permissão para ler issues.",
      action: "Crie um token com leitura de issues e cole em Conexões.",
    };
  }

  const publicError = toPublicError(error);
  if (publicError instanceof PublicError) {
    return { message: publicError.message, action: publicError.action };
  }

  // Erro que ninguém previu: sobe para virar um 500 com log.
  throw error;
}

type StoredIssue = {
  github_id: number;
  kind: GitHubIssueKind;
  repository: string;
  number: number;
  title: string;
  html_url: string;
  author_login: string | null;
  labels: GitHubIssueItem["labels"];
  comments: number;
  is_assigned: boolean;
  is_created: boolean;
  is_mentioned: boolean;
  github_created_at: string;
  github_updated_at: string;
};

function toStoredIssue(issue: GitHubIssue): StoredIssue {
  return {
    github_id: issue.id,
    // A API de issues devolve pull requests junto; eles trazem `pull_request`.
    kind:
      issue.pull_request || /\/pull\/\d+$/.test(issue.html_url)
        ? "pull_request"
        : "issue",
    repository:
      issue.repository?.full_name ??
      issue.repository_url?.split("/repos/")[1] ??
      "",
    number: issue.number,
    title: issue.title,
    html_url: issue.html_url,
    author_login: issue.user?.login ?? null,
    labels: (issue.labels ?? []).map((label) =>
      typeof label === "string"
        ? { name: label, color: null }
        : { name: label.name ?? "", color: label.color ?? null },
    ),
    comments: issue.comments ?? 0,
    is_assigned: false,
    is_created: false,
    is_mentioned: false,
    github_created_at: issue.created_at,
    github_updated_at: issue.updated_at,
  };
}

/** Grava o resultado de uma sincronização: atualiza, insere e remove o que fechou. */
async function store(connectionId: string, issues: StoredIssue[]) {
  await database.transaction(async (query) => {
    await query(
      `INSERT INTO github_issues
         (connection_id, github_id, kind, repository, number, title, html_url,
          author_login, labels, comments, is_assigned, is_created,
          is_mentioned, github_created_at, github_updated_at)
       SELECT $1, fetched.*
       FROM jsonb_to_recordset($2::jsonb) AS fetched(
         github_id bigint, kind text, repository text, number integer,
         title text, html_url text, author_login text, labels jsonb,
         comments integer, is_assigned boolean, is_created boolean,
         is_mentioned boolean, github_created_at timestamptz,
         github_updated_at timestamptz
       )
       ON CONFLICT (connection_id, github_id) DO UPDATE SET
         kind = EXCLUDED.kind,
         repository = EXCLUDED.repository,
         number = EXCLUDED.number,
         title = EXCLUDED.title,
         html_url = EXCLUDED.html_url,
         author_login = EXCLUDED.author_login,
         labels = EXCLUDED.labels,
         comments = EXCLUDED.comments,
         is_assigned = EXCLUDED.is_assigned,
         is_created = EXCLUDED.is_created,
         is_mentioned = EXCLUDED.is_mentioned,
         github_created_at = EXCLUDED.github_created_at,
         github_updated_at = EXCLUDED.github_updated_at,
         synced_at = now();`,
      [connectionId, JSON.stringify(issues)],
    );

    // O que não veio nesta busca foi fechado ou deixou de envolver o usuário.
    await query(
      `DELETE FROM github_issues
       WHERE connection_id = $1 AND github_id <> ALL($2::bigint[]);`,
      [connectionId, issues.map(({ github_id }) => github_id)],
    );
  });
}

function toItem(row: IssueRow): GitHubIssueItem {
  return {
    id: row.id,
    connection_id: row.connection_id,
    account_name: row.account_name,
    kind: row.kind,
    repository: row.repository,
    number: row.number,
    title: row.title,
    html_url: row.html_url,
    author_login: row.author_login,
    labels: row.labels,
    comments: row.comments,
    relations: RELATIONS.filter(
      (relation) => row[RELATION_COLUMN[relation] as "is_assigned"],
    ),
    created_at: row.github_created_at.toISOString(),
    updated_at: row.github_updated_at.toISOString(),
  };
}

const githubIssue = { findAll, syncAll };

export default githubIssue;
