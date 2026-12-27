import controller from "@/infra/controller";
import { ValidationError } from "@/infra/errors";
import validator from "@/infra/validator";
import boardAsset, { MAX_ASSET_BYTES } from "@/models/board-asset";

type Context = RouteContext<"/api/v1/boards/[id]/assets/[fileId]">;

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter<Context>({ GET: getHandler, PUT: putHandler });

async function getHandler(_request: Request, context: Context) {
  const { id, fileId } = await context.params;

  const { asset, content } = await boardAsset.findOneWithContent(id, fileId);

  return new Response(new Uint8Array(content), {
    headers: {
      "Content-Type": asset.mime_type,
      "Content-Length": String(asset.byte_size),
      // O id é o hash do conteúdo: o arquivo de um id nunca muda.
      "Cache-Control": "private, max-age=31536000, immutable",
      // Imagem enviada pelo usuário nunca é interpretada como página.
      "Content-Disposition": "attachment",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function putHandler(request: Request, context: Context) {
  const { id, fileId } = await context.params;

  // Recusa pelo tamanho declarado antes de ler o corpo inteiro.
  if (Number(request.headers.get("content-length")) > MAX_ASSET_BYTES) {
    throw new ValidationError({
      message: `A imagem excede o limite de ${validator.formatMegabytes(MAX_ASSET_BYTES)}.`,
      action: "Envie uma imagem menor.",
    });
  }

  const content = new Uint8Array(await request.arrayBuffer());
  const { asset, created } = await boardAsset.save(id, fileId, content);

  return Response.json(asset, { status: created ? 201 : 200 });
}
