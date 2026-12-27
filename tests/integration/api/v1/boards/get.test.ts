import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/boards", () => {
  describe("Anonymous user", () => {
    describe("Listing boards", () => {
      test("With no boards yet", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual([]);
      });

      test("With boards, the most recently updated comes first", async () => {
        const older = await orchestrator.createBoard({ name: "Mais antigo" });
        const newer = await orchestrator.createBoard({ name: "Mais novo" });

        // Editar o mais antigo o leva para o topo da lista.
        await fetch(`${orchestrator.webServerUrl}/api/v1/boards/${older.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Mais antigo, editado" }),
        });

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual([
          {
            id: older.id,
            name: "Mais antigo, editado",
            created_at: older.created_at,
            updated_at: responseBody[0].updated_at,
          },
          {
            id: newer.id,
            name: "Mais novo",
            created_at: newer.created_at,
            updated_at: newer.updated_at,
          },
        ]);
        expect(Date.parse(responseBody[0].updated_at)).toBeGreaterThan(
          Date.parse(older.updated_at),
        );
      });
    });
  });
});
