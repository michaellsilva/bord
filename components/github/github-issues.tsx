"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId } from "react";
import useSWR from "swr";
import { SyncAlerts, SyncControl } from "@/components/panel/sync-status";
import { buttonStyles } from "@/components/ui/button-styles";
import FilterLink, { FilterCount } from "@/components/ui/filter-link";
import SearchField, { FIELD_STYLES } from "@/components/ui/search-field";
import { ApiError, fetchJson } from "@/lib/api-client";
import { getOldestSync, getSyncFailures } from "@/lib/connection-sync";
import type { GitHubIssueList } from "@/models/github-issue";
import { GITHUB_ISSUES_ENDPOINT, useGitHubSync } from "./github-sync";
import {
  KINDS,
  RELATIONS,
  parseFilters,
  toApiQueryString,
  toQueryString,
  type IssueFilters,
} from "./issue-filters";
import IssueRow from "./issue-row";

const REFRESH_EVERY_MS = 60_000;

export default function GitHubIssues() {
  const filters = parseFilters(useSearchParams());
  const { data, error } = useSWR<GitHubIssueList, ApiError>(
    `${GITHUB_ISSUES_ENDPOINT}${toApiQueryString(filters)}`,
    fetchJson,
    { keepPreviousData: true, refreshInterval: REFRESH_EVERY_MS },
  );
  const sync = useGitHubSync(data?.connections);

  if (error && !data) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error.message} {error.action}
      </p>
    );
  }

  if (!data) {
    return (
      <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
        Carregando issues…
      </p>
    );
  }

  if (data.connections.length === 0) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-3 rounded-xl border border-dashed border-zinc-300 p-6 dark:border-zinc-700">
        <p className="text-pretty text-zinc-600 dark:text-zinc-400">
          Nenhuma conta do GitHub conectada. Conecte a sua para ver aqui as
          issues e os pull requests abertos que envolvem você.
        </p>
        <Link href="/connections" className={buttonStyles("primary")}>
          Conectar o GitHub
        </Link>
      </div>
    );
  }

  const lastSyncedAt = getOldestSync(data.connections);
  const failures = getSyncFailures(data.connections, sync.result?.results);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Relação com as issues"
          className="flex flex-wrap gap-1"
        >
          {RELATIONS.map((relation) => (
            <FilterLink
              key={relation.id}
              href={toHref({ ...filters, relation: relation.id })}
              isCurrent={filters.relation === relation.id}
            >
              {relation.label}
              <FilterCount value={data.counts[filters.kind][relation.id]} />
            </FilterLink>
          ))}
        </nav>

        <SyncControl
          isSyncing={sync.isSyncing}
          lastSyncedAt={lastSyncedAt}
          onSync={sync.syncNow}
        />
      </div>

      <SyncAlerts error={sync.error} failures={failures} />

      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label="Tipo"
          className="flex gap-1 rounded-lg bg-zinc-200/50 p-1 dark:bg-zinc-800/50"
        >
          {KINDS.map((kind) => (
            <FilterLink
              key={kind.id}
              href={toHref({ ...filters, kind: kind.id })}
              isCurrent={filters.kind === kind.id}
              variant="segment"
            >
              {kind.label}
              <FilterCount value={data.counts[kind.id][filters.relation]} />
            </FilterLink>
          ))}
        </nav>

        <RepositoryFilter filters={filters} repositories={data.repositories} />
        <SearchField
          value={filters.q}
          onSearch={(q) => replaceFilters({ ...filters, q })}
          label="Buscar pelo título"
        />
      </div>

      {data.items.length > 0 ? (
        <ul className="flex flex-col divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {data.items.map((issue) => (
            <IssueRow
              key={issue.id}
              issue={issue}
              showAccount={data.connections.length > 1}
            />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-zinc-300 px-5 py-10 text-center text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          {filters.repository || filters.q
            ? "Nada encontrado com estes filtros."
            : lastSyncedAt
              ? "Nada aberto por aqui."
              : "As issues aparecem aqui depois da primeira sincronização."}
        </p>
      )}
    </div>
  );
}

function toHref(filters: IssueFilters): string {
  return `/github${toQueryString(filters)}`;
}

function replaceFilters(filters: IssueFilters) {
  window.history.replaceState(null, "", toHref(filters));
}

function RepositoryFilter({
  filters,
  repositories,
}: {
  filters: IssueFilters;
  repositories: string[];
}) {
  const selectId = useId();
  // Um repositório que veio da URL e não tem mais issues continua na lista,
  // para o filtro ativo não sumir da tela.
  const options = repositories.includes(filters.repository)
    ? repositories
    : [filters.repository, ...repositories].filter(Boolean);

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={selectId} className="sr-only">
        Repositório
      </label>
      <select
        id={selectId}
        name="repository"
        value={filters.repository}
        onChange={(event) =>
          replaceFilters({ ...filters, repository: event.target.value })
        }
        className={`max-w-64 ${FIELD_STYLES}`}
      >
        <option value="">Todos os repositórios</option>
        {options.map((repository) => (
          <option key={repository} value={repository}>
            {repository}
          </option>
        ))}
      </select>
    </div>
  );
}
