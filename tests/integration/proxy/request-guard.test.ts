import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";
import { WEB_SERVER_HOST, WEB_SERVER_PORT } from "@/tests/environment";

const OWN_HOST = `${WEB_SERVER_HOST}:${WEB_SERVER_PORT}`;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("Request guard", () => {
  describe("Website pointing its own domain at this machine", () => {
    describe("Reading the panel", () => {
      test("With an unknown Host header", async () => {
        const response = await orchestrator.rawRequest({
          method: "GET",
          path: "/api/v1/boards",
          headers: { Host: "site-malicioso.example:3100" },
        });
        expect(response.status).toBe(403);

        expect(JSON.parse(response.body)).toEqual({
          name: "ForbiddenError",
          message: "Este endereço não tem permissão para acessar o bord.",
          action:
            "Acesse por http://localhost ou inclua o endereço em BORD_ALLOWED_HOSTS.",
          status_code: 403,
        });
      });

      test("With an unknown Host header, on a page", async () => {
        const response = await orchestrator.rawRequest({
          method: "GET",
          path: "/boards",
          headers: { Host: "site-malicioso.example" },
        });
        expect(response.status).toBe(403);
      });
    });
  });

  describe("Another website open in the same browser", () => {
    describe("Changing data in the panel", () => {
      test("With a cross-site Origin header", async () => {
        const response = await orchestrator.rawRequest({
          method: "POST",
          path: "/api/v1/boards",
          headers: {
            Host: OWN_HOST,
            Origin: "https://site-malicioso.example",
            "Content-Type": "text/plain",
          },
          body: "{}",
        });
        expect(response.status).toBe(403);

        expect(JSON.parse(response.body)).toEqual({
          name: "ForbiddenError",
          message: "Esta requisição não partiu do bord.",
          action: "Faça a ação pela própria interface do bord.",
          status_code: 403,
        });

        const boards = await orchestrator.query("SELECT id FROM boards;");
        expect(boards.rowCount).toBe(0);
      });

      test("With an opaque Origin header", async () => {
        const response = await orchestrator.rawRequest({
          method: "DELETE",
          path: "/api/v1/boards/01976e1c-0000-7000-8000-000000000000",
          headers: { Host: OWN_HOST, Origin: "null" },
        });
        expect(response.status).toBe(403);
      });

      test("Without Origin, flagged as cross-site by the browser", async () => {
        const response = await orchestrator.rawRequest({
          method: "POST",
          path: "/api/v1/boards",
          headers: { Host: OWN_HOST, "Sec-Fetch-Site": "cross-site" },
        });
        expect(response.status).toBe(403);
      });
    });
  });

  describe("The bord interface", () => {
    describe("Changing data in the panel", () => {
      test("With the same Origin as the Host", async () => {
        const response = await orchestrator.rawRequest({
          method: "POST",
          path: "/api/v1/boards",
          headers: {
            Host: OWN_HOST,
            Origin: `http://${OWN_HOST}`,
            "Sec-Fetch-Site": "same-origin",
            "Content-Type": "application/json",
          },
          body: "{}",
        });
        expect(response.status).toBe(201);
      });

      test("Through localhost instead of the IP address", async () => {
        const response = await orchestrator.rawRequest({
          method: "POST",
          path: "/api/v1/boards",
          headers: {
            Host: `localhost:${WEB_SERVER_PORT}`,
            Origin: `http://localhost:${WEB_SERVER_PORT}`,
            "Content-Type": "application/json",
          },
          body: "{}",
        });
        expect(response.status).toBe(201);
      });
    });
  });
});
