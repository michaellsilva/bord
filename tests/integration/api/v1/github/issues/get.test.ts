import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const OCTOCAT = {
  id: 583231,
  login: "octocat",
  name: "The Octocat",
  html_url: "https://github.com/octocat",
};

function getIssues(query = "") {
  return fetch(`${orchestrator.webServerUrl}/api/v1/github/issues${query}`);
}

function titles(responseBody: { items: { title: string }[] }) {
  return responseBody.items.map(({ title }) => title);
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/github/issues", () => {
  describe("Anonymous user", () => {
    describe("Listing with nothing synced", () => {
      test("With no GitHub account connected", async () => {
        const response = await getIssues();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          items: [],
          repositories: [],
          counts: {
            issue: { assigned: 0, created: 0, mentioned: 0 },
            pull_request: { assigned: 0, created: 0, mentioned: 0 },
          },
          connections: [],
        });
      });
    });

    describe("Listing synced issues", () => {
      beforeAll(async () => {
        const login = orchestrator.buildGitHubIssue({
          id: 301,
          repository: "octo-org/painel",
          number: 1,
          title: "Corrigir o login",
          updatedAt: "2026-12-20T10:00:00Z",
        });
        const prices = orchestrator.buildGitHubIssue({
          id: 302,
          repository: "octocat/site",
          number: 2,
          title: "Página de preços 100% nova",
          updatedAt: "2026-12-21T10:00:00Z",
        });
        const docs = orchestrator.buildGitHubIssue({
          id: 303,
          repository: "octocat/site",
          number: 3,
          title: "Revisar a documentação",
          updatedAt: "2026-12-22T10:00:00Z",
        });
        const fix = orchestrator.buildGitHubIssue({
          id: 304,
          repository: "octo-org/painel",
          number: 4,
          title: "Corrige o login",
          pullRequest: true,
          updatedAt: "2026-12-23T10:00:00Z",
        });

        await orchestrator.setGitHubState({
          tokens: {
            ghp_octocat: {
              user: OCTOCAT,
              scopes: "repo",
              issues: {
                assigned: [login, prices, fix],
                created: [docs, fix],
                mentioned: [login],
              },
            },
          },
        });
        await orchestrator.connectGitHub("ghp_octocat");
        await fetch(`${orchestrator.webServerUrl}/api/v1/github/sync`, {
          method: "POST",
        });
      });

      test("Without filters, the most recently updated comes first", async () => {
        const response = await getIssues();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(titles(responseBody)).toEqual([
          "Corrige o login",
          "Revisar a documentação",
          "Página de preços 100% nova",
          "Corrigir o login",
        ]);
        expect(responseBody.repositories).toEqual([
          "octo-org/painel",
          "octocat/site",
        ]);
        expect(responseBody.counts).toEqual({
          issue: { assigned: 2, created: 1, mentioned: 1 },
          pull_request: { assigned: 1, created: 1, mentioned: 0 },
        });
        expect(responseBody.connections).toHaveLength(1);
        expect(responseBody.connections[0].account_name).toBe("octocat");
      });

      test("Filtering by relation and kind", async () => {
        const response = await getIssues("?relation=assigned&kind=issue");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(titles(responseBody)).toEqual([
          "Página de preços 100% nova",
          "Corrigir o login",
        ]);
        // Os totais não mudam com os filtros.
        expect(responseBody.counts.pull_request.assigned).toBe(1);
      });

      test("Filtering by repository", async () => {
        const response = await getIssues("?repository=octocat/site");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(titles(responseBody)).toEqual([
          "Revisar a documentação",
          "Página de preços 100% nova",
        ]);
      });

      test("Searching the title, ignoring case", async () => {
        const response = await getIssues("?q=LOGIN");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(titles(responseBody)).toEqual([
          "Corrige o login",
          "Corrigir o login",
        ]);
      });

      test("Searching for a percent sign matches it literally", async () => {
        const response = await getIssues(`?q=${encodeURIComponent("100%")}`);
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(titles(responseBody)).toEqual(["Página de preços 100% nova"]);

        const wildcardResponse = await getIssues(
          `?q=${encodeURIComponent("%")}`,
        );
        const wildcardBody = await wildcardResponse.json();

        expect(titles(wildcardBody)).toEqual(["Página de preços 100% nova"]);
      });

      test("Limiting the number of items", async () => {
        const response = await getIssues("?limit=2");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(titles(responseBody)).toEqual([
          "Corrige o login",
          "Revisar a documentação",
        ]);
      });
    });

    describe("Sending invalid filters", () => {
      test("With a relation that does not exist", async () => {
        const response = await getIssues("?relation=watching");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O filtro relation aceita assigned, created ou mentioned.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With a limit above the maximum", async () => {
        const response = await getIssues("?limit=501");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O limite pode ser de no máximo 500.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });
    });
  });
});
