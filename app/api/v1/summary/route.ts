import { connection } from "next/server";
import controller from "@/infra/controller";
import summary from "@/models/summary";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler() {
  await connection();

  const currentSummary = await summary.get();

  return Response.json(currentSummary);
}
