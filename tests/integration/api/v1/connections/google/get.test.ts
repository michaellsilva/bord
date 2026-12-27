import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

describe("GET /api/v1/connections/google", () => {
  describe("Anonymous user", () => {
    describe("Reading the Google setup", () => {
      test("With the client credentials configured", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections/google`,
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          configured: true,
          redirect_uri: `${orchestrator.webServerUrl}/api/v1/connections/google/callback`,
        });
      });
    });
  });
});
