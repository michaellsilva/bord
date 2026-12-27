import type { ReactNode } from "react";
import BoardsSummary from "@/components/boards/boards-summary";
import GitHubSummary from "@/components/github/github-summary";
import GmailSummary from "@/components/gmail/gmail-summary";
import ModuleCard from "@/components/home/module-card";
import PageContainer from "@/components/panel/page-container";
import { MODULES, type BordModule } from "@/modules/registry";

/** Resumo com dados de cada módulo que já funciona. */
const SUMMARIES: Partial<Record<BordModule["id"], ReactNode>> = {
  boards: <BoardsSummary />,
  github: <GitHubSummary />,
  gmail: <GmailSummary />,
};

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
              <ModuleCard bordModule={bordModule}>
                {SUMMARIES[bordModule.id]}
              </ModuleCard>
            </li>
          ))}
        </ul>
      </div>
    </PageContainer>
  );
}
