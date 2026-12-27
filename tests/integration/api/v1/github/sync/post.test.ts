import { beforeAll, describe, expect, test } from "vitest";
import type { FakeGitHubToken } from "@/tests/fakes/github-server";
import orchestrator from "@/tests/orchestrator";

const OCTOCAT = {
  id: 583231,
  login: "octocat",
  name: "The Octocat",
  html_url: "https://github.com/octocat",
};

const bug = orchestrator.buildGitHubIssue({
  id: 101,
  repository: "octo-org/painel",
  number: 7,
  title: "Corrigir o login",
  author: "hubot",
  labels: [{ name: "bug", color: "d73a4a" }],
  comments: 3,
  updatedAt: "2026-12-20T10:00:00Z",
});
const feature = orchestrator.buildGitHubIssue({
  id: 102,
  repository: "octocat/site",
  number: 12,
  title: "Página de preços",
  updatedAt: "2026-12-21T10:00:00Z",
});
const pullRequest = orchestrator.buildGitHubIssue({
  id: 103,
  repository: "octo-org/painel",
  number: 8,
  title: "Corrige o login",
  pullRequest: true,
  updatedAt: "2026-12-22T10:00:00Z",
});

function sync() {
  return fetch(`${orchestrator.webServerUrl}/api/v1/github/sync`, {
    method: "POST",
  });
}

async function listIssues() {
  const response = await fetch(
    `${orchestrator.webServerUrl}/api/v1/github/issues`,
  );
  return response.json();
}

