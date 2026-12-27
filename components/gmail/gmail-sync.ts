"use client";

import { useSWRConfig } from "swr";
import { getOldestSync } from "@/lib/connection-sync";
import { SUMMARY_ENDPOINT } from "@/lib/endpoints";
import { useAutoSync } from "@/lib/use-auto-sync";
import type { Connection } from "@/models/connection";
import type { GmailSyncResult } from "@/models/gmail-thread";

export const GMAIL_THREADS_ENDPOINT = "/api/v1/gmail/threads";
const GMAIL_SYNC_ENDPOINT = "/api/v1/gmail/sync";
const STALE_AFTER_MS = 5 * 60 * 1000;

/**
 * Sincroniza as caixas de entrada enquanto a tela está aberta e atualiza todas
 * as listas que dependem delas (a página, o cartão e os números do Início).
 */
export function useGmailSync(connections: Connection[] | undefined) {
  const { mutate } = useSWRConfig();

  return useAutoSync<{ results: GmailSyncResult[] }>({
    endpoint: GMAIL_SYNC_ENDPOINT,
    lastSyncedAt: getOldestSync(connections ?? []),
    enabled: connections?.some(({ status }) => status === "active") ?? false,
    staleAfterMs: STALE_AFTER_MS,
    onSynced: () =>
      mutate(
        (key) =>
          typeof key === "string" &&
          (key.startsWith(GMAIL_THREADS_ENDPOINT) || key === SUMMARY_ENDPOINT),
      ),
  });
}
