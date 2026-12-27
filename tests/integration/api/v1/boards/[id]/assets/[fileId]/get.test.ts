import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const FILE_ID = "3f786850e387550fdab836ed7e6dc881de23001b";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/boards/[id]/assets/[fileId]", () => {
  describe("Anonymous user", () => {
    describe("Downloading an image", () => {
      test("With an uploaded image, returns the same bytes", async () => {
        const board = await orchestrator.createBoard();
        await orchestrator.uploadBoardAsset(board.id, FILE_ID);

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${board.id}/assets/${FILE_ID}`,
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("image/png");
        expect(response.headers.get("x-content-type-options")).toBe("nosniff");
        expect(response.headers.get("content-disposition")).toBe("attachment");
        expect(response.headers.get("content-security-policy")).toBe(
          "default-src 'none'; sandbox",
        );

        const content = Buffer.from(await response.arrayBuffer());

        expect(content.equals(orchestrator.PNG_IMAGE)).toBe(true);
      });

      test("With an image that was never uploaded", async () => {
        const board = await orchestrator.createBoard();

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${board.id}/assets/${FILE_ID}`,
        );
        expect(response.status).toBe(404);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "NotFoundError",
          message: "A imagem informada não foi encontrada neste quadro.",
          action: "Verifique se o id do quadro e o da imagem estão corretos.",
          status_code: 404,
        });
      });

      test("With an image that belongs to another board", async () => {
        const owner = await orchestrator.createBoard();
        const other = await orchestrator.createBoard();
        await orchestrator.uploadBoardAsset(owner.id, FILE_ID);

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${other.id}/assets/${FILE_ID}`,
        );
        expect(response.status).toBe(404);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "NotFoundError",
          message: "A imagem informada não foi encontrada neste quadro.",
          action: "Verifique se o id do quadro e o da imagem estão corretos.",
          status_code: 404,
        });
      });

      test("After the board is deleted", async () => {
        const board = await orchestrator.createBoard();
        await orchestrator.uploadBoardAsset(board.id, FILE_ID);
        await fetch(`${orchestrator.webServerUrl}/api/v1/boards/${board.id}`, {
          method: "DELETE",
        });

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${board.id}/assets/${FILE_ID}`,
        );
        expect(response.status).toBe(404);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "NotFoundError",
          message: "A imagem informada não foi encontrada neste quadro.",
          action: "Verifique se o id do quadro e o da imagem estão corretos.",
          status_code: 404,
        });
      });
    });
  });
});
