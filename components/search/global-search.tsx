"use client";

import {
  CircleDot,
  ExternalLink,
  GitPullRequest,
  Mail,
  Search,
  Shapes,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import useSWR from "swr";
import { ApiError, fetchJson } from "@/lib/api-client";
import { SEARCH_ENDPOINT } from "@/lib/endpoints";
import { formatRelativeTime } from "@/lib/format";
import type { SearchResults } from "@/models/search";

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 200;

type SearchOption = {
  id: string;
  href: string;
  /** Abre fora do bord (GitHub, Gmail), em outra aba. */
  external: boolean;
  icon: LucideIcon;
  title: string;
  detail: string;
};

type SearchGroup = { label: string; options: SearchOption[] };

function toGroups(results: SearchResults): SearchGroup[] {
  return [
    {
      label: "Quadros",
      options: results.boards.map((board) => ({
        id: `board-${board.id}`,
        href: `/boards/${board.id}`,
        external: false,
        icon: Shapes,
        title: board.name,
        detail: `editado ${formatRelativeTime(board.updated_at)}`,
      })),
    },
    {
      label: "Issues e pull requests",
      options: results.issues.map((issue) => ({
        id: `issue-${issue.id}`,
        href: issue.html_url,
        external: true,
        icon: issue.kind === "pull_request" ? GitPullRequest : CircleDot,
        title: issue.title,
        detail: `${issue.repository}#${issue.number}`,
      })),
    },
    {
      label: "E-mails",
      options: results.threads.map((thread) => ({
        id: `thread-${thread.id}`,
        href: thread.url,
        external: true,
        icon: Mail,
        title: thread.subject,
        detail: [
          thread.sender_name ?? thread.sender_email,
          thread.account_name,
          thread.is_unread ? "não lida" : null,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    },
  ].filter(({ options }) => options.length > 0);
}

/**
 * Busca em quadros, issues e e-mails de qualquer página do painel. Abre pelo
 * botão da navegação ou por Ctrl+K (⌘K no Mac); as setas escolhem o resultado
 * e Enter abre.
 */
export default function GlobalSearch() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const baseId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }
      // Dentro do quadro, Ctrl+K é do Excalidraw (link no elemento).
      if (
        event.target instanceof Element &&
        event.target.closest(".excalidraw")
      ) {
        return;
      }

      event.preventDefault();
      setIsOpen((open) => !open);
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  // `showModal` cuida do foco preso, do Esc e de devolver o foco ao fechar.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  // A busca acompanha o que foi digitado, com um pequeno atraso.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const typed = text.trim();
  const canSearch =
    isOpen &&
    query.length >= MIN_QUERY_LENGTH &&
    typed.length >= MIN_QUERY_LENGTH;
  const { data, error } = useSWR<SearchResults, ApiError>(
    canSearch ? `${SEARCH_ENDPOINT}?q=${encodeURIComponent(query)}` : null,
    fetchJson,
    { keepPreviousData: true },
  );

  // Enquanto a resposta nova não chega, o resultado anterior continua na tela
  // se o texto for uma continuação dele (evita a lista piscar a cada letra),
  // mas só o resultado do texto atual pode ser escolhido.
  const results =
    canSearch &&
    data &&
    (typed.startsWith(data.query) || data.query.startsWith(typed))
      ? data
      : undefined;
  const isCurrent = results?.query === typed;
  const groups = results ? toGroups(results) : [];
  const options = groups.flatMap((group) => group.options);
  const activeOption = isCurrent
    ? (options.find(({ id }) => id === activeId) ?? options.at(0) ?? null)
    : null;
  const listboxId = `${baseId}-results`;
  const optionDomId = (option: SearchOption) => `${baseId}-${option.id}`;

  /** Roda quando o diálogo fecha, por qualquer caminho (Esc, clique, atalho). */
  function handleClose() {
    setIsOpen(false);
    setText("");
    setQuery("");
    setActiveId(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (options.length === 0) return;

      const current = activeOption ? options.indexOf(activeOption) : -1;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = options[(current + step + options.length) % options.length];

      setActiveId(next.id);
      document
        .getElementById(optionDomId(next))
        ?.scrollIntoView({ block: "nearest" });
    }

    if (event.key === "Enter" && activeOption) {
      event.preventDefault();
      // O clique no link faz a navegação (ou abre a outra aba) e fecha a busca.
      document.getElementById(optionDomId(activeOption))?.click();
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-keyshortcuts="Control+K"
        aria-haspopup="dialog"
        className="flex shrink-0 items-center gap-2.5 rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-200/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
      >
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="sr-only md:not-sr-only">Buscar</span>
        <kbd
          aria-hidden="true"
          className="ml-auto hidden rounded border border-zinc-300 px-1.5 font-sans text-xs md:inline dark:border-zinc-700"
        >
          Ctrl K
        </kbd>
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Buscar no bord"
        onClose={handleClose}
        onClick={(event) => {
          // Clique fora da caixa, no fundo escurecido.
          if (event.target === dialogRef.current) setIsOpen(false);
        }}
        className="mx-auto mt-[12vh] mb-auto w-[min(36rem,calc(100vw-2rem))] overscroll-contain rounded-xl border border-zinc-200 bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40 dark:border-zinc-800"
      >
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 dark:border-zinc-800">
          <Search
            aria-hidden="true"
            className="size-4 shrink-0 text-zinc-500 dark:text-zinc-400"
          />
          <input
            type="search"
            name="q"
            role="combobox"
            aria-label="Buscar em quadros, issues e e-mails"
            aria-expanded={isCurrent && options.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              activeOption ? optionDomId(activeOption) : undefined
            }
            autoComplete="off"
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar em quadros, issues e e-mails…"
            className="min-w-0 flex-1 bg-transparent py-3.5 text-base outline-none placeholder:text-zinc-500 md:text-sm"
          />
        </div>

        <div
          id={listboxId}
          role="listbox"
          aria-label="Resultados"
          aria-busy={!isCurrent}
          className={`relative max-h-[min(24rem,55vh)] overflow-y-auto overscroll-contain p-2 empty:hidden ${isCurrent ? "" : "opacity-60"}`}
        >
          {groups.map((group, groupIndex) => (
            <div
              key={group.label}
              role="group"
              aria-labelledby={`${baseId}-group-${groupIndex}`}
            >
              <p
                id={`${baseId}-group-${groupIndex}`}
                className="px-3 pt-2 pb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                {group.label}
              </p>
              {group.options.map((option) => (
                <ResultOption
                  key={option.id}
                  option={option}
                  domId={optionDomId(option)}
                  isActive={option === activeOption}
                  onPoint={() => setActiveId(option.id)}
                  onOpen={() => setIsOpen(false)}
                />
              ))}
            </div>
          ))}
        </div>

        <p
          role="status"
          className="px-5 py-4 text-sm text-pretty text-zinc-600 empty:hidden dark:text-zinc-400"
        >
          {typed.length < MIN_QUERY_LENGTH ? (
            "Digite pelo menos 2 letras. A busca olha o nome dos quadros, o título e o repositório das issues, e o assunto e o remetente dos e-mails."
          ) : error && !isCurrent ? (
            `${error.message} ${error.action}`
          ) : !isCurrent && options.length === 0 ? (
            "Buscando…"
          ) : results && options.length === 0 ? (
            <>Nada encontrado para “{results.query}”.</>
          ) : null}
        </p>

        <p
          aria-hidden="true"
          className="border-t border-zinc-200 px-5 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
        >
          ↑ ↓ para escolher · Enter para abrir · Esc para fechar
        </p>
      </dialog>
    </>
  );
}

function ResultOption({
  option,
  domId,
  isActive,
  onPoint,
  onOpen,
}: {
  option: SearchOption;
  domId: string;
  isActive: boolean;
  /** O ponteiro passou por cima: o destaque acompanha. */
  onPoint: () => void;
  onOpen: () => void;
}) {
  const className = `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${isActive ? "bg-zinc-200/80 dark:bg-zinc-800" : ""}`;
  const content = (
    <>
      <option.icon
        aria-hidden="true"
        className="size-4 shrink-0 text-zinc-500 dark:text-zinc-400"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{option.title}</span>
        <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">
          {option.detail}
        </span>
      </span>
      {option.external ? (
        <>
          <ExternalLink
            aria-hidden="true"
            className="size-3.5 shrink-0 text-zinc-400"
          />
          <span className="sr-only">(abre em outra aba)</span>
        </>
      ) : null}
    </>
  );

  // O foco fica no campo de busca; a opção ativa é anunciada por
  // `aria-activedescendant`, por isso os links saem da ordem do Tab.
  const shared = {
    id: domId,
    role: "option",
    "aria-selected": isActive,
    tabIndex: -1,
    onMouseMove: onPoint,
    onClick: onOpen,
    className,
  } as const;

  return option.external ? (
    <a href={option.href} target="_blank" rel="noreferrer" {...shared}>
      {content}
    </a>
  ) : (
    <Link href={option.href} {...shared}>
      {content}
    </Link>
  );
}
