import { beforeAll, describe, expect, test } from "vitest";
import type { FakeGmailThread } from "@/tests/fakes/google-server";
import orchestrator from "@/tests/orchestrator";

const ANA = "ana@gmail.com";

const invoice: FakeGmailThread = {
  id: "t-fatura",
  historyId: "100",
  messages: [
    {
      id: "m1",
      from: '"Banco Exemplo" <avisos@banco.example>',
      subject: "Sua fatura chegou",
      date: "2026-12-20T09:00:00Z",
      snippet:
        "A fatura de dezembro j&aacute; est&#225; dispon&#xED;vel &amp; pode ser paga",
      unread: true,
    },
  ],
};
const meeting: FakeGmailThread = {
  id: "t-reuniao",
  historyId: "200",
  messages: [
    {
      id: "m2",
      from: "Carla Dias <carla@empresa.example>",
      subject: "=?UTF-8?B?UmV1bmnDo28gZGUgcGxhbmVqYW1lbnRv?=",
      date: "2026-12-21T14:00:00Z",
      snippet: "Podemos marcar para quinta?",
    },
    {
      id: "m3",
      from: "=?UTF-8?Q?Jo=C3=A3o_Lima?= <joao@empresa.example>",
      subject: "Re: Reunião de planejamento",
      date: "2026-12-22T08:30:00Z",
      snippet: "Quinta &#39;t&aacute;&#39; &oacute;timo &lt;confirmado&gt;",
      unread: true,
    },
  ],
};
const newsletter: FakeGmailThread = {
  id: "t-boletim",
  historyId: "300",
  messages: [
    {
      id: "m4",
      from: "boletim@noticias.example",
      subject: "",
      date: "2026-12-19T07:00:00Z",
      snippet: "As novidades da semana",
    },
  ],
};

function sync() {
  return fetch(`${orchestrator.webServerUrl}/api/v1/gmail/sync`, {
    method: "POST",
  });
}

async function listThreads() {
  const response = await fetch(
    `${orchestrator.webServerUrl}/api/v1/gmail/threads`,
  );
  return response.json();
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.setGoogleState({
    accounts: { [ANA]: { threads: [invoice, meeting, newsletter] } },
  });
});

