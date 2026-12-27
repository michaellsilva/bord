import controller from "@/infra/controller";
import { getRequestOrigin } from "@/infra/request-origin";
import googleAccount from "@/models/google-account";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler(request: Request) {
  const setup = googleAccount.getSetup(getRequestOrigin(request));

  return Response.json(setup, { headers: { "Cache-Control": "no-store" } });
}
