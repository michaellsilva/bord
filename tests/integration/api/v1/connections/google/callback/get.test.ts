import { beforeAll, describe, expect, test } from "vitest";
import { GOOGLE_CLIENT } from "@/tests/environment";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.setGoogleState({
    accounts: {
      "ana@gmail.com": {},
      "trabalho@empresa.com": {},
      "sem-permissao@gmail.com": { grantedScope: "openid" },
      "sem-refresh@gmail.com": { omitRefreshToken: true },
      "api-desativada@gmail.com": { gmailBehavior: "api_disabled" },
    },
  });
});

async function listConnections() {
  const response = await fetch(
    `${orchestrator.webServerUrl}/api/v1/connections`,
  );
  return response.json();
}

describe("GET /api/v1/connections/google/callback", () => {
  describe("Anonymous user", () => {
    describe("Coming back from the consent screen", () => {
      test("After allowing, the account is connected", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "ana@gmail.com",
        });
        expect(flow.callback.status).toBe(303);

        expect(flow.destination.pathname).toBe("/connections");
        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_connected: "ana@gmail.com",
        });
        // O cookie da tentativa é apagado.
        expect(flow.callback.headers.getSetCookie()[0]).toMatch(
          /^bord_google_oauth=;.*Max-Age=0/,
        );

        const connections = await listConnections();

        expect(connections).toEqual([
          {
            id: connections[0].id,
            provider: "google",
            account_id: "ana@gmail.com",
            account_name: "ana@gmail.com",
            metadata: {
              scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
            },
            status: "active",
            status_message: null,
            last_synced_at: null,
            created_at: connections[0].created_at,
            updated_at: connections[0].updated_at,
          },
        ]);
      });

      test("The code is exchanged with the client secret and the PKCE verifier", async () => {
        const requests = await orchestrator.getGoogleRequests();
        const tokenRequest = requests.find(({ path }) => path === "/token");

        expect(tokenRequest?.form).toEqual({
          grant_type: "authorization_code",
          code: tokenRequest?.form.code,
          redirect_uri: `${orchestrator.webServerUrl}/api/v1/connections/google/callback`,
          code_verifier: tokenRequest?.form.code_verifier,
          client_id: GOOGLE_CLIENT.id,
          client_secret: GOOGLE_CLIENT.secret,
        });
        expect(tokenRequest?.form.code_verifier).toMatch(/^[\w-]{43}$/);
      });

      test("The tokens are stored encrypted", async () => {
        const stored = await orchestrator.query<{ credentials: string }>(
          "SELECT credentials FROM connections WHERE account_id = 'ana@gmail.com';",
        );

        expect(stored.rows[0].credentials).toMatch(
          /^v1\.[\w-]+\.[\w-]+\.[\w-]+$/,
        );
        expect(stored.rows[0].credentials).not.toMatch(/rt_|at_/);
      });

      test("A second account can be connected at the same time", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "trabalho@empresa.com",
        });

        expect(flow.destination.searchParams.get("google_connected")).toBe(
          "trabalho@empresa.com",
        );

        const connections = await listConnections();

        expect(
          connections.map(
            ({ account_name }: { account_name: string }) => account_name,
          ),
        ).toEqual(["ana@gmail.com", "trabalho@empresa.com"]);
      });

      test("Connecting the same account again keeps a single connection", async () => {
        await orchestrator.runGoogleAuthorization({
          consentAs: "ana@gmail.com",
        });

        const connections = await listConnections();

        expect(connections).toHaveLength(2);
      });
    });

    describe("Coming back without a usable authorization", () => {
      test("After denying access on the consent screen", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: null,
        });
        expect(flow.callback.status).toBe(303);

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "access_denied",
        });
      });

      test("After unchecking the Gmail permission", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "sem-permissao@gmail.com",
        });

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "missing_scope",
        });
        // O acesso parcial é devolvido ao Google.
        expect(await orchestrator.getGoogleRevokedTokens()).toHaveLength(1);
      });

      test("When Google does not return a refresh token", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "sem-refresh@gmail.com",
        });

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "no_refresh_token",
        });
      });

      test("When the Gmail API is disabled in the Cloud project", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "api-desativada@gmail.com",
        });

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "api_disabled",
        });
      });

      test("None of the failed attempts created a connection", async () => {
        const connections = await listConnections();

        expect(connections).toHaveLength(2);
      });
    });

    describe("Coming back with a forged request", () => {
      test("With a state that does not match the cookie", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "ana@gmail.com",
          tamperCallback: (url) => url.searchParams.set("state", "forjado"),
        });
        expect(flow.callback.status).toBe(303);

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "state_mismatch",
        });
      });

      test("Without the cookie of the attempt", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "ana@gmail.com",
          sendCookie: false,
        });

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "expired",
        });
      });

      test("With a code Google never issued", async () => {
        const flow = await orchestrator.runGoogleAuthorization({
          consentAs: "ana@gmail.com",
          tamperCallback: (url) => url.searchParams.set("code", "inventado"),
        });

        expect(Object.fromEntries(flow.destination.searchParams)).toEqual({
          google_error: "expired",
        });
      });
    });

    describe("Disconnecting an account", () => {
      test("The refresh token is revoked at Google", async () => {
        const connections = await listConnections();
        const revokedBefore = await orchestrator.getGoogleRevokedTokens();

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/connections/${connections[0].id}`,
          { method: "DELETE" },
        );
        expect(response.status).toBe(200);

        const revokedAfter = await orchestrator.getGoogleRevokedTokens();

        expect(revokedAfter).toHaveLength(revokedBefore.length + 1);
        expect(revokedAfter.at(-1)).toMatch(/^rt_/);
        expect(await listConnections()).toHaveLength(1);
      });
    });
  });
});
