"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import { sendJson } from "@/lib/api-client";
import type { Board, BoardDocument } from "@/models/board";
import BoardCanvasLoader from "./board-canvas-loader";
import { useAutosave, type AutosaveState } from "./use-autosave";

const SAVE_LABEL: Record<AutosaveState, string> = {
  saved: "Salvo",
  pending: "Alterações não salvas",
  saving: "Salvando…",
  error: "Não foi possível salvar",
};

export default function BoardEditor({ board }: { board: Board }) {
  const saveDocument = useCallback(
    (document: BoardDocument) =>
      sendJson(`/api/v1/boards/${board.id}`, "PATCH", { document }),
    [board.id],
  );
  const autosave = useAutosave(saveDocument);

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
        <Link
          href="/boards"
          className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-200/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:text-zinc-400 dark:hover:bg-zinc-800/60"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Quadros
        </Link>

        <h1 className="min-w-0 flex-1 truncate font-semibold tracking-tight">
          {board.name}
        </h1>

        <div className="flex shrink-0 items-center gap-2 text-sm">
          <p
            role="status"
            aria-live="polite"
            className={
              autosave.state === "error"
                ? "text-red-600 dark:text-red-400"
                : "text-zinc-500 dark:text-zinc-400"
            }
          >
            {SAVE_LABEL[autosave.state]}
          </p>
          {autosave.state === "error" ? (
            <button
              type="button"
              onClick={autosave.retry}
              className="rounded-md border border-zinc-300 px-2 py-1 font-medium hover:bg-zinc-200/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:border-zinc-700 dark:hover:bg-zinc-800/60"
            >
              Tentar de novo
            </button>
          ) : null}
        </div>
      </header>

      <div className="min-h-0 flex-1">
        <BoardCanvasLoader
          initialDocument={board.document}
          onDocumentChange={autosave.queue}
        />
      </div>
    </div>
  );
}
