import { formatRelativeTime } from "@/lib/format";
import type { GmailThreadItem } from "@/models/gmail-thread";

const numberFormat = new Intl.NumberFormat("pt-BR");

export default function ThreadRow({
  thread,
  showAccount,
}: {
  thread: GmailThreadItem;
  /** Com mais de uma conta conectada, mostra de qual delas é a conversa. */
  showAccount: boolean;
}) {
  const sender =
    thread.sender_name ?? thread.sender_email ?? "Remetente desconhecido";

  return (
    <li className="flex gap-3 py-3">
      <span
        aria-hidden="true"
        className={`mt-2 size-2 shrink-0 rounded-full ${thread.is_unread ? "bg-sky-500" : "bg-transparent"}`}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex items-baseline gap-2 text-sm">
          <span
            translate="no"
            title={thread.sender_email ?? undefined}
            className={`min-w-0 truncate ${thread.is_unread ? "font-semibold" : "text-zinc-600 dark:text-zinc-400"}`}
          >
            {sender}
          </span>
          {thread.message_count > 1 ? (
            <span className="shrink-0 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
              {numberFormat.format(thread.message_count)}
              <span className="sr-only"> mensagens</span>
            </span>
          ) : null}
          <time
            dateTime={thread.last_message_at}
            className="ml-auto shrink-0 text-zinc-500 tabular-nums dark:text-zinc-400"
          >
            {formatRelativeTime(thread.last_message_at)}
          </time>
        </p>

        <a
          href={thread.url}
          target="_blank"
          rel="noreferrer"
          className={`self-start rounded-sm break-words underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${thread.is_unread ? "font-medium" : ""}`}
        >
          {thread.is_unread ? (
            <span className="sr-only">Não lida: </span>
          ) : null}
          {thread.subject}
          <span className="sr-only"> (abre no Gmail, em outra aba)</span>
        </a>

        {thread.snippet ? (
          <p className="line-clamp-1 text-sm break-words text-zinc-500 dark:text-zinc-400">
            {thread.snippet}
          </p>
        ) : null}

        {showAccount ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            conta <span translate="no">{thread.account_name}</span>
          </p>
        ) : null}
      </div>
    </li>
  );
}
