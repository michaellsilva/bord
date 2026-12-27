"use client";

import type { MouseEvent, ReactNode } from "react";

const numberFormat = new Intl.NumberFormat("pt-BR");

/**
 * Link que troca um filtro sem navegar: atualiza a URL pela History API, que o
 * Next integra ao `useSearchParams`. Abrir em outra aba continua funcionando.
 */
export default function FilterLink({
  href,
  isCurrent,
  variant = "tab",
  children,
}: {
  href: string;
  isCurrent: boolean;
  variant?: "tab" | "segment";
  children: ReactNode;
}) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return;
    }
    event.preventDefault();
    window.history.pushState(null, "", href);
  }

  const styles =
    variant === "tab"
      ? `border-b-2 px-3 py-2 ${isCurrent ? "border-foreground font-medium" : "border-transparent text-zinc-600 hover:text-foreground dark:text-zinc-400"}`
      : `rounded-md px-3 py-1 ${isCurrent ? "bg-background font-medium shadow-sm" : "text-zinc-600 hover:text-foreground dark:text-zinc-400"}`;

  return (
    <a
      href={href}
      onClick={handleClick}
      aria-current={isCurrent ? "true" : undefined}
      className={`inline-flex min-w-0 items-center gap-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${styles}`}
    >
      {children}
    </a>
  );
}

/** Contador ao lado do rótulo de um filtro. */
export function FilterCount({ value }: { value: number }) {
  return (
    <span className="rounded-full bg-zinc-500/15 px-1.5 text-xs tabular-nums">
      {numberFormat.format(value)}
    </span>
  );
}
