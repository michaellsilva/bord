import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("POST /api/v1/boards", () => {
  describe("Anonymous user", () => {
    describe("Creating a board", () => {
      test("With a name", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "  Planejamento da semana  " }),
          },
        );
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          id: responseBody.id,
          name: "Planejamento da semana",
          document: { elements: [], appState: {} },
          created_at: responseBody.created_at,
          updated_at: responseBody.updated_at,
        });
        expect(responseBody.id).toMatch(UUID_V7);
        expect(Date.parse(responseBody.created_at)).not.toBeNaN();
        expect(responseBody.updated_at).toEqual(responseBody.created_at);
      });

      test("Without a request body", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
          { method: "POST" },
        );
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.name).toEqual("Quadro sem título");
      });
    });

    describe("Sending invalid data", () => {
      test("With an empty name", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "   " }),
          },
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O nome do quadro não pode ficar vazio.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With a name longer than 120 characters", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "a".repeat(121) }),
          },
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O nome do quadro pode ter no máximo 120 caracteres.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With a body that is not valid JSON", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{ name: ",
          },
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O corpo da requisição precisa ser um JSON válido.",
          action: "Corrija o JSON enviado e tente novamente.",
          status_code: 400,
        });
      });
    });
  });
});
