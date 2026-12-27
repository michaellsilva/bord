"use client";

import PageContainer from "@/components/panel/page-container";

export default function PanelError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PageContainer>
      <div role="alert" className="flex max-w-xl flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          Algo deu errado
        </h1>
        <p className="text-pretty text-zinc-600 dark:text-zinc-400">
          Não foi possível carregar esta página. Confira na página de status se
          o banco de dados está no ar e tente de novo.
        </p>
        <button
          type="button"
          onClick={reset}
          className="self-start rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-200/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:border-zinc-700 dark:hover:bg-zinc-800/60"
        >
          Tentar de novo
        </button>
      </div>
    </PageContainer>
  );
}
