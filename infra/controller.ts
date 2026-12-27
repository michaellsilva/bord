import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import {
  InternalServerError,
  MethodNotAllowedError,
  PublicError,
} from "@/infra/errors";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

type Method = (typeof METHODS)[number];

type RouteHandler<Context> = (
  request: NextRequest,
  context: Context,
) => Response | Promise<Response>;

type Handlers<Context> = Partial<Record<Method, RouteHandler<Context>>>;

type Router<Context> = Record<Method | "OPTIONS", RouteHandler<Context>>;

/**
 * Monta os handlers de um `route.ts`. Os métodos informados ganham o tratamento
 * de erro padrão; os demais respondem 405 no contrato de erro da API.
 *
 * ```ts
 * export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
 *   controller.createRouter({ GET: getHandler });
 * ```
 */
function createRouter<Context = unknown>(
  handlers: Handlers<Context>,
): Router<Context> {
  const allow = getAllowHeader(handlers);

  function resolve(method: Method): RouteHandler<Context> {
    const handler = handlers[method];
    return handler ? withErrorHandler(handler) : () => onNoMatchHandler(allow);
  }

  return {
    GET: resolve("GET"),
    POST: resolve("POST"),
    PUT: resolve("PUT"),
    PATCH: resolve("PATCH"),
    DELETE: resolve("DELETE"),
    OPTIONS: () =>
      new Response(null, { status: 204, headers: { Allow: allow } }),
  };
}

function getAllowHeader<Context>(handlers: Handlers<Context>): string {
  const allowedMethods: string[] = METHODS.filter((method) => handlers[method]);

  // O Next responde HEAD usando o handler de GET.
  if (handlers.GET) allowedMethods.push("HEAD");
  allowedMethods.push("OPTIONS");

  return allowedMethods.join(", ");
}

function withErrorHandler<Context>(
  handler: RouteHandler<Context>,
): RouteHandler<Context> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      // Erros de controle do próprio Next (redirect, notFound, interrupção do
      // prerender) precisam seguir adiante em vez de virar uma resposta 500.
      unstable_rethrow(error);
      return onErrorHandler(error);
    }
  };
}

function onNoMatchHandler(allow: string): Response {
  const publicErrorObject = new MethodNotAllowedError();

  return Response.json(publicErrorObject, {
    status: publicErrorObject.statusCode,
    headers: { Allow: allow },
  });
}

function onErrorHandler(error: unknown): Response {
  const publicErrorObject =
    error instanceof PublicError
      ? error
      : new InternalServerError({ cause: error });

  if (publicErrorObject.statusCode >= 500) {
    console.error(publicErrorObject);
  }

  return Response.json(publicErrorObject, {
    status: publicErrorObject.statusCode,
  });
}

const controller = { createRouter };

export default controller;
