import { useEffect, useState } from "react";

export type AutosaveState = "saved" | "pending" | "saving" | "error";

type Save<Value> = (value: Value) => Promise<unknown>;

const DEBOUNCE_MS = 1_000;

/**
 * Fila de salvamento: grava o valor mais recente pouco depois da última
 * alteração. Enquanto um salvamento está em andamento, as alterações novas
 * esperam e saem em seguida; em caso de erro, o valor continua pendente.
 */
class Autosaver<Value> {
  private save: Save<Value> = async () => {};
  private pending: { value: Value } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isSaving = false;

  constructor(private readonly onStateChange: (state: AutosaveState) => void) {}

  /** Troca a função de salvar sem perder o que está na fila. */
  setSave(save: Save<Value>) {
    this.save = save;
  }

  queue = (value: Value) => {
    this.pending = { value };
    if (!this.isSaving) this.onStateChange("pending");
    this.schedule();
  };

  flush = async () => {
    clearTimeout(this.timer);
    if (this.isSaving || !this.pending) return;

    const { value } = this.pending;
    this.pending = null;
    this.isSaving = true;
    this.onStateChange("saving");

    try {
      await this.save(value);
    } catch {
      // Mantém o valor para a próxima tentativa, a menos que já exista um
      // mais novo na fila.
      this.pending ??= { value };
      this.isSaving = false;
      this.onStateChange("error");
      return;
    }

    this.isSaving = false;
    if (this.pending) {
      this.onStateChange("pending");
      this.schedule();
    } else {
      this.onStateChange("saved");
    }
  };

  /** Ao sair da tela, grava o que estiver pendente sem esperar o intervalo. */
  dispose() {
    clearTimeout(this.timer);
    if (!this.pending) return;

    const { value } = this.pending;
    this.pending = null;
    void this.save(value).catch(() => {});
  }

  private schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), DEBOUNCE_MS);
  }
}

export function useAutosave<Value>(save: Save<Value>) {
  const [state, setState] = useState<AutosaveState>("saved");
  const [autosaver] = useState(() => new Autosaver<Value>(setState));

  useEffect(() => {
    autosaver.setSave(save);
  }, [autosaver, save]);

  useEffect(() => () => autosaver.dispose(), [autosaver]);

  // Ao fechar ou recarregar a aba com algo por salvar, o navegador confirma.
  useEffect(() => {
    if (state === "saved") return;

    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [state]);

  return { state, queue: autosaver.queue, retry: autosaver.flush };
}
