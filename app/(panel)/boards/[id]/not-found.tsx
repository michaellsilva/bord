import Link from "next/link";
import PageContainer from "@/components/panel/page-container";

export default function BoardNotFound() {
  return (
    <PageContainer>
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          Quadro não encontrado
        </h1>
        <p className="text-pretty text-zinc-600 dark:text-zinc-400">
          Este quadro não existe ou foi excluído.
        </p>
        <Link
          href="/boards"
          className="self-start rounded-md text-sm font-medium underline decoration-zinc-400 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          Ver todos os quadros
        </Link>
      </div>
    </PageContainer>
  );
}
