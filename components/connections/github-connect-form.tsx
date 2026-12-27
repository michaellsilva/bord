"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useSWRConfig } from "swr";
import { buttonStyles } from "@/components/ui/button-styles";
import { ApiError, sendJson } from "@/lib/api-client";
import type { Connection } from "@/models/connection";
import { CONNECTIONS_ENDPOINT, GITHUB_CONNECTIONS_ENDPOINT } from "./endpoints";

const LINK_STYLES =
  "rounded-sm underline decoration-zinc-400 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

export default function GitHubConnectForm() {
  const { mutate } = useSWRConfig();
  const [token, setToken] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [connectedAccount, setConnectedAccount] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setIsConnecting(true);
    setError(null);
    setConnectedAccount(null);

    try {
      const connection = await sendJson<Connection>(
        GITHUB_CONNECTIONS_ENDPOINT,
        "POST",
        { token },
      );
      setToken("");
      setConnectedAccount(connection.account_name);
      await mutate(CONNECTIONS_ENDPOINT);
    } catch (caughtError) {
      setError(caughtError as ApiError);
      inputRef.current?.focus();
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium">
          Token de acesso pessoal
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            id={inputId}
            name="token"
            type="password"
            autoComplete="off"
            spellCheck={false}
            required
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="ghp_… ou github_pat_…"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="min-w-0 flex-1 basis-64 rounded-md border border-zinc-300 bg-background px-2.5 py-1.5 font-mono text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current md:text-sm dark:border-zinc-700"
          />
          <button
            type="submit"
            disabled={isConnecting}
            className={buttonStyles("primary")}
          >
            {isConnecting ? "Conectando…" : "Conectar"}
          </button>
        </div>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-sm text-red-600 dark:text-red-400"
        >
          {error.message} {error.action}
        </p>
      ) : null}

      <p
        role="status"
        aria-live="polite"
        className="text-sm text-emerald-700 empty:hidden dark:text-emerald-400"
      >
        {connectedAccount ? (
          <>
            Conta <span translate="no">{connectedAccount}</span> conectada.
          </>
        ) : null}
      </p>

      <details className="text-sm text-zinc-600 dark:text-zinc-400">
        <summary className="cursor-pointer rounded-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
          Como criar o token
        </summary>
        <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-pretty">
          <li>
            Abra{" "}
            <a
              href="https://github.com/settings/tokens"
              target="_blank"
              rel="noreferrer"
              className={LINK_STYLES}
            >
              github.com/settings/tokens
            </a>{" "}
            (Settings, Developer settings, Personal access tokens).
          </li>
          <li>
            <strong className="font-medium text-foreground">
              Token clássico
            </strong>
            : vale para todos os repositórios e organizações que você acessa.
            Marque o escopo <code>repo</code> para incluir os repositórios
            privados; sem nenhum escopo, só os públicos aparecem.
          </li>
          <li>
            <strong className="font-medium text-foreground">
              Token de granularidade fina
            </strong>
            : só leitura, mas vale para um dono (você ou uma organização) por
            token. Escolha “All repositories” e, em permissões de repositório,
            “Issues” e “Pull requests” como “Read-only”.
          </li>
          <li>
            Defina uma validade, gere o token, copie e cole no campo acima. O
            bord só lê: nunca cria nem altera nada no GitHub.
          </li>
        </ol>
      </details>
    </form>
  );
}
