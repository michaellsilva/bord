"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { buttonStyles } from "./button-styles";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  /** Rótulo do botão enquanto a ação está em andamento. */
  confirmingLabel: string;
  isConfirming: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Confirmação para ações que não podem ser desfeitas. */
export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  confirmingLabel,
  isConfirming,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // `showModal` cuida do foco preso, do Esc e de devolver o foco ao fechar.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isConfirming) onCancel();
      }}
      onClick={(event) => {
        // Clique fora da caixa, no fundo escurecido.
        if (event.target === dialogRef.current && !isConfirming) onCancel();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] overscroll-contain rounded-xl border border-zinc-200 bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40 dark:border-zinc-800"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <div
          id={descriptionId}
          className="text-sm text-pretty break-words text-zinc-600 dark:text-zinc-400"
        >
          {children}
        </div>

        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            disabled={isConfirming}
            className={buttonStyles("secondary")}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isConfirming}
            className={buttonStyles("danger")}
          >
            {isConfirming ? confirmingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
