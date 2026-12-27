export type ErrorResponseBody = {
  name: string;
  message: string;
  action: string;
  status_code: number;
};

type PublicErrorOptions = {
  name: string;
  message: string;
  action: string;
  statusCode: number;
  cause?: unknown;
};

/**
 * Base de todos os erros que podem ser devolvidos ao cliente da API.
 * O `toJSON` define o contrato de erro: `Response.json(error)` já sai no formato certo.
 */
export class PublicError extends Error {
  readonly action: string;
  readonly statusCode: number;

  constructor({
    name,
    message,
    action,
    statusCode,
    cause,
  }: PublicErrorOptions) {
    super(message, { cause });
    this.name = name;
    this.action = action;
    this.statusCode = statusCode;
  }

  toJSON(): ErrorResponseBody {
    return {
      name: this.name,
      message: this.message,
      action: this.action,
      status_code: this.statusCode,
    };
  }
}

export class InternalServerError extends PublicError {
  constructor({ cause }: { cause?: unknown } = {}) {
    super({
      name: "InternalServerError",
      message: "Um erro interno não esperado aconteceu.",
      action: "Entre em contato com o suporte.",
      statusCode: 500,
      cause,
    });
  }
}

export class ServiceError extends PublicError {
  constructor({ cause, message }: { cause?: unknown; message?: string } = {}) {
    super({
      name: "ServiceError",
      message: message ?? "Serviço indisponível no momento.",
      action: "Verifique se o serviço está disponível.",
      statusCode: 503,
      cause,
    });
  }
}

export class MethodNotAllowedError extends PublicError {
  constructor() {
    super({
      name: "MethodNotAllowedError",
      message: "Método não permitido para este endpoint.",
      action: "Verifique se o método HTTP enviado é válido para este endpoint.",
      statusCode: 405,
    });
  }
}
