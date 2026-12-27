"use client";

import dynamic from "next/dynamic";

// O Excalidraw é pesado e depende de `window`: entra só nesta tela, no cliente.
const BoardCanvas = dynamic(() => import("./board-canvas"), {
  ssr: false,
  loading: () => (
    <p
      role="status"
      className="flex h-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400"
    >
      Carregando quadro…
    </p>
  ),
});

export default function BoardCanvasLoader() {
  return <BoardCanvas />;
}
