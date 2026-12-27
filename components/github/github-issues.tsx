"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import useSWR from "swr";
import { buttonStyles } from "@/components/ui/button-styles";
import { ApiError, fetchJson } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format";
import type { GitHubIssueList } from "@/models/github-issue";
import {
  GITHUB_ISSUES_ENDPOINT,
  getOldestSync,
  useGitHubSync,
} from "./github-sync";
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
const SEARCH_DEBOUNCE_MS = 300;
const numberFormat = new Intl.NumberFormat("pt-BR");

const FIELD_STYLES =
  "rounded-md border border-zinc-300 bg-background px-2.5 py-1.5 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current md:text-sm dark:border-zinc-700";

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
  const failures = [
    ...data.connections
      .filter(({ status }) => status === "error")
      .map(({ id, account_name, status_message }) => ({
        id,
        account_name,
        text: status_message,
      })),
    // Falhas passageiras (limite de requisições, GitHub fora do ar) só
    // aparecem no resultado da sincronização.
    ...(sync.result?.results ?? [])
      .filter(
        (result) =>
          result.status === "failed" &&
          data.connections.find(({ id }) => id === result.connection_id)
            ?.status === "active",
      )
      .map(({ connection_id, account_name, message, action }) => ({
        id: connection_id,
        account_name,
        text: `${message} ${action}`,
      })),
  ];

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
              filters={{ ...filters, relation: relation.id }}
              isCurrent={filters.relation === relation.id}
            >
              {relation.label}
              <Count value={data.counts[filters.kind][relation.id]} />
            </FilterLink>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p
            role="status"
            aria-live="polite"
            className="text-zinc-500 dark:text-zinc-400"
          >
            {sync.isSyncing
              ? "Sincronizando…"
              : lastSyncedAt
                ? `Sincronizado ${formatRelativeTime(lastSyncedAt)}`
                : "Ainda não sincronizado"}
          </p>
          <button
            type="button"
            onClick={sync.syncNow}
            disabled={sync.isSyncing}
            className={buttonStyles("secondary")}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${sync.isSyncing ? "motion-safe:animate-spin" : ""}`}
            />
            Sincronizar agora
          </button>
        </div>
      </div>

      {sync.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {sync.error.message} {sync.error.action}
        </p>
      ) : null}

      {failures.length > 0 ? (
        <ul
          role="alert"
          className="flex flex-col gap-1 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {failures.map((failure) => (
            <li key={failure.id}>
              <span translate="no" className="font-medium">
                {failure.account_name}
              </span>
              : {failure.text}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label="Tipo"
          className="flex gap-1 rounded-lg bg-zinc-200/50 p-1 dark:bg-zinc-800/50"
        >
          {KINDS.map((kind) => (
            <FilterLink
              key={kind.id}
              filters={{ ...filters, kind: kind.id }}
              isCurrent={filters.kind === kind.id}
              variant="segment"
            >
              {kind.label}
              <Count value={data.counts[kind.id][filters.relation]} />
            </FilterLink>
          ))}
        </nav>

        <RepositoryFilter filters={filters} repositories={data.repositories} />
        <SearchFilter
          key={filters.q === "" ? "empty" : "typed"}
          filters={filters}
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

function Count({ value }: { value: number }) {
  return (
    <span className="rounded-full bg-zinc-500/15 px-1.5 text-xs tabular-nums">
      {numberFormat.format(value)}
    </span>
  );
}

/**
 * Link que troca um filtro sem navegar: atualiza a URL pela History API, que o
 * Next integra ao `useSearchParams`. Abrir em outra aba continua funcionando.
 */
function FilterLink({
  filters,
  isCurrent,
  variant = "tab",
  children,
}: {
  filters: IssueFilters;
  isCurrent: boolean;
  variant?: "tab" | "segment";
  children: ReactNode;
}) {
  const href = `/github${toQueryString(filters)}`;

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return;
    }
    event.preventDefault();
    window.history.pushState(null, "", href);
  }

  const styles =
    variant === "tab"
      ? `border-b-2 px-3 py-2 ${isCurrent ? "border-foreground font-medium" : "border-transparent text-zinc-600 hover:text-foreground dark:text-zinc-400"}`
      : `rounded-md px-3 py-1 ${isCurrent ? "bg-background font-medium shadow-sm" : "text-zinc-600 hover:text-foreground dark:text-zinc-400"}`;

  return (
    <a
      href={href}
      onClick={handleClick}
      aria-current={isCurrent ? "true" : undefined}
      className={`inline-flex items-center gap-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${styles}`}
    >
      {children}
    </a>
  );
}

function replaceFilters(filters: IssueFilters) {
  window.history.replaceState(null, "", `/github${toQueryString(filters)}`);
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

function SearchFilter({ filters }: { filters: IssueFilters }) {
  const inputId = useId();
  const [text, setText] = useState(filters.q);

  // A URL acompanha o que foi digitado, com um pequeno atraso.
  useEffect(() => {
    if (text.trim() === filters.q) return;

    const timer = setTimeout(
      () => replaceFilters({ ...filters, q: text.trim() }),
      SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [text, filters]);

  return (
    <div className="flex min-w-0 flex-1 basis-56 items-center">
      <label htmlFor={inputId} className="sr-only">
        Buscar pelo título
      </label>
      <input
        id={inputId}
        name="q"
        type="search"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Buscar pelo título…"
        className={`w-full min-w-0 ${FIELD_STYLES}`}
      />
    </div>
  );
}
