"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { ApiError, fetchJson, sendJson } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format";
import type { Board, BoardSummary } from "@/models/board";

export const BOARDS_ENDPOINT = "/api/v1/boards";

export default function BoardList() {
  const router = useRouter();
  const { data: boards, error } = useSWR<BoardSummary[], ApiError>(
    BOARDS_ENDPOINT,
    fetchJson,
  );
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<ApiError | null>(null);

  async function createBoard() {
    setIsCreating(true);
    setCreateError(null);

    try {
      const createdBoard = await sendJson<Board>(BOARDS_ENDPOINT, "POST", {});
      router.push(`/boards/${createdBoard.id}`);
    } catch (caughtError) {
      setCreateError(caughtError as ApiError);
      setIsCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={createBoard}
          disabled={isCreating}
          className="inline-flex items-center gap-2 rounded-md bg-foreground px-3.5 py-2 text-sm font-medium text-background hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60"
        >
          <Plus aria-hidden="true" className="size-4" />
          {isCreating ? "Criando…" : "Novo quadro"}
        </button>

        {createError ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {createError.message} {createError.action}
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error.message} {error.action}
        </p>
      ) : boards === undefined ? (
        <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
          Carregando quadros…
        </p>
      ) : boards.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 px-5 py-10 text-center text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          Nenhum quadro ainda. Crie o primeiro para começar a desenhar.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {boards.map((board) => (
            <li key={board.id}>
              <Link
                href={`/boards/${board.id}`}
                className="flex h-full flex-col gap-1.5 rounded-xl border border-zinc-200 p-5 hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:border-zinc-800 dark:hover:border-zinc-600"
              >
                <span className="font-medium break-words">{board.name}</span>
                <span className="text-sm text-zinc-500 dark:text-zinc-400">
                  Editado {formatRelativeTime(board.updated_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
