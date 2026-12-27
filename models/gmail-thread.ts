import * as z from "zod";
import database from "@/infra/database";
import { PublicError } from "@/infra/errors";
import google, {
  GoogleError,
  type GmailMessage,
  type GmailThread,
} from "@/infra/google";
import {
  decodeHeader,
  decodeHtmlEntities,
  parseSender,
} from "@/infra/mail-headers";
import { containsPattern } from "@/infra/sql";
import validator from "@/infra/validator";
import connection, { type Connection } from "@/models/connection";
import googleAccount from "@/models/google-account";

export type GmailThreadItem = {
  id: string;
  connection_id: string;
  account_name: string;
  thread_id: string;
  subject: string;
  sender_name: string | null;
  sender_email: string | null;
  snippet: string;
  message_count: number;
  is_unread: boolean;
  last_message_at: string;
  /** Abre a conversa no Gmail, já na conta certa. */
  url: string;
};

export type GmailAccountCount = {
  connection_id: string;
  account_name: string;
  total: number;
  unread: number;
};

export type GmailThreadList = {
  items: GmailThreadItem[];
  /** Totais por conta, sem os filtros. */
  counts: GmailAccountCount[];
  connections: Connection[];
};

export type GmailSyncResult = {
  connection_id: string;
  account_name: string;
  status: "synced" | "failed";
  threads: number;
  unread: number;
  message: string | null;
  action: string | null;
};

/** Quantas conversas da caixa de entrada cada conta mantém no painel. */
const INBOX_SIZE = 50;
/** Conversas baixadas ao mesmo tempo, para ficar bem abaixo da cota por usuário. */
const FETCH_CONCURRENCY = 5;
const MAX_ITEMS = 500;

const listSchema = z.object({
  account: z
    .uuid({ error: "O filtro account precisa ser o id de uma conexão." })
    .optional(),
  unread: z
    .enum(["true", "false"], {
      error: "O filtro unread aceita true ou false.",
    })
    .optional(),
  q: z
    .string()
    .trim()
    .max(200, { error: "A busca pode ter no máximo 200 caracteres." })
    .optional(),
  limit: z.coerce
    .number({ error: "O limite precisa ser um número." })
    .int({ error: "O limite precisa ser um número inteiro." })
    .min(1, { error: "O limite precisa ser de pelo menos 1." })
    .max(MAX_ITEMS, { error: `O limite pode ser de no máximo ${MAX_ITEMS}.` })
    .default(MAX_ITEMS),
});

type ThreadRow = Omit<GmailThreadItem, "last_message_at" | "url"> & {
  last_message_at: Date;
};

/** Lista as conversas guardadas: não lidas primeiro, depois as mais recentes. */
async function findAll(input: unknown = {}): Promise<GmailThreadList> {
  const filters = validator.validate(input, listSchema);

  const conditions: string[] = [];
  const values: unknown[] = [];
  const addCondition = (sql: string, value: unknown) => {
    values.push(value);
    conditions.push(sql.replaceAll("?", `$${values.length}`));
  };

  if (filters.account)
    addCondition("threads.connection_id = ?", filters.account);
  if (filters.unread) {
    addCondition("threads.is_unread = ?", filters.unread === "true");
  }
  if (filters.q) {
    addCondition(
      "(threads.subject ILIKE ? OR threads.sender_name ILIKE ? OR threads.sender_email ILIKE ? OR threads.snippet ILIKE ?)",
      containsPattern(filters.q),
    );
  }
  values.push(filters.limit);

  const [items, counts, connections] = await Promise.all([
    database.query<ThreadRow>(
      `SELECT threads.id, threads.connection_id, connections.account_name,
              threads.thread_id, threads.subject, threads.sender_name,
              threads.sender_email, threads.snippet, threads.message_count,
              threads.is_unread, threads.last_message_at
       FROM gmail_threads AS threads
       JOIN connections ON connections.id = threads.connection_id
       ${conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY threads.is_unread DESC, threads.last_message_at DESC,
                threads.thread_id DESC
       LIMIT $${values.length};`,
      values,
    ),
    database.query<GmailAccountCount>(
      `SELECT connections.id AS connection_id, connections.account_name,
              count(threads.id)::int AS total,
              count(threads.id) FILTER (WHERE threads.is_unread)::int AS unread
       FROM connections
       LEFT JOIN gmail_threads AS threads
         ON threads.connection_id = connections.id
       WHERE connections.provider = 'google'
       GROUP BY connections.id
       ORDER BY lower(connections.account_name), connections.id;`,
    ),
    connection.findAllByProvider("google"),
  ]);

  return {
    items: items.rows.map(toItem),
    counts: counts.rows,
    connections,
  };
}

// Uma sincronização por conta de cada vez; pedidos simultâneos esperam a
// mesma. No `globalThis` para sobreviver ao hot reload.
const globalForSync = globalThis as typeof globalThis & {
  bordGmailSyncs?: Map<string, Promise<GmailSyncResult>>;
};
const runningSyncs = (globalForSync.bordGmailSyncs ??= new Map<
  string,
  Promise<GmailSyncResult>
>());

