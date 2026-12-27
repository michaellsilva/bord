import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import BoardEditor from "@/components/boards/board-editor";
import { NotFoundError } from "@/infra/errors";
import board from "@/models/board";

export const metadata: Metadata = { title: "Quadro" };

export default function BoardPage({ params }: PageProps<"/boards/[id]">) {
  return (
    <Suspense
      fallback={
        <p
          role="status"
          className="flex h-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400"
        >
          Carregando quadro…
        </p>
      }
    >
      <LoadedBoard params={params} />
    </Suspense>
  );
}

async function LoadedBoard({
  params,
}: Pick<PageProps<"/boards/[id]">, "params">) {
  const { id } = await params;

  const foundBoard = await board.findOneById(id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });

  return <BoardEditor board={foundBoard} />;
}
