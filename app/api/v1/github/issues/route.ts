import type { NextRequest } from "next/server";
import controller from "@/infra/controller";
import githubIssue from "@/models/github-issue";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

async function getHandler(request: NextRequest) {
  const filters = Object.fromEntries(request.nextUrl.searchParams);

  const issues = await githubIssue.findAll(filters);

  return Response.json(issues);
}
