import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const FILE_ID = "3f786850e387550fdab836ed7e6dc881de23001b";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("PUT /api/v1/boards/[id]/assets/[fileId]", () => {
  describe("Anonymous user", () => {
    describe("Uploading an image", () => {
      test("For the first time", async () => {
        const board = await orchestrator.createBoard();

        const response = await orchestrator.uploadBoardAsset(board.id, FILE_ID);
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          board_id: board.id,
          file_id: FILE_ID,
          mime_type: "image/png",
          byte_size: orchestrator.PNG_IMAGE.byteLength,
          created_at: responseBody.created_at,
        });
        expect(Date.parse(responseBody.created_at)).not.toBeNaN();
      });

      test("For the second time, with the same file", async () => {
        const board = await orchestrator.createBoard();
        const firstResponse = await orchestrator.uploadBoardAsset(
          board.id,
          FILE_ID,
        );
        const firstResponseBody = await firstResponse.json();

        const response = await orchestrator.uploadBoardAsset(board.id, FILE_ID);
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual(firstResponseBody);
      });

      test("With an SVG, the type comes from the content", async () => {
        const board = await orchestrator.createBoard();
        const svg = Buffer.from(
          '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        );

        const response = await orchestrator.uploadBoardAsset(
          board.id,
          "svg-file",
          svg,
        );
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.mime_type).toEqual("image/svg+xml");
      });
    });

    describe("Sending an invalid file", () => {
      test("With content that is not an image", async () => {
        const board = await orchestrator.createBoard();

        const response = await orchestrator.uploadBoardAsset(
          board.id,
          FILE_ID,
          Buffer.from("<html><script>alert(1)</script></html>"),
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O arquivo enviado não é uma imagem suportada.",
          action: "Envie uma imagem PNG, JPEG, GIF, WebP, AVIF ou SVG.",
          status_code: 400,
        });
      });

      test("With an empty body", async () => {
        const board = await orchestrator.createBoard();

        const response = await orchestrator.uploadBoardAsset(
          board.id,
          FILE_ID,
          new Uint8Array(),
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "A imagem enviada está vazia.",
          action: "Envie o conteúdo da imagem no corpo da requisição.",
          status_code: 400,
        });
      });

      test("With an image larger than 10 MB", async () => {
        const board = await orchestrator.createBoard();
        const oversized = new Uint8Array(10_000_001);
        oversized.set(orchestrator.PNG_IMAGE);

        const response = await orchestrator.uploadBoardAsset(
          board.id,
          FILE_ID,
          oversized,
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "A imagem excede o limite de 10 MB.",
          action: "Envie uma imagem menor.",
          status_code: 400,
        });
      });

      test("With a file id that is not valid", async () => {
        const board = await orchestrator.createBoard();

        const response = await orchestrator.uploadBoardAsset(
          board.id,
          "id.com.ponto",
        );
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O identificador da imagem é inválido.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });
    });

    describe("Uploading to a board that does not exist", () => {
      test("With a valid image", async () => {
        const response = await orchestrator.uploadBoardAsset(
          "01976e1c-0000-7000-8000-000000000000",
          FILE_ID,
        );
        expect(response.status).toBe(404);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "NotFoundError",
          message: "O quadro informado não foi encontrado no sistema.",
          action: "Verifique se o id do quadro está correto.",
          status_code: 404,
        });
      });
    });
  });
});
