import { afterAll, beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

describe("GET /api/v1/status", () => {
  describe("Anonymous user", () => {
    describe("Retrieving current system status", () => {
      test("With all services available", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/status`,
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        const parsedUpdatedAt = new Date(responseBody.updated_at).toISOString();
        expect(responseBody.updated_at).toEqual(parsedUpdatedAt);

        const database = responseBody.dependencies.database;
        expect(database.version).toMatch(/^19\./);
        expect(database.max_connections).toEqual(100);
        expect(Number.isInteger(database.opened_connections)).toBe(true);
        expect(database.opened_connections).toBeGreaterThanOrEqual(1);
        expect(database.opened_connections).toBeLessThanOrEqual(
          database.max_connections,
        );
      });
    });
  });

  describe("Unavailable database", () => {
    beforeAll(async () => {
      await orchestrator.stopDatabase();
    });

    afterAll(async () => {
      await orchestrator.startDatabase();
    });

    describe("Retrieving current system status", () => {
      test("With the database stopped", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/status`,
        );
        expect(response.status).toBe(503);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ServiceError",
          message: "Erro na conexão com o Banco de Dados.",
          action: "Verifique se o serviço está disponível.",
          status_code: 503,
        });
      });
    });
  });
});
