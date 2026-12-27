"use client";

import Link from "next/link";
import useSWR from "swr";
import { ApiError, fetchJson } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format";
import type { BoardSummary } from "@/models/board";

const RECENT_BOARDS = 3;
const REFRESH_EVERY_MS = 60_000;

const LINK_STYLES =
  "rounded-md underline decoration-zinc-400 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

/** Os quadros editados por último, para o cartão do Início. */
export default function BoardsSummary() {
  const { data: boards, error } = useSWR<BoardSummary[], ApiError>(
    "/api/v1/boards",
    fetchJson,
    { refreshInterval: REFRESH_EVERY_MS },
  );

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error.message}
      </p>
    );
  }

  if (boards === undefined) {
    return (
      <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
        Carregando…
      </p>
    );
  }

  if (boards.length === 0) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Nenhum quadro ainda.{" "}
        <Link href="/boards" className={LINK_STYLES}>
          Criar o primeiro
        </Link>
      </p>
    );
  }

  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
      <ul className="flex flex-col gap-1.5">
        {boards.slice(0, RECENT_BOARDS).map((board) => (
          <li key={board.id} className="flex items-baseline gap-2">
            <Link
              href={`/boards/${board.id}`}
              className={`min-w-0 truncate ${LINK_STYLES}`}
            >
              {board.name}
            </Link>
            <span className="ml-auto shrink-0 text-zinc-500 dark:text-zinc-400">
              {formatRelativeTime(board.updated_at)}
            </span>
          </li>
        ))}
      </ul>

      {boards.length > RECENT_BOARDS ? (
        <Link href="/boards" className={`self-start ${LINK_STYLES}`}>
          Ver os {boards.length} quadros
        </Link>
      ) : null}
    </div>
  );
}
