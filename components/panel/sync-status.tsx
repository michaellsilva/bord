import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import type { ApiError } from "@/lib/api-client";
import type { AccountSyncFailure } from "@/lib/connection-sync";
import { formatRelativeTime } from "@/lib/format";

/** Quando foi a última sincronização e o botão para sincronizar agora. */
export function SyncControl({
  isSyncing,
  lastSyncedAt,
  onSync,
}: {
  isSyncing: boolean;
  lastSyncedAt: string | null;
  onSync: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <p
        role="status"
        aria-live="polite"
        className="text-zinc-500 dark:text-zinc-400"
      >
        {isSyncing
          ? "Sincronizando…"
          : lastSyncedAt
            ? `Sincronizado ${formatRelativeTime(lastSyncedAt)}`
            : "Ainda não sincronizado"}
      </p>
      <button
        type="button"
        onClick={onSync}
        disabled={isSyncing}
        className={buttonStyles("secondary")}
      >
        <RefreshCw
          aria-hidden="true"
          className={`size-4 ${isSyncing ? "motion-safe:animate-spin" : ""}`}
        />
        Sincronizar agora
      </button>
    </div>
  );
}

/** O que deu errado na sincronização: a chamada em si ou contas específicas. */
export function SyncAlerts({
  error,
  failures,
}: {
  error: ApiError | null;
  failures: AccountSyncFailure[];
}) {
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error.message} {error.action}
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
              : {failure.text}{" "}
              {failure.needsReconnect ? (
                <Link
                  href="/connections"
                  className="rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                >
                  Abrir Conexões
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
