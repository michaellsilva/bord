import type { Metadata } from "next";
import BoardList from "@/components/boards/board-list";
import PageContainer from "@/components/panel/page-container";

export const metadata: Metadata = { title: "Quadros" };

export default function BoardsPage() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">Quadros</h1>
          <p className="text-pretty text-zinc-600 dark:text-zinc-400">
            Quadros livres para desenhar e colar imagens.
          </p>
        </header>

        <BoardList />
      </div>
    </PageContainer>
  );
}
