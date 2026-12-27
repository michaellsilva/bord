/**
 * Origem pela qual o navegador chegou ao bord (`http://localhost:3000`). O
 * `Host` já passou pela checagem do `proxy.ts`.
 */
export function getRequestOrigin(request: Request): string {
  const protocol =
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
    new URL(request.url).protocol.replace(":", "");

  return `${protocol}://${request.headers.get("host")}`;
}
