import type { NextRequest } from "next/server";
import controller from "@/infra/controller";
import gmailThread from "@/models/gmail-thread";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler(request: NextRequest) {
  const filters = Object.fromEntries(request.nextUrl.searchParams);

  const threads = await gmailThread.findAll(filters);

  return Response.json(threads);
}
