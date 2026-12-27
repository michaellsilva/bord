"use client";

import { Excalidraw, getSceneVersion } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  AppState,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";
import { useRef, useState } from "react";
import type { BoardDocument } from "@/models/board";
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

// O bord salva sozinho no banco: abrir e salvar arquivo ficam de fora do menu.
const UI_OPTIONS = {
  canvasActions: { loadScene: false, saveToActiveFile: false },
} as const;

type BoardCanvasProps = {
  initialDocument: BoardDocument;
  /** Chamado só quando o desenho muda de fato, não a cada movimento do mouse. */
  onDocumentChange: (document: BoardDocument) => void;
};

/**
 * O quadro em si. Só pode ser renderizado no navegador: use sempre o
 * `BoardCanvasLoader`, que faz o import dinâmico sem SSR.
 */
export default function BoardCanvas({
  initialDocument,
  onDocumentChange,
}: BoardCanvasProps) {
  const theme = usePreferredTheme();
  const [initialData] = useState<ExcalidrawInitialDataState>(() => ({
    elements:
      initialDocument.elements as unknown as ExcalidrawInitialDataState["elements"],
    appState: initialDocument.appState as Partial<AppState>,
    scrollToContent: false,
  }));
  const lastSceneVersion = useRef<number | null>(null);

  function handleChange(
    elements: readonly OrderedExcalidrawElement[],
    appState: AppState,
  ) {
    const sceneVersion = getSceneVersion(elements);

    if (lastSceneVersion.current === null) {
      // Primeira chamada: é a cena recém-carregada, não uma edição. Se ela
      // vier vazia com um documento salvo não vazio, o Excalidraw ainda não
      // terminou de carregar; ignorar evita gravar um quadro em branco por cima.
      const isStillLoading =
        elements.length === 0 && initialDocument.elements.length > 0;
      if (!isStillLoading) lastSceneVersion.current = sceneVersion;
      return;
    }

    if (sceneVersion === lastSceneVersion.current) return;
    lastSceneVersion.current = sceneVersion;

    onDocumentChange({
      elements: elements.filter(
        (element) => !element.isDeleted,
      ) as unknown as BoardDocument["elements"],
      appState: {
        viewBackgroundColor: appState.viewBackgroundColor,
        scrollX: appState.scrollX,
        scrollY: appState.scrollY,
        zoom: appState.zoom,
      },
    });
  }

  return (
    <Excalidraw
      langCode="pt-BR"
      theme={theme}
      initialData={initialData}
      onChange={handleChange}
      UIOptions={UI_OPTIONS}
    />
  );
}
