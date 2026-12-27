"use client";

import { useEffect, useId, useState } from "react";

const DEBOUNCE_MS = 300;

export const FIELD_STYLES =
  "rounded-md border border-zinc-300 bg-background px-2.5 py-1.5 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current md:text-sm dark:border-zinc-700";

/**
 * Campo de busca que avisa o que foi digitado com um pequeno atraso. Se a
 * busca mudar por fora (botão voltar, um link), o texto acompanha.
 */
export default function SearchField({
  value,
  onSearch,
  label,
}: {
  /** A busca que está valendo (em geral, a da URL). */
  value: string;
  onSearch: (text: string) => void;
  /** Rótulo para leitores de tela; também vira o texto de exemplo. */
  label: string;
}) {
  const inputId = useId();
  const [text, setText] = useState(value);
  // `value` chega depois do pedido (a URL é atualizada em uma transição). O
  // texto só é substituído quando `value` muda para algo que este campo não
  // pediu: aí a mudança veio de fora.
  const [previousValue, setPreviousValue] = useState(value);
  const [requestedValue, setRequestedValue] = useState(value);

  if (value !== previousValue) {
    setPreviousValue(value);
    if (value !== requestedValue) {
      setRequestedValue(value);
      setText(value);
    }
  }

  useEffect(() => {
    const search = text.trim();
    if (search === value) return;

    const timer = setTimeout(() => {
      setRequestedValue(search);
      onSearch(search);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <div className="flex min-w-0 flex-1 basis-56 items-center">
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        id={inputId}
        name="q"
        type="search"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={`${label}…`}
        className={`w-full min-w-0 ${FIELD_STYLES}`}
      />
    </div>
  );
}
