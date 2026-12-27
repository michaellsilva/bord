"use client";

import useSWR, { type SWRConfiguration } from "swr";
import type { ErrorResponseBody } from "@/infra/errors";
import type { Status } from "@/models/status";

const STATUS_ENDPOINT = "/api/v1/status";
const REFRESH_INTERVAL_MS = 2_000;

const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
});
const numberFormat = new Intl.NumberFormat("pt-BR");

const UNREACHABLE_SERVER: Pick<ErrorResponseBody, "message" | "action"> = {
  message: "Não foi possível consultar o status.",
  action: "Verifique sua conexão e se o servidor está no ar.",
};

class StatusRequestError extends Error {
  readonly action: string;

  constructor({
    message,
    action,
  }: Pick<ErrorResponseBody, "message" | "action">) {
    super(message);
    this.name = "StatusRequestError";
    this.action = action;
  }
}

async function fetchStatus(url: string): Promise<Status> {
  let response: Response;

  try {
    response = await fetch(url);
  } catch {
    throw new StatusRequestError(UNREACHABLE_SERVER);
  }

  if (!response.ok) {
    const errorBody = (await response
      .json()
      .catch(() => null)) as ErrorResponseBody | null;
    throw new StatusRequestError(errorBody ?? UNREACHABLE_SERVER);
  }

  return (await response.json()) as Status;
}

const swrOptions: SWRConfiguration<Status, StatusRequestError> = {
  refreshInterval: REFRESH_INTERVAL_MS,
  // O SWR pausa o polling enquanto há erro e, por padrão, tenta de novo com
  // espera exponencial. Aqui a nova tentativa mantém o mesmo ritmo do polling,
  // para a página perceber logo que o serviço voltou.
  onErrorRetry: (_error, _key, _config, revalidate, options) => {
    setTimeout(() => void revalidate(options), REFRESH_INTERVAL_MS);
  },
};

export default function StatusPanel() {
  const { data, error } = useSWR<Status, StatusRequestError>(
    STATUS_ENDPOINT,
    fetchStatus,
    swrOptions,
  );

  // Durante uma falha o SWR mantém o último `data`; o erro tem prioridade
  // para a página não exibir números antigos como se fossem atuais.
  const status = error ? undefined : data;
  const databaseStatus = status?.dependencies.database;

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label="Situação geral"
        className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
      >
        <div role="status" aria-live="polite">
          {error ? (
            <Summary tone="error" title={error.message} detail={error.action} />
          ) : status ? (
            <Summary tone="ok" title="Todos os serviços estão operacionais" />
          ) : (
            <Summary tone="loading" title="Consultando status…" />
          )}
        </div>

        <p className="pl-[1.375rem] text-sm text-zinc-500 dark:text-zinc-400">
          Última atualização:{" "}
          {status ? (
            <time dateTime={status.updated_at} className="tabular-nums">
              {dateTimeFormat.format(new Date(status.updated_at))}
            </time>
          ) : (
            "—"
          )}
        </p>
      </section>

      <section
        aria-labelledby="database-heading"
        className="rounded-xl border border-zinc-200 dark:border-zinc-800"
      >
        <h2
          id="database-heading"
          className="border-b border-zinc-200 px-5 py-3 text-sm font-medium dark:border-zinc-800"
        >
          Banco de dados
        </h2>
        <dl className="divide-y divide-zinc-200 dark:divide-zinc-800">
          <Metric label="Versão do Postgres" value={databaseStatus?.version} />
          <Metric
            label="Conexões máximas"
            value={formatNumber(databaseStatus?.max_connections)}
          />
          <Metric
            label="Conexões abertas"
            value={formatNumber(databaseStatus?.opened_connections)}
          />
        </dl>
      </section>
    </div>
  );
}

function formatNumber(value: number | undefined): string | undefined {
  return value === undefined ? undefined : numberFormat.format(value);
}

const TONE_DOT_CLASS = {
  ok: "bg-emerald-500",
  error: "bg-red-500",
  loading: "bg-zinc-400 motion-safe:animate-pulse",
} as const;

type SummaryProps = {
  tone: keyof typeof TONE_DOT_CLASS;
  title: string;
  detail?: string;
};

function Summary({ tone, title, detail }: SummaryProps) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={`mt-2 size-2.5 shrink-0 rounded-full ${TONE_DOT_CLASS[tone]}`}
      />
      <div className="min-w-0">
        <p className="font-medium break-words">{title}</p>
        {detail ? (
          <p className="text-sm break-words text-zinc-600 dark:text-zinc-400">
            {detail}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3">
      <dt className="text-sm text-zinc-600 dark:text-zinc-400">{label}</dt>
      <dd className="font-mono text-sm tabular-nums">{value ?? "—"}</dd>
    </div>
  );
}