async function setOctocatToken(token: Partial<FakeGitHubToken>) {
  await orchestrator.setGitHubState({
    tokens: { ghp_octocat: { user: OCTOCAT, scopes: "repo", ...token } },
  });
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("POST /api/v1/github/sync", () => {
  describe("Anonymous user", () => {
    describe("Syncing with no GitHub account connected", () => {
      test("There is nothing to do", async () => {
        const response = await sync();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({ results: [] });
      });
    });

    describe("Syncing a connected account", () => {
      test("For the first time", async () => {
        await setOctocatToken({
          issues: {
            assigned: [bug, pullRequest],
            created: [feature, pullRequest],
            mentioned: [bug],
          },
        });
        const connection = await orchestrator.connectGitHub("ghp_octocat");

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          results: [
            {
              connection_id: connection.id,
              account_name: "octocat",
              status: "synced",
              issues: 2,
              pull_requests: 1,
              message: null,
              action: null,
            },
          ],
        });

        const list = await listIssues();

        expect(list.items).toEqual([
          {
            id: list.items[0].id,
            connection_id: connection.id,
            account_name: "octocat",
            kind: "pull_request",
            repository: "octo-org/painel",
            number: 8,
            title: "Corrige o login",
            html_url: "https://github.com/octo-org/painel/pull/8",
            author_login: "octocat",
            labels: [],
            comments: 0,
            relations: ["assigned", "created"],
            created_at: "2026-12-01T10:00:00.000Z",
            updated_at: "2026-12-22T10:00:00.000Z",
          },
          {
            id: list.items[1].id,
            connection_id: connection.id,
            account_name: "octocat",
            kind: "issue",
            repository: "octocat/site",
            number: 12,
            title: "Página de preços",
            html_url: "https://github.com/octocat/site/issues/12",
            author_login: "octocat",
            labels: [],
            comments: 0,
            relations: ["created"],
            created_at: "2026-12-01T10:00:00.000Z",
            updated_at: "2026-12-21T10:00:00.000Z",
          },
          {
            id: list.items[2].id,
            connection_id: connection.id,
            account_name: "octocat",
            kind: "issue",
            repository: "octo-org/painel",
            number: 7,
            title: "Corrigir o login",
            html_url: "https://github.com/octo-org/painel/issues/7",
            author_login: "hubot",
            labels: [{ name: "bug", color: "d73a4a" }],
            comments: 3,
            relations: ["assigned", "mentioned"],
            created_at: "2026-12-01T10:00:00.000Z",
            updated_at: "2026-12-20T10:00:00.000Z",
          },
        ]);
        expect(Date.parse(list.connections[0].last_synced_at)).not.toBeNaN();
      });

      test("For the second time, after an issue was closed and another renamed", async () => {
        const before = await listIssues();
        const featureId = before.items[1].id;

        await setOctocatToken({
          issues: {
            assigned: [],
            created: [{ ...feature, title: "Página de planos", comments: 5 }],
            mentioned: [bug],
          },
        });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].issues).toBe(2);
        expect(responseBody.results[0].pull_requests).toBe(0);

        const list = await listIssues();

        expect(
          list.items.map(
            (item: {
              title: string;
              relations: string[];
              comments: number;
            }) => [item.title, item.relations, item.comments],
          ),
        ).toEqual([
          ["Página de planos", ["created"], 5],
          ["Corrigir o login", ["mentioned"], 3],
        ]);
        // A issue que continua aberta mantém o mesmo id local.
        expect(list.items[0].id).toBe(featureId);
      });

      test("Following the pagination until the last page", async () => {
        const many = Array.from({ length: 5 }, (_, index) =>
          orchestrator.buildGitHubIssue({
            id: 200 + index,
            number: 200 + index,
            title: `Paginada ${index + 1}`,
          }),
        );
        await orchestrator.setGitHubState({
          maxPerPage: 2,
          tokens: {
            ghp_octocat: {
              user: OCTOCAT,
              scopes: "repo",
              issues: { assigned: many },
            },
          },
        });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].issues).toBe(5);

        const requests = await orchestrator.getGitHubRequests();
        const assignedPages = requests
          .map(({ path }) => path)
          .filter((path) => path.includes("filter=assigned"));

        expect(assignedPages).toHaveLength(3);
        expect(assignedPages[1]).toContain("page=2");
        expect(assignedPages[2]).toContain("page=3");
        expect(
          requests.every(
            ({ authorization }) => authorization === "Bearer ghp_octocat",
          ),
        ).toBe(true);
      });
    });

    describe("Syncing an account whose token stopped working", () => {
      test("With the GitHub rate limit exhausted, the account stays active", async () => {
        await setOctocatToken({ issuesBehavior: "rate_limited" });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0]).toEqual({
          connection_id: responseBody.results[0].connection_id,
          account_name: "octocat",
          status: "failed",
          issues: 0,
          pull_requests: 0,
          message: "O limite de requisições do GitHub foi atingido.",
          action: responseBody.results[0].action,
        });
        expect(responseBody.results[0].action).toMatch(
          /^Tente de novo depois das \d{2}:\d{2}\.$/,
        );

        const list = await listIssues();

        expect(list.connections[0].status).toBe("active");
        // A cópia local continua lá enquanto o GitHub não responde.
        expect(list.items).toHaveLength(5);
      });

      test("With GitHub answering with a server error", async () => {
        await setOctocatToken({ issuesBehavior: "server_error" });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].status).toBe("failed");
        expect(responseBody.results[0].message).toBe(
          "Não foi possível falar com o GitHub.",
        );
        expect(responseBody.results[0].action).toBe(
          "Verifique sua conexão com a internet e tente de novo.",
        );
      });

      test("With a revoked token, the account is marked with the error", async () => {
        await orchestrator.setGitHubState({ tokens: {} });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].status).toBe("failed");
        expect(responseBody.results[0].message).toBe(
          "O GitHub recusou o token desta conta (expirado ou revogado).",
        );
        expect(responseBody.results[0].action).toBe(
          "Cole um token novo em Conexões.",
        );

        const list = await listIssues();

        expect(list.connections[0].status).toBe("error");
        expect(list.connections[0].status_message).toBe(
          "O GitHub recusou o token desta conta (expirado ou revogado). Cole um token novo em Conexões.",
        );
      });

      test("Connecting again with a valid token clears the error", async () => {
        await setOctocatToken({ issues: { assigned: [bug] } });
        await orchestrator.connectGitHub("ghp_octocat");

        const response = await sync();
        expect(response.status).toBe(201);

        const list = await listIssues();

        expect(list.connections[0].status).toBe("active");
        expect(list.connections[0].status_message).toBeNull();
        expect(list.items).toHaveLength(1);
      });
    });

    describe("Disconnecting an account", () => {
      test("The stored issues go away with it", async () => {
        const before = await listIssues();

        await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections/${before.connections[0].id}`,
          { method: "DELETE" },
        );

        const list = await listIssues();

        expect(list.items).toEqual([]);
        expect(list.connections).toEqual([]);
      });
    });
  });
});
