import * as z from "zod";
import controller from "@/infra/controller";
import validator from "@/infra/validator";
import githubAccount from "@/models/github-account";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ POST: postHandler });

async function postHandler(request: Request) {
  const input = await validator.parseJsonBody(request, z.unknown());

  const { connection, created } = await githubAccount.connect(input);

  return Response.json(connection, { status: created ? 201 : 200 });
}
