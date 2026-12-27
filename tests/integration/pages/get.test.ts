import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

describe("GET panel pages", () => {
  describe("Anonymous user", () => {
    describe("Opening a page", () => {
      test.each([
        { path: "/", heading: "Início" },
        { path: "/boards", heading: "Quadros" },
        { path: "/github", heading: "GitHub" },
        { path: "/gmail", heading: "Gmail" },
        { path: "/connections", heading: "Conexões" },
        { path: "/status", heading: "Status" },
      ])("$path renders the $heading heading", async ({ path, heading }) => {
        const response = await fetch(`${orchestrator.webServerUrl}${path}`);
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toContain("text/html");

        const html = await response.text();

        expect(html).toContain(`>${heading}</h1>`);
      });
    });

    describe("Opening a page that does not exist", () => {
      test("/nao-existe responds with 404", async () => {
        const response = await fetch(`${orchestrator.webServerUrl}/nao-existe`);
        expect(response.status).toBe(404);
      });
    });
  });
});
