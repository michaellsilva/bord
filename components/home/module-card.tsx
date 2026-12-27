import Link from "next/link";
import type { ReactNode } from "react";
import UnderConstructionBadge from "@/components/panel/under-construction-badge";
import type { BordModule } from "@/modules/registry";

/** Cartão de um módulo no Início. `children` é o resumo com dados do módulo. */
export default function ModuleCard({
  bordModule,
  children,
}: {
  bordModule: BordModule;
  children?: ReactNode;
}) {
  return (
    <section className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 font-medium">
          <Link
            href={bordModule.href}
            className="flex items-center gap-2.5 rounded-md underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          >
            <bordModule.icon aria-hidden="true" className="size-5 shrink-0" />
            {bordModule.name}
          </Link>
        </h2>
        {bordModule.available ? null : <UnderConstructionBadge />}
      </div>

      <p className="text-sm text-pretty text-zinc-600 dark:text-zinc-400">
        {bordModule.description}
      </p>

      {children}
    </section>
  );
}