/** Sincroniza a caixa de entrada de todas as contas do Google conectadas. */
async function syncAll(): Promise<GmailSyncResult[]> {
  const connections = await connection.findAllByProvider("google");
  const results: GmailSyncResult[] = [];

  for (const googleConnection of connections) {
    results.push(await syncConnection(googleConnection));
  }

  return results;
}

function syncConnection(
  googleConnection: Connection,
): Promise<GmailSyncResult> {
  const running = runningSyncs.get(googleConnection.id);
  if (running) return running;

  const sync = runSync(googleConnection).finally(() =>
    runningSyncs.delete(googleConnection.id),
  );
  runningSyncs.set(googleConnection.id, sync);

  return sync;
}

async function runSync(googleConnection: Connection): Promise<GmailSyncResult> {
  const result = {
    connection_id: googleConnection.id,
    account_name: googleConnection.account_name,
  };

  try {
    const counts = await withAccessToken(googleConnection.id, (accessToken) =>
      syncInbox(googleConnection.id, accessToken),
    );
    await connection.markSynced(googleConnection.id);

    return {
      ...result,
      status: "synced",
      ...counts,
      message: null,
      action: null,
    };
  } catch (error) {
    const failure = toSyncFailure(error);

    // Permissão negada não se resolve sozinha: a conta pede reconexão. (Para
    // autorização revogada, quem marca é o `googleAccount.getAccessToken`.)
    if (
      error instanceof GoogleError &&
      (error.kind === "forbidden" || error.kind === "unauthorized")
    ) {
      await connection.markError(
        googleConnection.id,
        `${failure.message} ${failure.action}`,
      );
    }

    return {
      ...result,
      status: "failed",
      threads: 0,
      unread: 0,
      message: failure.message,
      action: failure.action,
    };
  }
}

/**
 * Roda a tarefa com um token de acesso válido. Se o Gmail o recusar mesmo
 * assim (foi invalidado antes da hora), renova e tenta mais uma vez.
 */
async function withAccessToken<Result>(
  connectionId: string,
  task: (accessToken: string) => Promise<Result>,
): Promise<Result> {
  try {
    return await task(await googleAccount.getAccessToken(connectionId));
  } catch (error) {
    if (!(error instanceof GoogleError) || error.kind !== "unauthorized") {
      throw error;
    }

    return task(
      await googleAccount.getAccessToken(connectionId, { forceRefresh: true }),
    );
  }
}

async function syncInbox(
  connectionId: string,
  accessToken: string,
): Promise<{ threads: number; unread: number }> {
  const listed = await google.listInboxThreads(accessToken, INBOX_SIZE);

  const stored = await database.query<{
    thread_id: string;
    history_id: string;
  }>(
    "SELECT thread_id, history_id FROM gmail_threads WHERE connection_id = $1;",
    [connectionId],
  );
  const storedHistory = new Map(
    stored.rows.map(({ thread_id, history_id }) => [thread_id, history_id]),
  );

  // Só baixa as conversas novas ou que mudaram desde a última vez.
  const changed = listed.filter(
    ({ id, historyId }) => storedHistory.get(id) !== historyId,
  );
  const fetched = await mapWithConcurrency(
    changed,
    FETCH_CONCURRENCY,
    ({ id }) => google.getThread(accessToken, id),
  );
  const rows = fetched
    .map(toStoredThread)
    .filter((row): row is StoredThread => row !== null);

  const counts = await database.transaction(async (query) => {
    await query(
      `INSERT INTO gmail_threads
         (connection_id, thread_id, history_id, subject, sender_name,
          sender_email, snippet, message_count, is_unread, last_message_at)
       SELECT $1, fetched.*
       FROM jsonb_to_recordset($2::jsonb) AS fetched(
         thread_id text, history_id text, subject text, sender_name text,
         sender_email text, snippet text, message_count integer,
         is_unread boolean, last_message_at timestamptz
       )
       ON CONFLICT (connection_id, thread_id) DO UPDATE SET
         history_id = EXCLUDED.history_id,
         subject = EXCLUDED.subject,
         sender_name = EXCLUDED.sender_name,
         sender_email = EXCLUDED.sender_email,
         snippet = EXCLUDED.snippet,
         message_count = EXCLUDED.message_count,
         is_unread = EXCLUDED.is_unread,
         last_message_at = EXCLUDED.last_message_at,
         synced_at = now();`,
      [connectionId, JSON.stringify(rows)],
    );

    // O que saiu da lista foi arquivado, apagado ou ficou antigo demais.
    await query(
      `DELETE FROM gmail_threads
       WHERE connection_id = $1 AND thread_id <> ALL($2::text[]);`,
      [connectionId, listed.map(({ id }) => id)],
    );

    return query<{ threads: number; unread: number }>(
      `SELECT count(*)::int AS threads,
              count(*) FILTER (WHERE is_unread)::int AS unread
       FROM gmail_threads WHERE connection_id = $1;`,
      [connectionId],
    );
  });

  return counts.rows[0];
}

