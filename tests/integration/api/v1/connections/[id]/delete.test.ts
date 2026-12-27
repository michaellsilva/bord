import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("DELETE /api/v1/connections/[id]", () => {
  describe("Anonymous user", () => {
    describe("Disconnecting an account", () => {
      test("With an existing connection", async () => {
        const connection = await orchestrator.createConnection();

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections/${connection.id}`,
          { method: "DELETE" },
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual(connection);

        const stored = await orchestrator.query(
          "SELECT id FROM connections WHERE id = $1;",
          [connection.id],
        );
        expect(stored.rowCount).toBe(0);
      });

      test("With a connection that does not exist", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections/01976e1c-0000-7000-8000-000000000000`,
          { method: "DELETE" },
        );
        expect(response.status).toBe(404);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "NotFoundError",
          message: "A conexão informada não foi encontrada no sistema.",
          action: "Verifique se o id da conexão está correto.",
          status_code: 404,
        });
      });
    });
  });
});
