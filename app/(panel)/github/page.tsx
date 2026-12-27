import type { Metadata } from "next";
import { Suspense } from "react";
import GitHubIssues from "@/components/github/github-issues";
import PageContainer from "@/components/panel/page-container";

export const metadata: Metadata = { title: "GitHub" };

export default function GitHubPage() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 translate="no" className="text-3xl font-semibold tracking-tight">
            GitHub
          </h1>
          <p className="text-pretty text-zinc-600 dark:text-zinc-400">
            Issues e pull requests abertos que envolvem você.
          </p>
        </header>

        {/* Os filtros vêm da URL, que só existe no navegador. */}
        <Suspense
          fallback={
            <p
              role="status"
              className="text-sm text-zinc-500 dark:text-zinc-400"
            >
              Carregando issues…
            </p>
          }
        >
          <GitHubIssues />
        </Suspense>
      </div>
    </PageContainer>
  );
}
