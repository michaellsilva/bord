import { CircleDot, GitPullRequest, MessageSquare } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";
import type { GitHubIssueItem } from "@/models/github-issue";

const numberFormat = new Intl.NumberFormat("pt-BR");

export default function IssueRow({
  issue,
  showAccount,
}: {
  issue: GitHubIssueItem;
  /** Com mais de uma conta conectada, mostra de qual delas veio a issue. */
  showAccount: boolean;
}) {
  const Icon = issue.kind === "pull_request" ? GitPullRequest : CircleDot;

  return (
    <li className="flex gap-3 py-3">
      <Icon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
      />

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <a
          href={issue.html_url}
          target="_blank"
          rel="noreferrer"
          className="self-start rounded-sm font-medium break-words underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          {issue.title}
          <span className="sr-only"> (abre no GitHub, em outra aba)</span>
        </a>

        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-500 dark:text-zinc-400">
          <span translate="no" className="break-all">
            {issue.repository}#{issue.number}
          </span>
          {issue.author_login ? (
            <span>
              por <span translate="no">{issue.author_login}</span>
            </span>
          ) : null}
          {showAccount ? (
            <span>
              conta <span translate="no">{issue.account_name}</span>
            </span>
          ) : null}
          {issue.comments > 0 ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <MessageSquare aria-hidden="true" className="size-3.5" />
              {numberFormat.format(issue.comments)}
              <span className="sr-only">
                {issue.comments === 1 ? " comentário" : " comentários"}
              </span>
            </span>
          ) : null}
          {issue.labels.map((label) => (
            <span
              key={label.name}
              translate="no"
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-zinc-200 px-2 py-0.5 text-xs text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
            >
              {label.color && /^[0-9a-f]{6}$/i.test(label.color) ? (
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: `#${label.color}` }}
                />
              ) : null}
              <span className="truncate">{label.name}</span>
            </span>
          ))}
        </p>
      </div>

      <time
        dateTime={issue.updated_at}
        className="shrink-0 text-sm text-zinc-500 tabular-nums dark:text-zinc-400"
      >
        {formatRelativeTime(issue.updated_at)}
      </time>
    </li>
  );
}
