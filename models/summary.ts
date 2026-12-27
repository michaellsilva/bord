import database from "@/infra/database";

/** Os números do Início: o que há para ver em cada módulo agora. */
export type Summary = {
  boards: {
    total: number;
    /** O quadro editado por último. */
    latest: { id: string; name: string; updated_at: string } | null;
  };
  github: {
    accounts: number;
    /** Contas que pararam de sincronizar e pedem um token novo. */
    accounts_with_error: number;
    assigned_issues: number;
    assigned_pull_requests: number;
  };
  gmail: {
    accounts: number;
    /** Contas que pararam de sincronizar e pedem reconexão. */
    accounts_with_error: number;
    unread_threads: number;
  };
};

type CountsRow = {
  boards_total: number;
  github_accounts: number;
  github_accounts_with_error: number;
  assigned_issues: number;
  assigned_pull_requests: number;
  gmail_accounts: number;
  gmail_accounts_with_error: number;
  unread_threads: number;
};

async function get(): Promise<Summary> {
  const [counts, latestBoard] = await Promise.all([
    database.query<CountsRow>(
      `SELECT
         (SELECT count(*)::int FROM boards) AS boards_total,
         (SELECT count(*)::int FROM connections
           WHERE provider = 'github') AS github_accounts,
         (SELECT count(*)::int FROM connections
           WHERE provider = 'github' AND status = 'error')
           AS github_accounts_with_error,
         (SELECT count(*)::int FROM github_issues
           WHERE is_assigned AND kind = 'issue') AS assigned_issues,
         (SELECT count(*)::int FROM github_issues
           WHERE is_assigned AND kind = 'pull_request')
           AS assigned_pull_requests,
         (SELECT count(*)::int FROM connections
           WHERE provider = 'google') AS gmail_accounts,
         (SELECT count(*)::int FROM connections
           WHERE provider = 'google' AND status = 'error')
           AS gmail_accounts_with_error,
         (SELECT count(*)::int FROM gmail_threads
           WHERE is_unread) AS unread_threads;`,
    ),
    database.query<{ id: string; name: string; updated_at: Date }>(
      `SELECT id, name, updated_at FROM boards
       ORDER BY updated_at DESC, id DESC LIMIT 1;`,
    ),
  ]);

  const row = counts.rows[0];
  const latest = latestBoard.rows.at(0);

  return {
    boards: {
      total: row.boards_total,
      latest: latest
        ? { ...latest, updated_at: latest.updated_at.toISOString() }
        : null,
    },
    github: {
      accounts: row.github_accounts,
      accounts_with_error: row.github_accounts_with_error,
      assigned_issues: row.assigned_issues,
      assigned_pull_requests: row.assigned_pull_requests,
    },
    gmail: {
      accounts: row.gmail_accounts,
      accounts_with_error: row.gmail_accounts_with_error,
      unread_threads: row.unread_threads,
    },
  };
}

const summary = { get };

export default summary;
