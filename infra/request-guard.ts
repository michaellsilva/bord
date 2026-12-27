import { ForbiddenError, type PublicError } from "@/infra/errors";

/**
 * O bord guarda dados pessoais e não tem login: só pode ser usado a partir da
 * própria máquina. Duas checagens fecham os caminhos pelo navegador:
 *
 * - `Host` precisa ser um endereço conhecido. Barra o "DNS rebinding", em que
 *   um site aponta o próprio domínio para 127.0.0.1 para ler o painel.
 * - Requisições que alteram dados precisam partir do próprio bord. Barra um
 *   site qualquer disparando ações no painel aberto em outra aba (CSRF).
 */

const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getAllowedHosts(): string[] {
  const extraHosts = (process.env.BORD_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

  return [...LOCAL_HOSTNAMES, ...extraHosts];
}

/** `localhost:3000` → `localhost`; `[::1]:3000` → `[::1]`. */
function stripPort(host: string): string {
  return host.replace(/:\d+$/, "");
}

function isAllowedHost(host: string): boolean {
  const allowedHosts = getAllowedHosts();
  return allowedHosts.includes(host) || allowedHosts.includes(stripPort(host));
}

function isSameOrigin(origin: string, host: string): boolean {
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

/** Devolve o erro que barra a requisição, ou `null` se ela pode seguir. */
function check(request: Request): PublicError | null {
  const host = (request.headers.get("host") ?? "").toLowerCase();

  if (!isAllowedHost(host)) {
    return new ForbiddenError({
      message: "Este endereço não tem permissão para acessar o bord.",
      action:
        "Acesse por http://localhost ou inclua o endereço em BORD_ALLOWED_HOSTS.",
    });
  }

  if (SAFE_METHODS.has(request.method)) return null;

  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  // Navegadores sempre mandam `Origin` em requisições que alteram dados vindas
  // de outro site. Clientes sem navegador (curl, testes) não mandam nenhum.
  const comesFromBord =
    origin !== null
      ? isSameOrigin(origin, host)
      : fetchSite === null ||
        fetchSite === "same-origin" ||
        fetchSite === "none";

  if (!comesFromBord) {
    return new ForbiddenError({
      message: "Esta requisição não partiu do bord.",
      action: "Faça a ação pela própria interface do bord.",
    });
  }

  return null;
}

const requestGuard = { check };

export default requestGuard;
