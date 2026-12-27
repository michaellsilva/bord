import type { ErrorResponseBody } from "@/infra/errors";

const UNREACHABLE_SERVER = {
  name: "NetworkError",
  message: "Não foi possível falar com o servidor.",
  action: "Verifique sua conexão e se o servidor está no ar.",
  status_code: 0,
} satisfies ErrorResponseBody;

/** Erro de uma chamada à API do bord, já no contrato de erro do servidor. */
export class ApiError extends Error {
  readonly action: string;
  readonly statusCode: number;

  constructor(body: ErrorResponseBody) {
    super(body.message);
    this.name = body.name;
    this.action = body.action;
    this.statusCode = body.status_code;
  }
}

/** `fetch` que devolve o JSON da resposta ou lança um `ApiError`. */
export async function fetchJson<Data>(
  url: string,
  init?: RequestInit,
): Promise<Data> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(UNREACHABLE_SERVER);
  }

  if (!response.ok) {
    const errorBody = (await response
      .json()
      .catch(() => null)) as ErrorResponseBody | null;
    throw new ApiError(
      errorBody ?? { ...UNREACHABLE_SERVER, status_code: response.status },
    );
  }

  return (await response.json()) as Data;
}

/** Envia um corpo JSON com o método informado. */
export function sendJson<Data>(
  url: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: unknown,
): Promise<Data> {
  return fetchJson<Data>(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
