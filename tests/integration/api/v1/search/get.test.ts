import { beforeAll, describe, expect, test } from "vitest";
import type { Board } from "@/models/board";
import orchestrator from "@/tests/orchestrator";

const ANA = "ana@gmail.com";

function search(query: string) {
  return fetch(`${orchestrator.webServerUrl}/api/v1/search${query}`);
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/search", () => {
  describe("Anonymous user", () => {
    describe("Searching an empty panel", () => {
      test("With any text", async () => {
        const response = await search("?q=contrato");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          query: "contrato",
          boards: [],
          issues: [],
          threads: [],
        });
      });
    });

    describe("Searching boards, issues and e-mails", () => {
      let contractBoard: Board;

      beforeAll(async () => {
        await orchestrator.createBoard({ name: "Ideias soltas" });
        contractBoard = await orchestrator.createBoard({
          name: "Mapa do contrato",
        });
        await orchestrator.createBoard({ name: "Metas 100% claras" });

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
                assigned: [
                  orchestrator.buildGitHubIssue({
                    id: 501,
                    repository: "octo-org/painel",
                    number: 7,
                    title: "Revisar o contrato de API",
                    updatedAt: "2026-12-20T10:00:00Z",
                  }),
                  orchestrator.buildGitHubIssue({
                    id: 502,
                    repository: "octo-org/contratos",
                    number: 3,
                    title: "Atualizar as dependências",
                    pullRequest: true,
                    updatedAt: "2026-12-22T10:00:00Z",
                  }),
                  orchestrator.buildGitHubIssue({
                    id: 503,
                    repository: "octocat/site",
                    number: 9,
                    title: "Trocar o banner",
                    updatedAt: "2026-12-23T10:00:00Z",
                  }),
                ],
                created: [],
                mentioned: [],
              },
            },
          },
        });
        await orchestrator.connectGitHub("ghp_octocat");
        await fetch(`${orchestrator.webServerUrl}/api/v1/github/sync`, {
          method: "POST",
        });

        const thread = (
          id: string,
          subject: string,
          from: string,
          date: string,
          unread = false,
        ) => ({
          id,
          historyId: "1",
          messages: [
            { id: `${id}-m`, from, subject, date, snippet: "contrato", unread },
          ],
        });
        await orchestrator.setGoogleState({
          accounts: {
            [ANA]: {
              threads: [
                thread(
                  "t1",
                  "Ajuste no contrato",
                  "Carla Dias <carla@empresa.example>",
                  "2026-12-21T10:00:00Z",
                  true,
                ),
                thread(
                  "t2",
                  "Almoço na sexta",
                  "Contratos Ltda <contato@contratos.example>",
                  "2026-12-22T10:00:00Z",
                ),
                // O trecho fala de contrato, mas a busca não olha o trecho.
                thread(
                  "t3",
                  "Boletim da semana",
                  "boletim@noticias.example",
                  "2026-12-23T10:00:00Z",
                ),
              ],
            },
          },
        });
        await orchestrator.connectGoogle(ANA);
        await fetch(`${orchestrator.webServerUrl}/api/v1/gmail/sync`, {
          method: "POST",
        });
      });

      test("Finds boards by name, issues by title and repository, e-mails by subject and sender", async () => {
        const response = await search("?q=CONTRATO");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          query: "CONTRATO",
          boards: [
            {
              id: contractBoard.id,
              name: "Mapa do contrato",
              updated_at: contractBoard.updated_at,
            },
          ],
          issues: [
            {
              id: responseBody.issues[0].id,
              kind: "pull_request",
              title: "Atualizar as dependências",
              repository: "octo-org/contratos",
              number: 3,
              html_url: "https://github.com/octo-org/contratos/pull/3",
              updated_at: "2026-12-22T10:00:00.000Z",
            },
            {
              id: responseBody.issues[1].id,
              kind: "issue",
              title: "Revisar o contrato de API",
              repository: "octo-org/painel",
              number: 7,
              html_url: "https://github.com/octo-org/painel/issues/7",
              updated_at: "2026-12-20T10:00:00.000Z",
            },
          ],
          threads: [
            {
              id: responseBody.threads[0].id,
              subject: "Almoço na sexta",
              sender_name: "Contratos Ltda",
              sender_email: "contato@contratos.example",
              account_name: ANA,
              is_unread: false,
              last_message_at: "2026-12-22T10:00:00.000Z",
              url: "https://mail.google.com/mail/?authuser=ana%40gmail.com#inbox/t2",
            },
            {
              id: responseBody.threads[1].id,
              subject: "Ajuste no contrato",
              sender_name: "Carla Dias",
              sender_email: "carla@empresa.example",
              account_name: ANA,
              is_unread: true,
              last_message_at: "2026-12-21T10:00:00.000Z",
              url: "https://mail.google.com/mail/?authuser=ana%40gmail.com#inbox/t1",
            },
          ],
        });
      });

      test("With a limit, each group is cut on its own", async () => {
        const response = await search("?q=contrato&limit=1");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody.boards).toHaveLength(1);
        expect(responseBody.issues).toHaveLength(1);
        expect(responseBody.threads).toHaveLength(1);
        expect(responseBody.issues[0].title).toBe("Atualizar as dependências");
      });

      test("Wildcard characters are searched as plain text", async () => {
        const percent = await (await search("?q=100%25")).json();
        const underscore = await (await search("?q=_")).json();

        expect(
          percent.boards.map(({ name }: { name: string }) => name),
        ).toEqual(["Metas 100% claras"]);
        expect(underscore).toEqual({
          query: "_",
          boards: [],
          issues: [],
          threads: [],
        });
      });
    });

    describe("Searching with invalid parameters", () => {
      test("Without the text to search", async () => {
        const response = await search("");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Informe o que buscar no parâmetro q.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With only spaces", async () => {
        const response = await search("?q=%20%20");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Informe o que buscar no parâmetro q.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With a limit above the maximum", async () => {
        const response = await search("?q=contrato&limit=21");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O limite pode ser de no máximo 20.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });
    });
  });
});
