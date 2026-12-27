import { connection } from "next/server";
import * as z from "zod";
import controller from "@/infra/controller";
import validator from "@/infra/validator";
import board from "@/models/board";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler, POST: postHandler });

async function getHandler() {
  await connection();

  const boards = await board.findAll();

  return Response.json(boards);
}

async function postHandler(request: Request) {
  const input = await validator.parseJsonBody(request, z.unknown());

  const createdBoard = await board.create(input);

  return Response.json(createdBoard, { status: 201 });
}
