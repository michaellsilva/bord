"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { SyncAlerts, SyncControl } from "@/components/panel/sync-status";
import { buttonStyles } from "@/components/ui/button-styles";
import FilterLink, { FilterCount } from "@/components/ui/filter-link";
import SearchField from "@/components/ui/search-field";
import { ApiError, fetchJson } from "@/lib/api-client";
import { getOldestSync, getSyncFailures } from "@/lib/connection-sync";
import type { GmailThreadList } from "@/models/gmail-thread";
import { GMAIL_THREADS_ENDPOINT, useGmailSync } from "./gmail-sync";
import {
  parseFilters,
  toQueryString,
  type ThreadFilters,
} from "./thread-filters";
import ThreadRow from "./thread-row";

const REFRESH_EVERY_MS = 60_000;

export default function GmailInbox() {
  const filters = parseFilters(useSearchParams());
  const { data, error } = useSWR<GmailThreadList, ApiError>(
    `${GMAIL_THREADS_ENDPOINT}${toQueryString(filters)}`,
    fetchJson,
    { keepPreviousData: true, refreshInterval: REFRESH_EVERY_MS },
  );
  const sync = useGmailSync(data?.connections);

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
        Carregando conversas…
      </p>
    );
  }

  if (data.connections.length === 0) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-3 rounded-xl border border-dashed border-zinc-300 p-6 dark:border-zinc-700">
        <p className="text-pretty text-zinc-600 dark:text-zinc-400">
          Nenhuma conta do Google conectada. Conecte as suas para ver aqui as
          caixas de entrada reunidas.
        </p>
        <Link href="/connections" className={buttonStyles("primary")}>
          Conectar o Gmail
        </Link>
      </div>
    );
  }

  const lastSyncedAt = getOldestSync(data.connections);
  const failures = getSyncFailures(data.connections, sync.result?.results);
  const hasSeveralAccounts = data.counts.length > 1;
  // Os contadores acompanham o filtro de conta, não o de não lidas.
  const visibleCounts = data.counts.filter(
    ({ connection_id }) =>
      filters.account === "" || connection_id === filters.account,
  );
  const total = visibleCounts.reduce((sum, count) => sum + count.total, 0);
  const unread = visibleCounts.reduce((sum, count) => sum + count.unread, 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {hasSeveralAccounts ? (
          <nav aria-label="Conta" className="flex min-w-0 flex-wrap gap-1">
            <FilterLink
              href={toHref({ ...filters, account: "" })}
              isCurrent={filters.account === ""}
            >
              Todas as contas
              <FilterCount
                value={data.counts.reduce(
                  (sum, count) => sum + count.unread,
                  0,
                )}
              />
            </FilterLink>
            {data.counts.map((count) => (
              <FilterLink
                key={count.connection_id}
                href={toHref({ ...filters, account: count.connection_id })}
                isCurrent={filters.account === count.connection_id}
              >
                <span translate="no" className="truncate">
                  {count.account_name}
                </span>
                <FilterCount value={count.unread} />
              </FilterLink>
            ))}
          </nav>
        ) : (
          <p translate="no" className="min-w-0 truncate text-sm font-medium">
            {data.counts[0]?.account_name}
          </p>
        )}

        <SyncControl
          isSyncing={sync.isSyncing}
          lastSyncedAt={lastSyncedAt}
          onSync={sync.syncNow}
        />
      </div>

      <SyncAlerts error={sync.error} failures={failures} />

      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label="Leitura"
          className="flex gap-1 rounded-lg bg-zinc-200/50 p-1 dark:bg-zinc-800/50"
        >
          <FilterLink
            href={toHref({ ...filters, unread: false })}
            isCurrent={!filters.unread}
            variant="segment"
          >
            Todas
            <FilterCount value={total} />
          </FilterLink>
          <FilterLink
            href={toHref({ ...filters, unread: true })}
            isCurrent={filters.unread}
            variant="segment"
          >
            Não lidas
            <FilterCount value={unread} />
          </FilterLink>
        </nav>

        <SearchField
          value={filters.q}
          onSearch={(q) =>
            window.history.replaceState(null, "", toHref({ ...filters, q }))
          }
          label="Buscar por assunto, remetente ou trecho"
        />
      </div>

      {data.items.length > 0 ? (
        <ul className="flex flex-col divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {data.items.map((thread) => (
            <ThreadRow
              key={thread.id}
              thread={thread}
              showAccount={hasSeveralAccounts && filters.account === ""}
            />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-zinc-300 px-5 py-10 text-center text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          {filters.q
            ? "Nada encontrado com esta busca."
            : !lastSyncedAt
              ? "As conversas aparecem aqui depois da primeira sincronização."
              : filters.unread
                ? "Nenhuma conversa não lida."
                : "Caixa de entrada vazia."}
        </p>
      )}

      <p className="text-sm text-pretty text-zinc-500 dark:text-zinc-400">
        O bord mostra as 50 conversas mais recentes da caixa de entrada de cada
        conta, só com remetente, assunto e trecho. Para ler ou responder, abra a
        conversa no Gmail.
      </p>
    </div>
  );
}

function toHref(filters: ThreadFilters): string {
  return `/gmail${toQueryString(filters)}`;
}