async function mapWithConcurrency<Item, Result>(
  items: Item[],
  concurrency: number,
  task: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results = new Array<Result>(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, worker),
  );

  return results;
}

type StoredThread = {
  thread_id: string;
  history_id: string;
  subject: string;
  sender_name: string | null;
  sender_email: string | null;
  snippet: string;
  message_count: number;
  is_unread: boolean;
  last_message_at: string;
};

function toStoredThread(thread: GmailThread): StoredThread | null {
  const all = thread.messages ?? [];
  const hasLabel = (message: GmailMessage, label: string) =>
    message.labelIds?.includes(label) ?? false;

  // A API devolve a conversa inteira: também as respostas que o próprio
  // usuário enviou, os rascunhos e o que foi para a lixeira. A linha da caixa
  // de entrada descreve a última mensagem recebida.
  const kept = all.filter(
    (message) =>
      !hasLabel(message, "DRAFT") &&
      !hasLabel(message, "TRASH") &&
      !hasLabel(message, "SPAM"),
  );
  const received = kept.filter((message) => hasLabel(message, "INBOX"));
  const shown = received.length > 0 ? received : kept.length > 0 ? kept : all;

  const first = (kept.length > 0 ? kept : all).at(0);
  const last = shown.at(-1);
  if (!first || !last) return null;

  const header = (message: GmailMessage, name: string) =>
    message.payload?.headers?.find(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    )?.value ?? "";
  const sender = parseSender(header(last, "From"));

  return {
    thread_id: thread.id,
    history_id: thread.historyId,
    subject:
      cleanText(decodeHeader(header(first, "Subject"))) || "(sem assunto)",
    sender_name: sender.name ? cleanText(sender.name) || null : null,
    sender_email: sender.email ? cleanText(sender.email) || null : null,
    snippet: cleanText(decodeHtmlEntities(last.snippet ?? "")),
    message_count: kept.length > 0 ? kept.length : all.length,
    is_unread: shown.some((message) => hasLabel(message, "UNREAD")),
    last_message_at: new Date(Number(last.internalDate ?? 0)).toISOString(),
  };
}

/**
 * Tira caracteres de controle de um texto que veio de e-mail. O NUL, em
 * especial, não é aceito pelo Postgres e derrubaria a sincronização inteira.
 */
function cleanText(text: string): string {
  // eslint-disable-next-line no-control-regex -- tirar esses caracteres é o objetivo
  return text.replace(/[\u0000-\u001F\u007F]+/g, " ").trim();
}

function toSyncFailure(error: unknown): { message: string; action: string } {
  if (error instanceof GoogleError) {
    switch (error.kind) {
      case "invalid_grant":
      case "unauthorized":
        return {
          message: "O Google não aceita mais a autorização desta conta.",
          action: "Reconecte a conta em Conexões.",
        };
      case "forbidden":
        return {
          message: "O acesso ao Gmail desta conta não foi permitido.",
          action:
            "Reconecte a conta em Conexões, mantendo a permissão marcada.",
        };
      case "api_disabled":
        return {
          message:
            "A API do Gmail não está ativada no projeto do Google Cloud.",
          action:
            "Ative a Gmail API no console (passo 1 de docs/google-credentials.md) e tente de novo em alguns minutos.",
        };
      case "refused":
        return {
          message: "O Google recusou o acesso ao Gmail desta conta.",
          action: `Tente de novo mais tarde. Motivo informado pelo Google: ${error.reason ?? "não informado"}.`,
        };
      case "rate_limited":
        return {
          message: "A cota da API do Gmail foi atingida.",
          action: "Tente de novo em alguns minutos.",
        };
      case "invalid_client":
        return {
          message: "O Google recusou as credenciais do app.",
          action:
            "Confira o GOOGLE_CLIENT_ID e o GOOGLE_CLIENT_SECRET no .env.local.",
        };
      case "unavailable":
        return {
          message: "Não foi possível falar com o Google.",
          action: "Verifique sua conexão com a internet e tente de novo.",
        };
    }
  }

  if (error instanceof PublicError) {
    return { message: error.message, action: error.action };
  }

  // Erro que ninguém previu: sobe para virar um 500 com log.
  throw error;
}

function toItem(row: ThreadRow): GmailThreadItem {
  return {
    ...row,
    last_message_at: row.last_message_at.toISOString(),
    url: buildThreadUrl(row.account_name, row.thread_id),
  };
}

/**
 * Endereço que abre a conversa no Gmail, já na conta certa. `#all` acha a
 * conversa mesmo que ela já tenha sido arquivada desde a última sincronização.
 */
export function buildThreadUrl(accountName: string, threadId: string): string {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(accountName)}#all/${encodeURIComponent(threadId)}`;
}

const gmailThread = { findAll, syncAll };

export default gmailThread;
