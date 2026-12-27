export type ThreadFilters = {
  /** Id da conexão; vazio = todas as contas. */
  account: string;
  unread: boolean;
  q: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Lê os filtros da URL; valor desconhecido cai no padrão. */
export function parseFilters(searchParams: URLSearchParams): ThreadFilters {
  const account = searchParams.get("account") ?? "";

  return {
    account: UUID_PATTERN.test(account) ? account : "",
    unread: searchParams.get("unread") === "true",
    q: searchParams.get("q") ?? "",
  };
}

/** Query string dos filtros, igual na página e na API. */
export function toQueryString(filters: ThreadFilters): string {
  const params = new URLSearchParams();

  if (filters.account) params.set("account", filters.account);
  if (filters.unread) params.set("unread", "true");
  if (filters.q) params.set("q", filters.q);

  const query = params.toString();
  return query === "" ? "" : `?${query}`;
}
