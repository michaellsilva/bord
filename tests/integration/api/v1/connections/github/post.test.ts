import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const OCTOCAT = {
  id: 583231,
  login: "octocat",
  name: "The Octocat",
  html_url: "https://github.com/octocat",
};

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.setGitHubState({
    tokens: {
      ghp_classic_token: {
        user: OCTOCAT,
        scopes: "repo, read:org",
        expiration: "2027-03-01 12:00:00 UTC",
      },
      ghp_renewed_token: { user: OCTOCAT, scopes: "repo" },
      github_pat_fine_grained: {
        user: { ...OCTOCAT, id: 42, login: "hubot", name: null },
      },
      ghp_without_issues: { user: OCTOCAT, issuesBehavior: "forbidden" },
      ghp_rate_limited: { user: OCTOCAT, issuesBehavior: "rate_limited" },
      ghp_github_down: { user: OCTOCAT, userBehavior: "server_error" },
    },
  });
});

function connect(body: unknown) {
  return fetch(`${orchestrator.webServerUrl}/api/v1/connections/github`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/connections/github", () => {
  describe("Anonymous user", () => {
    describe("Connecting an account", () => {
      test("For the first time, with a classic token", async () => {
        const response = await connect({ token: "  ghp_classic_token  " });
        expect(response.status).toBe(201);

        const responseText = await response.text();
        const responseBody = JSON.parse(responseText);

        expect(responseBody).toEqual({
          id: responseBody.id,
          provider: "github",
          account_id: "583231",
          account_name: "octocat",
          metadata: {
            name: "The Octocat",
            html_url: "https://github.com/octocat",
            scopes: ["repo", "read:org"],
            token_expires_at: "2027-03-01T12:00:00.000Z",
          },
          status: "active",
          status_message: null,
          last_synced_at: null,
          created_at: responseBody.created_at,
          updated_at: responseBody.updated_at,
        });
        expect(responseText).not.toContain("ghp_classic_token");
      });

      test("The token is stored encrypted and sent as a Bearer token", async () => {
        const stored = await orchestrator.query<{ credentials: string }>(
          "SELECT credentials FROM connections WHERE account_id = '583231';",
        );
        expect(stored.rows[0].credentials).toMatch(
          /^v1\.[\w-]+\.[\w-]+\.[\w-]+$/,
        );
        expect(stored.rows[0].credentials).not.toContain("ghp_classic_token");

        const requests = await orchestrator.getGitHubRequests();
        expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual(
          [
            "GET /user",
            "GET /issues?filter=assigned&state=open&sort=updated&direction=desc&per_page=100",
          ],
        );
        expect(requests[0].authorization).toBe("Bearer ghp_classic_token");
        expect(requests[0].apiVersion).toBe("2026-03-10");
        expect(requests[0].userAgent).toBe("local-dashboard");
      });

      test("For the second time, with a new token for the same account", async () => {
        const response = await connect({ token: "ghp_renewed_token" });
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody.account_name).toEqual("octocat");
        expect(responseBody.metadata.scopes).toEqual(["repo"]);
        expect(responseBody.metadata.token_expires_at).toBeNull();

        const stored = await orchestrator.query(
          "SELECT id FROM connections WHERE provider = 'github';",
        );
        expect(stored.rowCount).toBe(1);
      });

      test("With a fine-grained token, which has no scopes", async () => {
        const response = await connect({ token: "github_pat_fine_grained" });
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.account_name).toEqual("hubot");
        expect(responseBody.metadata).toEqual({
          name: null,
          html_url: "https://github.com/octocat",
          scopes: null,
          token_expires_at: null,
        });
      });
    });

    describe("Sending a token that cannot be used", () => {
      test("With a token GitHub does not recognize", async () => {
        const response = await connect({ token: "ghp_invalid" });
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O GitHub não reconheceu este token.",
          action: "Confira se o token foi copiado inteiro e se não expirou.",
          status_code: 400,
        });
      });

      test("With a token that cannot read issues", async () => {
        const response = await connect({ token: "ghp_without_issues" });
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Este token não tem permissão para ler issues.",
          action: "Crie o token com a permissão de leitura de issues.",
          status_code: 400,
        });
      });

      test("Without a token", async () => {
        const response = await connect({});
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Informe o token de acesso do GitHub.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With a token that has a line break in it", async () => {
        const response = await connect({ token: "ghp_abc\r\nX-Injected: 1" });
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O token de acesso do GitHub tem caracteres inválidos.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });
    });
  });

  describe("Unavailable GitHub", () => {
    describe("Connecting an account", () => {
      test("With GitHub answering with a server error", async () => {
        const response = await connect({ token: "ghp_github_down" });
        expect(response.status).toBe(503);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ServiceError",
          message: "Não foi possível falar com o GitHub.",
          action: "Verifique sua conexão com a internet e tente de novo.",
          status_code: 503,
        });
      });

      test("With the GitHub rate limit exhausted", async () => {
        const response = await connect({ token: "ghp_rate_limited" });
        expect(response.status).toBe(503);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ServiceError",
          message: "O limite de requisições do GitHub foi atingido.",
          action: responseBody.action,
          status_code: 503,
        });
        expect(responseBody.action).toMatch(
          /^Tente de novo depois das \d{2}:\d{2}\.$/,
        );
      });
    });
  });
});
