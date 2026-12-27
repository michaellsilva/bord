"use client";

import { useSWRConfig } from "swr";
import { useAutoSync } from "@/lib/use-auto-sync";
import type { Connection } from "@/models/connection";
import type { GitHubSyncResult } from "@/models/github-issue";

export const GITHUB_ISSUES_ENDPOINT = "/api/v1/github/issues";
const GITHUB_SYNC_ENDPOINT = "/api/v1/github/sync";
const STALE_AFTER_MS = 5 * 60 * 1000;

/** A sincronização mais antiga entre as contas que estão funcionando. */
export function getOldestSync(connections: Connection[]): string | null {
  const active = connections.filter(({ status }) => status === "active");
  if (active.some(({ last_synced_at }) => last_synced_at === null)) return null;

  return (
    active
      .map(({ last_synced_at }) => last_synced_at as string)
      .sort()
      .at(0) ?? null
  );
}

/**
 * Sincroniza as issues do GitHub enquanto a tela está aberta e atualiza todas
 * as listas que dependem delas (a página e o cartão do Início).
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
          typeof key === "string" && key.startsWith(GITHUB_ISSUES_ENDPOINT),
      ),
  });
}
