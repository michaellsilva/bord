"use client";

import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { usePreferredTheme } from "./use-preferred-theme";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string;
  }
}

// As fontes do quadro são servidas pelo próprio bord (copiadas para `public/`
// no postinstall), em vez do CDN padrão do Excalidraw.
if (typeof window !== "undefined") {
  window.EXCALIDRAW_ASSET_PATH = "/excalidraw/";
}

/**
 * O quadro em si. Só pode ser renderizado no navegador: use sempre o
 * `BoardCanvasLoader`, que faz o import dinâmico sem SSR.
 */
export default function BoardCanvas() {
  const theme = usePreferredTheme();

  return <Excalidraw langCode="pt-BR" theme={theme} />;
}
