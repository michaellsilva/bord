import type { Metadata } from "next";
import BoardCanvasLoader from "@/components/boards/board-canvas-loader";

export const metadata: Metadata = { title: "Quadros" };

export default function BoardsPage() {
  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <h1 className="text-lg font-semibold tracking-tight">Quadros</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Rascunho: este quadro ainda não é salvo.
        </p>
      </header>

      <div className="min-h-0 flex-1">
        <BoardCanvasLoader />
      </div>
    </div>
  );
}
