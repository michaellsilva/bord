"use client";

import Link from "next/link";
import useSWR from "swr";
import { ApiError, fetchJson } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format";
import type { GitHubIssueList } from "@/models/github-issue";
import { GITHUB_ISSUES_ENDPOINT, useGitHubSync } from "./github-sync";

const RECENT_ISSUES = 3;
const REFRESH_EVERY_MS = 60_000;
const numberFormat = new Intl.NumberFormat("pt-BR");

const LINK_STYLES =
  "rounded-md underline decoration-zinc-400 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

/** Issues atribuídas ao usuário, para o cartão do Início. */
export default function GitHubSummary() {
  const { data, error } = useSWR<GitHubIssueList, ApiError>(
    `${GITHUB_ISSUES_ENDPOINT}?relation=assigned&kind=issue&limit=${RECENT_ISSUES}`,
    fetchJson,
    { refreshInterval: REFRESH_EVERY_MS },
  );
  useGitHubSync(data?.connections);

  if (error && !data) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error.message}
      </p>
    );
  }

  if (!data) {
    return (
      <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
        Carregando…
      </p>
    );
  }

  if (data.connections.length === 0) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Nenhuma conta conectada.{" "}
        <Link href="/connections" className={LINK_STYLES}>
          Conectar o GitHub
        </Link>
      </p>
    );
  }

  const assignedIssues = data.counts.issue.assigned;
  const assignedPullRequests = data.counts.pull_request.assigned;
  const hasError = data.connections.some(({ status }) => status === "error");

  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
      <p className="tabular-nums">
        <Link href="/github" className={LINK_STYLES}>
          {numberFormat.format(assignedIssues)}{" "}
          {assignedIssues === 1 ? "issue atribuída" : "issues atribuídas"}
        </Link>
        {" · "}
        <Link href="/github?kind=pull_request" className={LINK_STYLES}>
          {numberFormat.format(assignedPullRequests)}{" "}
          {assignedPullRequests === 1 ? "pull request" : "pull requests"}
        </Link>
      </p>

      {hasError ? (
        <p className="text-red-600 dark:text-red-400">
          Uma conta parou de sincronizar.{" "}
          <Link href="/connections" className={LINK_STYLES}>
            Ver em Conexões
          </Link>
        </p>
      ) : null}

      <ul className="flex flex-col gap-1.5">
        {data.items.map((issue) => (
          <li key={issue.id} className="flex items-baseline gap-2">
            <a
              href={issue.html_url}
              target="_blank"
              rel="noreferrer"
              className={`min-w-0 truncate ${LINK_STYLES}`}
            >
              {issue.title}
            </a>
            <span className="ml-auto shrink-0 text-zinc-500 dark:text-zinc-400">
              {formatRelativeTime(issue.updated_at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
