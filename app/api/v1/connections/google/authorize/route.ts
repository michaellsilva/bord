import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod";
import controller from "@/infra/controller";
import { getRequestOrigin } from "@/infra/request-origin";
import googleAccount, {
  AUTHORIZATION_COOKIE,
  AUTHORIZATION_COOKIE_PATH,
  AUTHORIZATION_MAX_AGE_SECONDS,
} from "@/models/google-account";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

/**
 * Primeiro passo para conectar uma conta do Google. É aberto pelo navegador
 * (um link, não um `fetch`): responde com um redirecionamento para a tela de
 * consentimento e não altera nada no bord.
 */
async function getHandler(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const loginHint = z
    .email()
    .max(254)
    .safeParse(request.nextUrl.searchParams.get("login_hint"));

  const authorization = googleAccount.startAuthorization({
    origin,
    loginHint: loginHint.success ? loginHint.data : undefined,
  });

  if (!authorization) {
    return NextResponse.redirect(
      `${origin}/connections?google_error=not_configured`,
      303,
    );
  }

  const response = NextResponse.redirect(authorization.url, 303);
  response.cookies.set(AUTHORIZATION_COOKIE, authorization.cookie, {
    httpOnly: true,
    // `lax` deixa o cookie voltar quando o Google redireciona para o bord.
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: AUTHORIZATION_COOKIE_PATH,
    maxAge: AUTHORIZATION_MAX_AGE_SECONDS,
  });

  return response;
}
