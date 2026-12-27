import type { NextRequest } from "next/server";
import requestGuard from "@/infra/request-guard";

/** Barra o que não vem da própria máquina antes de chegar a qualquer rota. */
export function proxy(request: NextRequest) {
  const error = requestGuard.check(request);

  if (error) {
    return Response.json(error.toJSON(), { status: error.statusCode });
  }
}

export const config = {
  // Arquivos estáticos não têm dado pessoal e não precisam da checagem.
  matcher: ["/((?!_next/static|_next/image|excalidraw/|favicon.ico).*)"],
};
