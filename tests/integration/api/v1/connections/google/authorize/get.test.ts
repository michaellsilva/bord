import { beforeAll, describe, expect, test } from "vitest";
import { GOOGLE_CLIENT, GOOGLE_SERVER_URL } from "@/tests/environment";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

function authorize(query = "") {
  return fetch(
    `${orchestrator.webServerUrl}/api/v1/connections/google/authorize${query}`,
    { redirect: "manual" },
  );
}

describe("GET /api/v1/connections/google/authorize", () => {
  describe("Anonymous user", () => {
    describe("Starting to connect an account", () => {
      test("Redirects to the Google consent screen, asking for read-only Gmail", async () => {
        const response = await authorize();
        expect(response.status).toBe(303);

        const consentUrl = new URL(response.headers.get("location") ?? "");

        expect(consentUrl.origin + consentUrl.pathname).toBe(
          `${GOOGLE_SERVER_URL}/o/oauth2/v2/auth`,
        );
        expect(Object.fromEntries(consentUrl.searchParams)).toEqual({
          client_id: GOOGLE_CLIENT.id,
          redirect_uri: `${orchestrator.webServerUrl}/api/v1/connections/google/callback`,
          response_type: "code",
          scope: "https://www.googleapis.com/auth/gmail.readonly",
          access_type: "offline",
          prompt: "consent",
          state: consentUrl.searchParams.get("state"),
          code_challenge: consentUrl.searchParams.get("code_challenge"),
          code_challenge_method: "S256",
        });
        expect(consentUrl.searchParams.get("state")).toMatch(/^[\w-]{43}$/);
        expect(consentUrl.searchParams.get("code_challenge")).toMatch(
          /^[\w-]{43}$/,
        );
      });

      test("Keeps the attempt in an HttpOnly cookie that does not expose the secrets", async () => {
        const response = await authorize();
        const consentUrl = new URL(response.headers.get("location") ?? "");
        const [cookie] = response.headers.getSetCookie();

        expect(cookie).toMatch(/^bord_google_oauth=v1\./);
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("SameSite=lax");
        expect(cookie).toContain("Path=/api/v1/connections/google");
        expect(cookie).toContain("Max-Age=600");
        expect(cookie).not.toContain(consentUrl.searchParams.get("state"));
      });

      test("Each attempt has its own state", async () => {
        const first = new URL(
          (await authorize()).headers.get("location") ?? "",
        );
        const second = new URL(
          (await authorize()).headers.get("location") ?? "",
        );

        expect(first.searchParams.get("state")).not.toBe(
          second.searchParams.get("state"),
        );
      });

      test("With a login hint, passes the account on to Google", async () => {
        const response = await authorize("?login_hint=ana%40gmail.com");
        const consentUrl = new URL(response.headers.get("location") ?? "");

        expect(consentUrl.searchParams.get("login_hint")).toBe("ana@gmail.com");
      });

      test("With a login hint that is not an e-mail, leaves it out", async () => {
        const response = await authorize("?login_hint=%3Cscript%3E");
        const consentUrl = new URL(response.headers.get("location") ?? "");

        expect(consentUrl.searchParams.has("login_hint")).toBe(false);
      });
    });
  });
});
