import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

const ANA = "ana@gmail.com";
const WORK = "trabalho@empresa.example";

function getThreads(query = "") {
  return fetch(`${orchestrator.webServerUrl}/api/v1/gmail/threads${query}`);
}

function subjects(responseBody: { items: { subject: string }[] }) {
  return responseBody.items.map(({ subject }) => subject);
}

function thread(
  id: string,
  subject: string,
  date: string,
  extra: { unread?: boolean; from?: string; snippet?: string } = {},
) {
  return {
    id,
    historyId: "1",
    messages: [
      {
        id: `${id}-m1`,
        from: extra.from ?? "Remetente <remetente@exemplo.example>",
        subject,
        date,
        snippet: extra.snippet ?? "Trecho da mensagem",
        unread: extra.unread,
      },
    ],
  };
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/gmail/threads", () => {
  describe("Anonymous user", () => {
    describe("Listing with nothing synced", () => {
      test("With no Google account connected", async () => {
        const response = await getThreads();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          items: [],
          counts: [],
          connections: [],
        });
      });
    });

    describe("Listing the unified inbox of two accounts", () => {
      let workId: string;

      beforeAll(async () => {
        await orchestrator.setGoogleState({
          accounts: {
            [ANA]: {
              threads: [
                thread("a1", "Boleto do condomínio", "2026-12-20T10:00:00Z"),
                thread("a2", "Convite de aniversário", "2026-12-22T10:00:00Z", {
                  unread: true,
                  from: "Bia Rocha <bia@amigos.example>",
                }),
              ],
            },
            [WORK]: {
              threads: [
                thread("w1", "Relatório trimestral", "2026-12-23T10:00:00Z"),
                thread("w2", "Ajuste no contrato", "2026-12-21T10:00:00Z", {
                  unread: true,
                  snippet: "Segue o boleto atualizado em anexo",
                }),
              ],
            },
          },
        });
        await orchestrator.connectGoogle(ANA);
        workId = (await orchestrator.connectGoogle(WORK)).id;
        await fetch(`${orchestrator.webServerUrl}/api/v1/gmail/sync`, {
          method: "POST",
        });
      });

      test("Without filters, unread comes first across the accounts", async () => {
        const response = await getThreads();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(subjects(responseBody)).toEqual([
          "Convite de aniversário",
          "Ajuste no contrato",
          "Relatório trimestral",
          "Boleto do condomínio",
        ]);
        expect(
          responseBody.counts.map(
            ({
              account_name,
              total,
              unread,
            }: {
              account_name: string;
              total: number;
              unread: number;
            }) => [account_name, total, unread],
          ),
        ).toEqual([
          [ANA, 2, 1],
          [WORK, 2, 1],
        ]);
        expect(responseBody.connections).toHaveLength(2);
      });

      test("Filtering by account", async () => {
        const response = await getThreads(`?account=${workId}`);
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(subjects(responseBody)).toEqual([
          "Ajuste no contrato",
          "Relatório trimestral",
        ]);
        expect(responseBody.items[0].url).toBe(
          "https://mail.google.com/mail/?authuser=trabalho%40empresa.example#inbox/w2",
        );
        // Os totais continuam mostrando as duas contas.
        expect(responseBody.counts).toHaveLength(2);
      });

      test("Filtering by unread only", async () => {
        const response = await getThreads("?unread=true");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(subjects(responseBody)).toEqual([
          "Convite de aniversário",
          "Ajuste no contrato",
        ]);
      });

      test("Searching subject, sender and snippet", async () => {
        const bySubjectAndSnippet = await (
          await getThreads("?q=boleto")
        ).json();
        const bySender = await (await getThreads("?q=bia")).json();

        expect(subjects(bySubjectAndSnippet)).toEqual([
          "Ajuste no contrato",
          "Boleto do condomínio",
        ]);
        expect(subjects(bySender)).toEqual(["Convite de aniversário"]);
      });
    });

    describe("Limiting the list", () => {
      test("With a limit, the totals still count everything", async () => {
        const response = await getThreads("?unread=true&limit=1");
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(subjects(responseBody)).toEqual(["Convite de aniversário"]);
        expect(
          responseBody.counts.map(({ unread }: { unread: number }) => unread),
        ).toEqual([1, 1]);
      });

      test("With a limit above the maximum", async () => {
        const response = await getThreads("?limit=501");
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

    describe("Sending invalid filters", () => {
      test("With an account that is not a connection id", async () => {
        const response = await getThreads("?account=ana");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O filtro account precisa ser o id de uma conexão.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With an unread value that is not a boolean", async () => {
        const response = await getThreads("?unread=talvez");
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O filtro unread aceita true ou false.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });
    });
  });
});
