import { connection } from "next/server";
import controller from "@/infra/controller";
import connectionModel from "@/models/connection";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler() {
  await connection();

  const connections = await connectionModel.findAll();

  return Response.json(connections);
}
