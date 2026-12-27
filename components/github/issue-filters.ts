import type {
  GitHubIssueKind,
  GitHubIssueRelation,
} from "@/models/github-issue";

export type IssueFilters = {
  relation: GitHubIssueRelation;
  kind: GitHubIssueKind;
  repository: string;
  q: string;
};

export const RELATIONS: { id: GitHubIssueRelation; label: string }[] = [
  { id: "assigned", label: "Atribuídas a mim" },
  { id: "created", label: "Criadas por mim" },
  { id: "mentioned", label: "Menções" },
];

export const KINDS: { id: GitHubIssueKind; label: string }[] = [
  { id: "issue", label: "Issues" },
  { id: "pull_request", label: "Pull requests" },
];

const DEFAULTS: IssueFilters = {
  relation: "assigned",
  kind: "issue",
  repository: "",
  q: "",
};

/** Lê os filtros da URL; valor desconhecido cai no padrão. */
export function parseFilters(searchParams: URLSearchParams): IssueFilters {
  const relation = searchParams.get("relation");
  const kind = searchParams.get("kind");

  return {
    relation:
      RELATIONS.find(({ id }) => id === relation)?.id ?? DEFAULTS.relation,
    kind: KINDS.find(({ id }) => id === kind)?.id ?? DEFAULTS.kind,
    repository: searchParams.get("repository") ?? DEFAULTS.repository,
    q: searchParams.get("q") ?? DEFAULTS.q,
  };
}

/** Query string dos filtros, sem os que estão no valor padrão. */
export function toQueryString(filters: IssueFilters): string {
  const params = new URLSearchParams();

  for (const key of ["relation", "kind", "repository", "q"] as const) {
    if (filters[key] !== DEFAULTS[key]) params.set(key, filters[key]);
  }

  const query = params.toString();
  return query === "" ? "" : `?${query}`;
}

/** Query string para a API, que não tem valor padrão de relação nem de tipo. */
export function toApiQueryString(filters: IssueFilters): string {
  const params = new URLSearchParams({
    relation: filters.relation,
    kind: filters.kind,
  });
  if (filters.repository) params.set("repository", filters.repository);
  if (filters.q) params.set("q", filters.q);

  return `?${params.toString()}`;
}
