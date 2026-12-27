import { afterAll, beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const ANA = "ana@gmail.com";

function getSummary() {
  return fetch(`${orchestrator.webServerUrl}/api/v1/summary`);
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/summary", () => {
  describe("Anonymous user", () => {
    describe("Reading the summary", () => {
      test("With nothing in the panel yet", async () => {
        const response = await getSummary();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          boards: { total: 0, latest: null },
          github: {
            accounts: 0,
            accounts_with_error: 0,
            assigned_issues: 0,
            assigned_pull_requests: 0,
          },
          gmail: { accounts: 0, accounts_with_error: 0, unread_threads: 0 },
        });
      });

      test("With boards, synced issues and synced e-mails", async () => {
        await orchestrator.createBoard({ name: "Ideias" });
        const latestBoard = await orchestrator.createBoard({
          name: "Planejamento da semana",
        });

        const assigned = orchestrator.buildGitHubIssue({ title: "Atribuída" });
        const alsoAssigned = orchestrator.buildGitHubIssue({
          title: "Outra atribuída",
        });
        const created = orchestrator.buildGitHubIssue({ title: "Criada" });
        const assignedPullRequest = orchestrator.buildGitHubIssue({
          title: "Pull request atribuído",
          pullRequest: true,
        });
        await orchestrator.setGitHubState({
          tokens: {
            ghp_octocat: {
              user: {
                id: 583231,
                login: "octocat",
                name: "The Octocat",
                html_url: "https://github.com/octocat",
              },
              scopes: "repo",
              issues: {
                assigned: [assigned, alsoAssigned, assignedPullRequest],
                created: [created],
                mentioned: [],
              },
            },
          },
        });
        await orchestrator.connectGitHub("ghp_octocat");
        await fetch(`${orchestrator.webServerUrl}/api/v1/github/sync`, {
          method: "POST",
        });

        const message = {
          from: "Remetente <remetente@exemplo.example>",
          date: "2026-12-20T10:00:00Z",
          snippet: "Trecho",
        };
        await orchestrator.setGoogleState({
          accounts: {
            [ANA]: {
              threads: [
                {
                  id: "t1",
                  historyId: "1",
                  messages: [
                    { ...message, id: "m1", subject: "Não lida", unread: true },
                  ],
                },
                {
                  id: "t2",
                  historyId: "1",
                  messages: [{ ...message, id: "m2", subject: "Lida" }],
                },
              ],
            },
          },
        });
        await orchestrator.connectGoogle(ANA);
        await fetch(`${orchestrator.webServerUrl}/api/v1/gmail/sync`, {
          method: "POST",
        });

        const response = await getSummary();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          boards: {
            total: 2,
            latest: {
              id: latestBoard.id,
              name: "Planejamento da semana",
              updated_at: latestBoard.updated_at,
            },
          },
          github: {
            accounts: 1,
            accounts_with_error: 0,
            assigned_issues: 2,
            assigned_pull_requests: 1,
          },
          gmail: { accounts: 1, accounts_with_error: 0, unread_threads: 1 },
        });
      });

      test("With an account that stopped syncing", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { revoked: true } },
        });
        await orchestrator.expireGoogleAccessTokens();
        await fetch(`${orchestrator.webServerUrl}/api/v1/gmail/sync`, {
          method: "POST",
        });

        const response = await getSummary();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody.gmail).toEqual({
          accounts: 1,
          accounts_with_error: 1,
          // A cópia local continua valendo enquanto a conta não volta.
          unread_threads: 1,
        });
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

    describe("Reading the summary", () => {
      test("With the database stopped", async () => {
        const response = await getSummary();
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
