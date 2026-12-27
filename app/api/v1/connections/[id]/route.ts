import controller from "@/infra/controller";
import connectionModel from "@/models/connection";

type Context = RouteContext<"/api/v1/connections/[id]">;

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter<Context>({ DELETE: deleteHandler });

async function deleteHandler(_request: Request, context: Context) {
  const { id } = await context.params;

  const removedConnection = await connectionModel.remove(id);

  return Response.json(removedConnection);
}
