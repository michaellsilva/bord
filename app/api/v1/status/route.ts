import { connection } from "next/server";
import controller from "@/infra/controller";
import status from "@/models/status";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler() {
  // O status só faz sentido na hora da requisição: impede o prerender no build.
  await connection();

  const currentStatus = await status.get();

  return Response.json(currentStatus, {
    headers: { "Cache-Control": "no-store" },
  });
}