describe("POST /api/v1/gmail/sync", () => {
  describe("Anonymous user", () => {
    describe("Syncing with no Google account connected", () => {
      test("There is nothing to do", async () => {
        const response = await sync();
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({ results: [] });
      });
    });

    describe("Syncing a connected account", () => {
      test("For the first time", async () => {
        const connection = await orchestrator.connectGoogle(ANA);

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          results: [
            {
              connection_id: connection.id,
              account_name: ANA,
              status: "synced",
              threads: 3,
              unread: 2,
              message: null,
              action: null,
            },
          ],
        });

        const list = await listThreads();

        // Não lidas primeiro; dentro de cada grupo, a mais recente primeiro.
        expect(list.items).toEqual([
          {
            id: list.items[0].id,
            connection_id: connection.id,
            account_name: ANA,
            thread_id: "t-reuniao",
            subject: "Reunião de planejamento",
            sender_name: "João Lima",
            sender_email: "joao@empresa.example",
            snippet: "Quinta 't&aacute;' &oacute;timo <confirmado>",
            message_count: 2,
            is_unread: true,
            last_message_at: "2026-12-22T08:30:00.000Z",
            url: "https://mail.google.com/mail/?authuser=ana%40gmail.com#inbox/t-reuniao",
          },
          {
            id: list.items[1].id,
            connection_id: connection.id,
            account_name: ANA,
            thread_id: "t-fatura",
            subject: "Sua fatura chegou",
            sender_name: "Banco Exemplo",
            sender_email: "avisos@banco.example",
            snippet:
              "A fatura de dezembro j&aacute; está disponível & pode ser paga",
            message_count: 1,
            is_unread: true,
            last_message_at: "2026-12-20T09:00:00.000Z",
            url: "https://mail.google.com/mail/?authuser=ana%40gmail.com#inbox/t-fatura",
          },
          {
            id: list.items[2].id,
            connection_id: connection.id,
            account_name: ANA,
            thread_id: "t-boletim",
            subject: "(sem assunto)",
            sender_name: null,
            sender_email: "boletim@noticias.example",
            snippet: "As novidades da semana",
            message_count: 1,
            is_unread: false,
            last_message_at: "2026-12-19T07:00:00.000Z",
            url: "https://mail.google.com/mail/?authuser=ana%40gmail.com#inbox/t-boletim",
          },
        ]);
        expect(list.counts).toEqual([
          {
            connection_id: connection.id,
            account_name: ANA,
            total: 3,
            unread: 2,
          },
        ]);
        expect(Date.parse(list.connections[0].last_synced_at)).not.toBeNaN();
      });

      test("For the second time, only what changed is downloaded again", async () => {
        const before = await listThreads();
        const meetingId = before.items[0].id;

        await orchestrator.updateGoogleState({
          accounts: {
            [ANA]: {
              threads: [
                // A fatura foi arquivada; a reunião foi lida; o boletim não mudou.
                {
                  ...meeting,
                  historyId: "201",
                  messages: meeting.messages.map((message) => ({
                    ...message,
                    unread: false,
                  })),
                },
                newsletter,
              ],
            },
          },
        });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].threads).toBe(2);
        expect(responseBody.results[0].unread).toBe(0);

        const requests = await orchestrator.getGoogleRequests();

        expect(requests.map(({ path }) => path.split("?")[0])).toEqual([
          "/gmail/v1/users/me/threads",
          "/gmail/v1/users/me/threads/t-reuniao",
        ]);

        const list = await listThreads();

        expect(
          list.items.map((item: { thread_id: string; is_unread: boolean }) => [
            item.thread_id,
            item.is_unread,
          ]),
        ).toEqual([
          ["t-reuniao", false],
          ["t-boletim", false],
        ]);
        // A conversa que continua na caixa mantém o mesmo id local.
        expect(list.items[0].id).toBe(meetingId);
      });

      test("With an empty inbox", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { threads: [] } },
        });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].status).toBe("synced");
        expect(responseBody.results[0].threads).toBe(0);
        expect((await listThreads()).items).toEqual([]);
      });

      test("With an expired access token, it is renewed with the refresh token", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { threads: [newsletter] } },
        });
        await orchestrator.expireGoogleAccessTokens();

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].status).toBe("synced");
        expect(responseBody.results[0].threads).toBe(1);

        const requests = await orchestrator.getGoogleRequests();
        const refresh = requests.find(({ path }) => path === "/token");

        expect(refresh?.form.grant_type).toBe("refresh_token");
        expect(refresh?.form.refresh_token).toMatch(/^rt_/);
      });
    });

    describe("Syncing an account that stopped working", () => {
      test("With the Gmail quota exhausted, the account stays active", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { gmailBehavior: "rate_limited" } },
        });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0]).toEqual({
          connection_id: responseBody.results[0].connection_id,
          account_name: ANA,
          status: "failed",
          threads: 0,
          unread: 0,
          message: "A cota da API do Gmail foi atingida.",
          action: "Tente de novo em alguns minutos.",
        });

        const list = await listThreads();

        expect(list.connections[0].status).toBe("active");
        // A cópia local continua lá enquanto o Google não responde.
        expect(list.items).toHaveLength(1);
      });

      test("With Gmail answering with a server error", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { gmailBehavior: "server_error" } },
        });

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].status).toBe("failed");
        expect(responseBody.results[0].message).toBe(
          "Não foi possível falar com o Google.",
        );
      });

      test("With access revoked at Google, the account asks to reconnect", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { revoked: true, threads: [newsletter] } },
        });
        await orchestrator.expireGoogleAccessTokens();

        const response = await sync();
        expect(response.status).toBe(201);

        const responseBody = await response.json();

        expect(responseBody.results[0].status).toBe("failed");
        expect(responseBody.results[0].message).toBe(
          "O Google não aceita mais a autorização desta conta.",
        );
        expect(responseBody.results[0].action).toBe(
          "Reconecte a conta em Conexões.",
        );

        const list = await listThreads();

        expect(list.connections[0].status).toBe("error");
        expect(list.connections[0].status_message).toBe(
          "O Google não aceita mais a autorização desta conta. Conecte de novo.",
        );
      });

      test("Reconnecting the account clears the error", async () => {
        await orchestrator.updateGoogleState({
          accounts: { [ANA]: { threads: [invoice, newsletter] } },
        });
        await orchestrator.connectGoogle(ANA);

        const response = await sync();
        expect(response.status).toBe(201);

        const list = await listThreads();

        expect(list.connections).toHaveLength(1);
        expect(list.connections[0].status).toBe("active");
        expect(list.items).toHaveLength(2);
      });
    });
  });
});
