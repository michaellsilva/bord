import type { NextRequest } from "next/server";
import controller from "@/infra/controller";
import search from "@/models/search";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler(request: NextRequest) {
  const input = Object.fromEntries(request.nextUrl.searchParams);

  const results = await search.findAll(input);

  return Response.json(results);
}
