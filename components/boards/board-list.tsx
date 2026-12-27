"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import useSWR from "swr";
import { buttonStyles } from "@/components/ui/button-styles";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { ApiError, fetchJson, sendJson } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format";
import type { Board, BoardSummary } from "@/models/board";
import RenameBoardForm from "./rename-board-form";
import { useRenameToggle } from "./use-rename-toggle";

export const BOARDS_ENDPOINT = "/api/v1/boards";

export default function BoardList() {
  const router = useRouter();
  const {
    data: boards,
    error,
    mutate,
  } = useSWR<BoardSummary[], ApiError>(BOARDS_ENDPOINT, fetchJson);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<ApiError | null>(null);
  const [boardToDelete, setBoardToDelete] = useState<BoardSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  async function renameBoard(board: BoardSummary, name: string) {
    await sendJson(`${BOARDS_ENDPOINT}/${board.id}`, "PATCH", { name });
    await mutate();
  }

  async function deleteBoard() {
    if (!boardToDelete) return;

    setIsDeleting(true);
    setDeleteError(null);

    try {
      await sendJson(`${BOARDS_ENDPOINT}/${boardToDelete.id}`, "DELETE");
    } catch (caughtError) {
      setDeleteError(`${(caughtError as ApiError).message}`);
      setIsDeleting(false);
      return;
    }

    await mutate(
      (current) => current?.filter((board) => board.id !== boardToDelete.id),
      { revalidate: false },
    );
    setIsDeleting(false);
    setBoardToDelete(null);
  }

  function closeDeleteDialog() {
    setBoardToDelete(null);
    setDeleteError(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={createBoard}
          disabled={isCreating}
          className={buttonStyles("primary")}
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
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {boards.map((board) => (
            <BoardCard
              key={board.id}
              board={board}
              onRename={(name) => renameBoard(board, name)}
              onDelete={() => setBoardToDelete(board)}
            />
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={boardToDelete !== null}
        title="Excluir quadro?"
        confirmLabel="Excluir"
        confirmingLabel="Excluindo…"
        isConfirming={isDeleting}
        error={deleteError}
        onConfirm={deleteBoard}
        onCancel={closeDeleteDialog}
      >
        O quadro “{boardToDelete?.name}” e as imagens dele serão apagados. Esta
        ação não pode ser desfeita.
      </ConfirmDialog>
    </div>
  );
}

type BoardCardProps = {
  board: BoardSummary;
  onRename: (name: string) => Promise<void>;
  onDelete: () => void;
};

function BoardCard({ board, onRename, onDelete }: BoardCardProps) {
  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const { isRenaming, openRename, closeRename } =
    useRenameToggle(renameButtonRef);

  return (
    <li className="flex h-full flex-col rounded-xl border border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600">
      {isRenaming ? (
        <div className="flex flex-1 p-4">
          <RenameBoardForm
            initialName={board.name}
            onRename={onRename}
            onClose={closeRename}
          />
        </div>
      ) : (
        <>
          <Link
            href={`/boards/${board.id}`}
            className="flex flex-1 flex-col gap-1.5 rounded-t-xl p-5 pb-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          >
            <span className="font-medium break-words">{board.name}</span>
            <span className="text-sm text-zinc-500 dark:text-zinc-400">
              Editado {formatRelativeTime(board.updated_at)}
            </span>
          </Link>

          <div className="flex justify-end gap-1 px-3 pb-3">
            <button
              ref={renameButtonRef}
              type="button"
              onClick={openRename}
              aria-label={`Renomear o quadro ${board.name}`}
              title="Renomear"
              className={buttonStyles("icon")}
            >
              <Pencil aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Excluir o quadro ${board.name}`}
              title="Excluir"
              className={buttonStyles("icon")}
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </button>
          </div>
        </>
      )}
    </li>
  );
}
