"use client";

import Link from "next/link";
import useSWR from "swr";
import { ApiError, fetchJson } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format";
import type { GmailThreadList } from "@/models/gmail-thread";
import { GMAIL_THREADS_ENDPOINT, useGmailSync } from "./gmail-sync";

const RECENT_THREADS = 3;
const REFRESH_EVERY_MS = 60_000;
const numberFormat = new Intl.NumberFormat("pt-BR");

/** Chave do SWR do resumo do Gmail; quem usar a mesma divide a requisição. */
export const GMAIL_SUMMARY_KEY = `${GMAIL_THREADS_ENDPOINT}?unread=true&limit=${RECENT_THREADS}`;

const LINK_STYLES =
  "rounded-md underline decoration-zinc-400 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

/** E-mails não lidos por conta, para o cartão do Início. */
export default function GmailSummary() {
  const { data, error } = useSWR<GmailThreadList, ApiError>(
    GMAIL_SUMMARY_KEY,
    fetchJson,
    { refreshInterval: REFRESH_EVERY_MS },
  );
  useGmailSync(data?.connections);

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
          Conectar o Gmail
        </Link>
      </p>
    );
  }

  const unread = data.counts.reduce((sum, count) => sum + count.unread, 0);
  const hasError = data.connections.some(({ status }) => status === "error");

  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
      <p className="tabular-nums">
        <Link href="/gmail?unread=true" className={LINK_STYLES}>
          {numberFormat.format(unread)}{" "}
          {unread === 1 ? "conversa não lida" : "conversas não lidas"}
        </Link>
      </p>

      {data.counts.length > 1 ? (
        <ul className="flex flex-col gap-1 text-zinc-600 dark:text-zinc-400">
          {data.counts.map((count) => (
            <li key={count.connection_id} className="flex items-baseline gap-2">
              <Link
                href={`/gmail?account=${count.connection_id}&unread=true`}
                translate="no"
                className={`min-w-0 truncate ${LINK_STYLES}`}
              >
                {count.account_name}
              </Link>
              <span className="ml-auto shrink-0 tabular-nums">
                {numberFormat.format(count.unread)}
                <span className="sr-only">
                  {count.unread === 1 ? " não lida" : " não lidas"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {hasError ? (
        <p className="text-red-600 dark:text-red-400">
          Uma conta parou de sincronizar.{" "}
          <Link href="/connections" className={LINK_STYLES}>
            Ver em Conexões
          </Link>
        </p>
      ) : null}

      <ul className="flex flex-col gap-1.5">
        {data.items.map((thread) => (
          <li key={thread.id} className="flex items-baseline gap-2">
            <a
              href={thread.url}
              target="_blank"
              rel="noreferrer"
              className={`min-w-0 truncate ${LINK_STYLES}`}
            >
              {thread.subject}
            </a>
            <span className="ml-auto shrink-0 text-zinc-500 dark:text-zinc-400">
              {formatRelativeTime(thread.last_message_at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
