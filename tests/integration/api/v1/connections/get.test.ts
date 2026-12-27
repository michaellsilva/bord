import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/connections", () => {
  describe("Anonymous user", () => {
    describe("Listing connections", () => {
      test("With no connections yet", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections`,
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual([]);
      });

      test("With a connection, the credentials are never returned", async () => {
        await orchestrator.createConnection({
          provider: "github",
          accountId: "583231",
          accountName: "octocat",
        });

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections`,
        );
        expect(response.status).toBe(200);

        const responseText = await response.text();
        const responseBody = JSON.parse(responseText);

        expect(responseBody).toEqual([
          {
            id: responseBody[0].id,
            provider: "github",
            account_id: "583231",
            account_name: "octocat",
            metadata: {},
            status: "active",
            status_message: null,
            last_synced_at: null,
            created_at: responseBody[0].created_at,
            updated_at: responseBody[0].updated_at,
          },
        ]);
        expect(responseText).not.toContain("credenciais-de-teste");
      });
    });
  });
});
