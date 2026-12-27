import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24">
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <p className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-700 dark:text-amber-400">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-amber-500 motion-safe:animate-pulse"
          />
          Em construção
        </p>

        <h1
          translate="no"
          className="text-6xl font-semibold tracking-tight sm:text-7xl"
        >
          bord
        </h1>

        <p className="text-lg text-pretty text-zinc-600 dark:text-zinc-400">
          Um painel pessoal modular para organizar a vida em um só lugar. A base
          ainda está sendo montada.
        </p>

        <Link
          href="/status"
          className="rounded-md px-3 py-2 text-sm font-medium underline decoration-zinc-400 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          Ver status do sistema
        </Link>
      </div>
    </main>
  );
}
