"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type BoardCanvasComponent from "./board-canvas";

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

export default function BoardCanvasLoader(
  props: ComponentProps<typeof BoardCanvasComponent>,
) {
  return <BoardCanvas {...props} />;
}
