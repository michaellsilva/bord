import { getModule, type BordModule } from "@/modules/registry";
import PageContainer from "./page-container";
import UnderConstructionBadge from "./under-construction-badge";

/** Página de um módulo que ainda não foi implementado. */
export default function ModulePlaceholder({
  moduleId,
}: {
  moduleId: BordModule["id"];
}) {
  const bordModule = getModule(moduleId);

  return (
    <PageContainer>
      <div className="flex max-w-2xl flex-col gap-8">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <bordModule.icon aria-hidden="true" className="size-7 shrink-0" />
            <h1 className="text-3xl font-semibold tracking-tight">
              {bordModule.name}
            </h1>
            <UnderConstructionBadge />
          </div>
          <p className="text-pretty text-zinc-600 dark:text-zinc-400">
            {bordModule.description}
          </p>
        </header>

        <section
          aria-labelledby="planned-heading"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800"
        >
          <h2
            id="planned-heading"
            className="border-b border-zinc-200 px-5 py-3 text-sm font-medium dark:border-zinc-800"
          >
            O que vem por aí
          </h2>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {bordModule.planned.map((item) => (
              <li key={item} className="px-5 py-3 text-sm">
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PageContainer>
  );
}
