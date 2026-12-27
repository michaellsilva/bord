"use client";

import { useSWRConfig } from "swr";
import { getOldestSync } from "@/lib/connection-sync";
import { SUMMARY_ENDPOINT } from "@/lib/endpoints";
import { useAutoSync } from "@/lib/use-auto-sync";
import type { Connection } from "@/models/connection";
import type { GitHubSyncResult } from "@/models/github-issue";

export const GITHUB_ISSUES_ENDPOINT = "/api/v1/github/issues";
const GITHUB_SYNC_ENDPOINT = "/api/v1/github/sync";
const STALE_AFTER_MS = 5 * 60 * 1000;

/**
 * Sincroniza as issues do GitHub enquanto a tela está aberta e atualiza todas
 * as listas que dependem delas (a página, o cartão e os números do Início).
 */
export function useGitHubSync(connections: Connection[] | undefined) {
  const { mutate } = useSWRConfig();

  return useAutoSync<{ results: GitHubSyncResult[] }>({
    endpoint: GITHUB_SYNC_ENDPOINT,
    lastSyncedAt: getOldestSync(connections ?? []),
    enabled: connections?.some(({ status }) => status === "active") ?? false,
    staleAfterMs: STALE_AFTER_MS,
    onSynced: () =>
      mutate(
        (key) =>
          typeof key === "string" &&
          (key.startsWith(GITHUB_ISSUES_ENDPOINT) || key === SUMMARY_ENDPOINT),
      ),
  });
}
