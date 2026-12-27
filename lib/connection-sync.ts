import type { Connection } from "@/models/connection";

/** O que toda sincronização de conta devolve, seja qual for o serviço. */
export type AccountSyncResult = {
  connection_id: string;
  account_name: string;
  status: "synced" | "failed";
  message: string | null;
  action: string | null;
};

export type AccountSyncFailure = {
  id: string;
  account_name: string;
  text: string | null;
  /** A conta só volta a funcionar depois de reconectada em Conexões. */
  needsReconnect: boolean;
};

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
 * Junta as contas que pararam de funcionar com as falhas passageiras (cota,
 * serviço fora do ar), que só aparecem no resultado da última sincronização.
 */
export function getSyncFailures(
  connections: Connection[],
  results: AccountSyncResult[] | undefined,
): AccountSyncFailure[] {
  return [
    ...connections
      .filter(({ status }) => status === "error")
      .map(({ id, account_name, status_message }) => ({
        id,
        account_name,
        text: status_message,
        needsReconnect: true,
      })),
    ...(results ?? [])
      .filter(
        (result) =>
          result.status === "failed" &&
          connections.find(({ id }) => id === result.connection_id)?.status ===
            "active",
      )
      .map(({ connection_id, account_name, message, action }) => ({
        id: connection_id,
        account_name,
        text: `${message} ${action}`,
        needsReconnect: false,
      })),
  ];
}
