import controller from "@/infra/controller";
import gmailThread from "@/models/gmail-thread";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ POST: postHandler });

async function postHandler() {
  const results = await gmailThread.syncAll();

  // 201 quando alguma conta foi sincronizada; 200 quando não havia o que fazer.
  return Response.json({ results }, { status: results.length > 0 ? 201 : 200 });
}
