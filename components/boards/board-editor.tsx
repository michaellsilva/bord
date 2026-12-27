"use client";

import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { useCallback, useRef, useState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { sendJson } from "@/lib/api-client";
import type { Board, BoardDocument } from "@/models/board";
import { BoardAssetStore } from "./board-asset-store";
import BoardCanvasLoader from "./board-canvas-loader";
import RenameBoardForm from "./rename-board-form";
import { useAutosave, type AutosaveState } from "./use-autosave";
import { useRenameToggle } from "./use-rename-toggle";

type PendingSave = { document: BoardDocument; files: BinaryFiles };

const SAVE_LABEL: Record<AutosaveState, string> = {
  saved: "Salvo",
  pending: "Alterações não salvas",
  saving: "Salvando…",
  error: "Não foi possível salvar",
};

export default function BoardEditor({ board }: { board: Board }) {
  const [assets] = useState(() => new BoardAssetStore(board.id));
  const [name, setName] = useState(board.name);
  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const { isRenaming, openRename, closeRename } =
    useRenameToggle(renameButtonRef);

  async function renameBoard(newName: string) {
    const updatedBoard = await sendJson<Board>(
      `/api/v1/boards/${board.id}`,
      "PATCH",
      { name: newName },
    );
    setName(updatedBoard.name);
  }

  // As imagens sobem antes do documento: o que foi salvo nunca aponta para
  // uma imagem que o servidor não tem.
  const save = useCallback(
    async ({ document, files }: PendingSave) => {
      await assets.uploadMissing(document, files);
      await sendJson(`/api/v1/boards/${board.id}`, "PATCH", { document });
    },
    [assets, board.id],
  );
  const autosave = useAutosave(save);
  const { queue } = autosave;

  const loadFiles = useCallback(
    () => assets.load(board.document),
    [assets, board.document],
  );
  const handleDocumentChange = useCallback(
    (document: BoardDocument, files: BinaryFiles) => queue({ document, files }),
    [queue],
  );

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

        {isRenaming ? (
          <RenameBoardForm
            initialName={name}
            onRename={renameBoard}
            onClose={closeRename}
          />
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <h1 className="min-w-0 truncate font-semibold tracking-tight">
              {name}
            </h1>
            <button
              ref={renameButtonRef}
              type="button"
              onClick={openRename}
              aria-label="Renomear quadro"
              title="Renomear"
              className={`${buttonStyles("icon")} shrink-0`}
            >
              <Pencil aria-hidden="true" className="size-4" />
            </button>
          </div>
        )}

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
          loadFiles={loadFiles}
          onDocumentChange={handleDocumentChange}
        />
      </div>
    </div>
  );
}
