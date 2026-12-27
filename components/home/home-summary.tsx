"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import useSWR from "swr";
import { ApiError, fetchJson } from "@/lib/api-client";
import { SUMMARY_ENDPOINT } from "@/lib/endpoints";
import { formatRelativeTime } from "@/lib/format";
import type { Summary } from "@/models/summary";

const REFRESH_EVERY_MS = 30_000;
const numberFormat = new Intl.NumberFormat("pt-BR");

function plural(count: number, one: string, many: string): string {
  return `${numberFormat.format(count)} ${count === 1 ? one : many}`;
}

/**
 * Os números do momento, no topo do Início: issues atribuídas, e-mails não
 * lidos e quadros. Atualizam-se sozinhos: a cada 30 segundos, ao voltar para a
 * aba e sempre que uma sincronização termina.
 */
export default function HomeSummary() {
  const { data, error } = useSWR<Summary, ApiError>(
    SUMMARY_ENDPOINT,
    fetchJson,
    { refreshInterval: REFRESH_EVERY_MS },
  );

  if (error && !data) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error.message} {error.action}
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-busy={!data}>
      <li>
        <Tile
          label="Issues atribuídas a você"
          href={data?.github.accounts === 0 ? "/connections" : "/github"}
          value={
            data && data.github.accounts > 0
              ? numberFormat.format(data.github.assigned_issues)
              : null
          }
          hasError={(data?.github.accounts_with_error ?? 0) > 0}
        >
          {!data
            ? "Carregando…"
            : data.github.accounts === 0
              ? "Conecte o GitHub para ver"
              : plural(
                  data.github.assigned_pull_requests,
                  "pull request atribuído",
                  "pull requests atribuídos",
                )}
        </Tile>
      </li>

      <li>
        <Tile
          label="Conversas não lidas"
          href={
            data?.gmail.accounts === 0 ? "/connections" : "/gmail?unread=true"
          }
          value={
            data && data.gmail.accounts > 0
              ? numberFormat.format(data.gmail.unread_threads)
              : null
          }
          hasError={(data?.gmail.accounts_with_error ?? 0) > 0}
        >
          {!data
            ? "Carregando…"
            : data.gmail.accounts === 0
              ? "Conecte o Gmail para ver"
              : `em ${plural(data.gmail.accounts, "conta", "contas")}`}
        </Tile>
      </li>

      <li>
        <Tile
          label="Quadros"
          href="/boards"
          value={data ? numberFormat.format(data.boards.total) : null}
        >
          {!data ? (
            "Carregando…"
          ) : data.boards.latest ? (
            <>
              Último: <span translate="no">{data.boards.latest.name}</span>,{" "}
              {formatRelativeTime(data.boards.latest.updated_at)}
            </>
          ) : (
            "Crie o primeiro quadro"
          )}
        </Tile>
      </li>
    </ul>
  );
}

/** Um número com rótulo. O bloco inteiro leva à página que o detalha. */
function Tile({
  label,
  href,
  value,
  hasError = false,
  children,
}: {
  label: string;
  href: string;
  /** `null` enquanto não há número para mostrar. */
  value: string | null;
  /** Alguma conta deste módulo parou de sincronizar. */
  hasError?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex h-full flex-col gap-1 rounded-xl border border-zinc-200 p-5 hover:bg-zinc-500/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:border-zinc-800"
    >
      <span className="text-sm text-zinc-600 dark:text-zinc-400">{label}</span>
      <span className="text-4xl font-semibold tracking-tight tabular-nums">
        {value ?? <span aria-hidden="true">–</span>}
      </span>
      <span className="truncate text-sm text-zinc-500 dark:text-zinc-400">
        {children}
      </span>
      {hasError ? (
        <span className="flex items-center gap-1.5 text-sm text-red-600 dark:text-red-400">
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
          Uma conta parou de sincronizar
        </span>
      ) : null}
    </Link>
  );
}
