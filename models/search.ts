import * as z from "zod";
import database from "@/infra/database";
import { containsPattern } from "@/infra/sql";
import validator from "@/infra/validator";
import type { GitHubIssueKind } from "@/models/github-issue";
import { buildThreadUrl } from "@/models/gmail-thread";

export type SearchResults = {
  query: string;
  boards: { id: string; name: string; updated_at: string }[];
  issues: {
    id: string;
    kind: GitHubIssueKind;
    title: string;
    repository: string;
    number: number;
    html_url: string;
    updated_at: string;
  }[];
  threads: {
    id: string;
    subject: string;
    sender_name: string | null;
    sender_email: string | null;
    account_name: string;
    is_unread: boolean;
    last_message_at: string;
    url: string;
  }[];
};

const MAX_PER_GROUP = 20;

const searchSchema = z.object({
  q: z
    .string({ error: "Informe o que buscar no parâmetro q." })
    .trim()
    .min(1, { error: "Informe o que buscar no parâmetro q." })
    .max(200, { error: "A busca pode ter no máximo 200 caracteres." }),
  limit: z.coerce
    .number({ error: "O limite precisa ser um número." })
    .int({ error: "O limite precisa ser um número inteiro." })
    .min(1, { error: "O limite precisa ser de pelo menos 1." })
    .max(MAX_PER_GROUP, {
      error: `O limite pode ser de no máximo ${MAX_PER_GROUP}.`,
    })
    .default(5),
});

/**
 * Busca em tudo o que o painel guarda: quadros pelo nome, issues pelo título
 * e pelo repositório, e-mails pelo assunto e pelo remetente. `limit` vale para
 * cada grupo; dentro do grupo, o mais recente vem primeiro.
 */
async function findAll(input: unknown): Promise<SearchResults> {
  const { q, limit } = validator.validate(input, searchSchema);
  const values = [containsPattern(q), limit];

  const [boards, issues, threads] = await Promise.all([
    database.query<{ id: string; name: string; updated_at: Date }>(
      `SELECT id, name, updated_at FROM boards
       WHERE name ILIKE $1
       ORDER BY updated_at DESC, id DESC
       LIMIT $2;`,
      values,
    ),
    database.query<{
      id: string;
      kind: GitHubIssueKind;
      title: string;
      repository: string;
      number: number;
      html_url: string;
      github_updated_at: Date;
    }>(
      `SELECT id, kind, title, repository, number, html_url, github_updated_at
       FROM github_issues
       WHERE title ILIKE $1 OR repository ILIKE $1
       ORDER BY github_updated_at DESC, id DESC
       LIMIT $2;`,
      values,
    ),
    database.query<{
      id: string;
      thread_id: string;
      subject: string;
      sender_name: string | null;
      sender_email: string | null;
      account_name: string;
      is_unread: boolean;
      last_message_at: Date;
    }>(
      `SELECT threads.id, threads.thread_id, threads.subject,
              threads.sender_name, threads.sender_email,
              connections.account_name, threads.is_unread,
              threads.last_message_at
       FROM gmail_threads AS threads
       JOIN connections ON connections.id = threads.connection_id
       WHERE threads.subject ILIKE $1 OR threads.sender_name ILIKE $1
          OR threads.sender_email ILIKE $1
       ORDER BY threads.last_message_at DESC, threads.id DESC
       LIMIT $2;`,
      values,
    ),
  ]);

  return {
    query: q,
    boards: boards.rows.map((row) => ({
      ...row,
      updated_at: row.updated_at.toISOString(),
    })),
    issues: issues.rows.map(({ github_updated_at, ...row }) => ({
      ...row,
      updated_at: github_updated_at.toISOString(),
    })),
    threads: threads.rows.map(({ thread_id, ...row }) => ({
      ...row,
      last_message_at: row.last_message_at.toISOString(),
      url: buildThreadUrl(row.account_name, thread_id),
    })),
  };
}

const search = { findAll };

export default search;
