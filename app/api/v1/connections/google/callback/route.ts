import { NextResponse, type NextRequest } from "next/server";
import controller from "@/infra/controller";
import { getRequestOrigin } from "@/infra/request-origin";
import googleAccount, {
  AUTHORIZATION_COOKIE,
  AUTHORIZATION_COOKIE_PATH,
} from "@/models/google-account";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });

/**
 * Para onde o Google devolve o navegador depois do consentimento. Como é uma
 * navegação, o resultado volta como redirecionamento para a página Conexões,
 * e não no contrato JSON do resto da API.
 */
async function getHandler(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const query = request.nextUrl.searchParams;

  const result = await googleAccount.finishAuthorization({
    origin,
    code: query.get("code"),
    state: query.get("state"),
    error: query.get("error"),
    cookie: request.cookies.get(AUTHORIZATION_COOKIE)?.value,
  });

  const destination = new URL("/connections", origin);
  if (result.ok) {
    destination.searchParams.set(
      "google_connected",
      result.connection.account_name,
    );
  } else {
    destination.searchParams.set("google_error", result.reason);
  }

  const response = NextResponse.redirect(destination, 303);
  // O cookie vale para uma tentativa só.
  response.cookies.set(AUTHORIZATION_COOKIE, "", {
    httpOnly: true,
    path: AUTHORIZATION_COOKIE_PATH,
    maxAge: 0,
  });

  return response;
}
