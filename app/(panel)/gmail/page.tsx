import type { Metadata } from "next";
import { Suspense } from "react";
import GmailInbox from "@/components/gmail/gmail-inbox";
import PageContainer from "@/components/panel/page-container";

export const metadata: Metadata = { title: "Gmail" };

export default function GmailPage() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 translate="no" className="text-3xl font-semibold tracking-tight">
            Gmail
          </h1>
          <p className="text-pretty text-zinc-600 dark:text-zinc-400">
            Suas caixas de entrada reunidas, com as não lidas primeiro.
          </p>
        </header>

        {/* Os filtros vêm da URL, que só existe no navegador. */}
        <Suspense
          fallback={
            <p
              role="status"
              className="text-sm text-zinc-500 dark:text-zinc-400"
            >
              Carregando conversas…
            </p>
          }
        >
          <GmailInbox />
        </Suspense>
      </div>
    </PageContainer>
  );
}
