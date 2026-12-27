// Copia as fontes do Excalidraw para `public/`, para o quadro não depender de
// CDN. Roda no `postinstall`; o destino fica fora do Git.
import { cpSync, existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "../..");
const source = resolve(
  projectRoot,
  "node_modules/@excalidraw/excalidraw/dist/prod/fonts",
);
const destination = resolve(projectRoot, "public/excalidraw/fonts");

if (!existsSync(source)) {
  console.warn("Fontes do Excalidraw não encontradas; nada foi copiado.");
  process.exit(0);
}

rmSync(destination, { recursive: true, force: true });
cpSync(source, destination, { recursive: true });
