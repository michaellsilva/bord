import Link from "next/link";
import UnderConstructionBadge from "@/components/panel/under-construction-badge";
import PageContainer from "@/components/panel/page-container";
import { MODULES } from "@/modules/registry";

export default function HomePage() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">Início</h1>
          <p className="text-pretty text-zinc-600 dark:text-zinc-400">
            Tudo o que você acompanha, em um só lugar.
          </p>
        </header>

        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {MODULES.map((bordModule) => (
            <li key={bordModule.id}>
              <Link
                href={bordModule.href}
                className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 p-5 hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:border-zinc-800 dark:hover:border-zinc-600"
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2.5 font-medium">
                    <bordModule.icon
                      aria-hidden="true"
                      className="size-5 shrink-0"
                    />
                    {bordModule.name}
                  </span>
                  {bordModule.available ? null : <UnderConstructionBadge />}
                </span>
                <span className="text-sm text-pretty text-zinc-600 dark:text-zinc-400">
                  {bordModule.description}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </PageContainer>
  );
}
