import type { Metadata } from "next";
import Link from "next/link";
import StatusPanel from "./status-panel";

export const metadata: Metadata = {
  title: "Status",
  description: "Situação atual dos serviços do bord.",
};

export default function StatusPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-3">
        <Link
          href="/"
          translate="no"
          className="self-start rounded-md font-mono text-sm text-zinc-500 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:text-zinc-400"
        >
          <span aria-hidden="true">← </span>bord
        </Link>
        <h1 className="text-4xl font-semibold tracking-tight">Status</h1>
        <p className="text-pretty text-zinc-600 dark:text-zinc-400">
          Situação atual dos serviços, atualizada automaticamente.
        </p>
      </header>

      <StatusPanel />
    </main>
  );
}
