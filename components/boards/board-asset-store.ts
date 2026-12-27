import type { FileId } from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFileData,
  BinaryFiles,
  DataURL,
} from "@excalidraw/excalidraw/types";
import { fetchJson } from "@/lib/api-client";
import type { BoardDocument } from "@/models/board";

/**
 * Imagens de um quadro. O documento só guarda a referência (`fileId`); o
 * conteúdo vai para o servidor uma vez e volta quando o quadro é aberto.
 */
export class BoardAssetStore {
  private readonly storedFileIds = new Set<string>();

  constructor(private readonly boardId: string) {}

  /** Baixa as imagens usadas no documento, prontas para o Excalidraw. */
  async load(document: BoardDocument): Promise<BinaryFileData[]> {
    const files = await Promise.all(
      getImageFileIds(document).map((fileId) => this.download(fileId)),
    );

    return files.filter((file) => file !== null);
  }

  /** Envia as imagens do documento que o servidor ainda não tem. */
  async uploadMissing(
    document: BoardDocument,
    files: BinaryFiles,
  ): Promise<void> {
    const missingFileIds = getImageFileIds(document).filter(
      (fileId) => !this.storedFileIds.has(fileId) && files[fileId],
    );

    await Promise.all(
      missingFileIds.map(async (fileId) => {
        const content = await (await fetch(files[fileId].dataURL)).blob();

        await fetchJson(this.url(fileId), {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: content,
        });
        this.storedFileIds.add(fileId);
      }),
    );
  }

  private async download(fileId: string): Promise<BinaryFileData | null> {
    let response: Response;
    try {
      response = await fetch(this.url(fileId));
    } catch {
      return null;
    }
    // Imagem que não veio fica como espaço reservado no quadro.
    if (!response.ok) return null;

    const content = await response.blob();
    this.storedFileIds.add(fileId);

    return {
      id: fileId as FileId,
      dataURL: (await readAsDataUrl(content)) as DataURL,
      mimeType: content.type as BinaryFileData["mimeType"],
      created: Date.now(),
    };
  }

  private url(fileId: string): string {
    return `/api/v1/boards/${this.boardId}/assets/${fileId}`;
  }
}

function getImageFileIds(document: BoardDocument): string[] {
  const fileIds = document.elements
    .filter((element) => element.type === "image")
    .map((element) => element.fileId)
    .filter((fileId): fileId is string => typeof fileId === "string");

  return [...new Set(fileIds)];
}

function readAsDataUrl(content: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () =>
      reject(reader.error ?? new Error("Falha ao ler o arquivo."));
    reader.readAsDataURL(content);
  });
}
