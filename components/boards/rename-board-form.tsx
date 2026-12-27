"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { ApiError } from "@/lib/api-client";

type RenameBoardFormProps = {
  initialName: string;
  /** Grava o nome novo; se lançar um erro, o formulário continua aberto. */
  onRename: (name: string) => Promise<void>;
  onClose: () => void;
};

export default function RenameBoardForm({
  initialName,
  onRename,
  onClose,
}: RenameBoardFormProps) {
  const [name, setName] = useState(initialName);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const trimmedName = name.trim();
    if (trimmedName === initialName) {
      onClose();
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await onRename(trimmedName);
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiError
          ? caughtError.message
          : "Não foi possível renomear o quadro.",
      );
      setIsSaving(false);
      inputRef.current?.focus();
      return;
    }

    onClose();
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className="flex min-w-0 flex-1 flex-col gap-2"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          Nome do quadro
        </label>
        <input
          ref={inputRef}
          id={inputId}
          name="name"
          type="text"
          autoComplete="off"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-background px-2.5 py-1.5 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current md:text-sm dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={isSaving}
          className={buttonStyles("secondary")}
        >
          {isSaving ? "Salvando…" : "Salvar"}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className={buttonStyles("ghost")}
        >
          Cancelar
        </button>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-sm text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
