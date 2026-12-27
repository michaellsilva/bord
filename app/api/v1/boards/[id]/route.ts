import * as z from "zod";
import controller from "@/infra/controller";
import validator from "@/infra/validator";
import board, { MAX_DOCUMENT_BYTES } from "@/models/board";

type Context = RouteContext<"/api/v1/boards/[id]">;

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter<Context>({
    GET: getHandler,
    PATCH: patchHandler,
    DELETE: deleteHandler,
  });

async function getHandler(_request: Request, context: Context) {
  const { id } = await context.params;

  const foundBoard = await board.findOneById(id);

  return Response.json(foundBoard);
}

async function patchHandler(request: Request, context: Context) {
  const { id } = await context.params;
  const input = await validator.parseJsonBody(request, z.unknown(), {
    maxBytes: MAX_DOCUMENT_BYTES,
  });

  const updatedBoard = await board.update(id, input);

  return Response.json(updatedBoard);
}

async function deleteHandler(_request: Request, context: Context) {
  const { id } = await context.params;

  const removedBoard = await board.remove(id);

  return Response.json(removedBoard);
}
