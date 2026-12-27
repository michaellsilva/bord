"use client";

import { useState } from "react";
import useSWR from "swr";
import UnderConstructionBadge from "@/components/panel/under-construction-badge";
import { buttonStyles } from "@/components/ui/button-styles";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { ApiError, fetchJson, sendJson } from "@/lib/api-client";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import type { Connection } from "@/models/connection";
import { PROVIDERS } from "./providers";

export const CONNECTIONS_ENDPOINT = "/api/v1/connections";

export default function ConnectionManager() {
  const {
    data: connections,
    error,
    mutate,
  } = useSWR<Connection[], ApiError>(CONNECTIONS_ENDPOINT, fetchJson);
  const [toDisconnect, setToDisconnect] = useState<Connection | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  async function disconnect() {
    if (!toDisconnect) return;

    setIsDisconnecting(true);
    setDisconnectError(null);

    try {
      await sendJson(`${CONNECTIONS_ENDPOINT}/${toDisconnect.id}`, "DELETE");
    } catch (caughtError) {
      setDisconnectError((caughtError as ApiError).message);
      setIsDisconnecting(false);
      return;
    }

    await mutate(
      (current) => current?.filter(({ id }) => id !== toDisconnect.id),
      { revalidate: false },
    );
    setIsDisconnecting(false);
    setToDisconnect(null);
  }

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error.message} {error.action}
      </p>
    );
  }

  if (connections === undefined) {
    return (
      <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
        Carregando conexões…
      </p>
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {PROVIDERS.map((provider) => {
        const accounts = connections.filter(
          (connection) => connection.provider === provider.id,
        );

        return (
          <section
            key={provider.id}
            aria-labelledby={`provider-${provider.id}`}
            className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-1">
                <h2 id={`provider-${provider.id}`} className="font-medium">
                  <span translate="no">{provider.name}</span>
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {provider.description}
                </p>
              </div>
              {provider.connect === null ? <UnderConstructionBadge /> : null}
            </div>

            {accounts.length > 0 ? (
              <ul className="flex flex-col divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {accounts.map((account) => (
                  <li
                    key={account.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span translate="no" className="font-medium break-words">
                        {account.account_name}
                      </span>
                      <AccountStatus account={account} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setToDisconnect(account)}
                      className={buttonStyles("secondary")}
                    >
                      Desconectar
                      <span className="sr-only"> {account.account_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : provider.connect !== null ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Nenhuma conta conectada.
              </p>
            ) : null}

            {provider.connect}
          </section>
        );
      })}

      <ConfirmDialog
        open={toDisconnect !== null}
        title="Desconectar conta?"
        confirmLabel="Desconectar"
        confirmingLabel="Desconectando…"
        isConfirming={isDisconnecting}
        error={disconnectError}
        onConfirm={disconnect}
        onCancel={() => {
          setToDisconnect(null);
          setDisconnectError(null);
        }}
      >
        O bord apaga o acesso a “{toDisconnect?.account_name}” e os dados
        copiados desta conta. Nada muda no serviço de origem, e você pode
        conectar de novo quando quiser.
      </ConfirmDialog>
    </div>
  );
}

function AccountStatus({ account }: { account: Connection }) {
  if (account.status === "error") {
    return (
      <span className="text-sm text-red-600 dark:text-red-400">
        Com erro: {account.status_message}
      </span>
    );
  }

  return (
    <span className="text-sm text-zinc-500 dark:text-zinc-400">
      Conectada em {formatDateTime(account.created_at)}
      {" · "}
      {account.last_synced_at
        ? `sincronizada ${formatRelativeTime(account.last_synced_at)}`
        : "ainda não sincronizada"}
    </span>
  );
}
