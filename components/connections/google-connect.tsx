"use client";

import useSWR from "swr";
import { buttonStyles } from "@/components/ui/button-styles";
import { ApiError, fetchJson } from "@/lib/api-client";
import { GOOGLE_AUTHORIZE_URL, GOOGLE_CONNECTIONS_ENDPOINT } from "./endpoints";

type GoogleSetup = { configured: boolean; redirect_uri: string };

export default function GoogleConnect() {
  const { data: setup, error } = useSWR<GoogleSetup, ApiError>(
    GOOGLE_CONNECTIONS_ENDPOINT,
    fetchJson,
  );

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error.message} {error.action}
      </p>
    );
  }

  if (!setup) {
    return (
      <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
        Carregando…
      </p>
    );
  }

  if (!setup.configured) {
    return (
      <div className="flex flex-col gap-3 rounded-lg bg-amber-500/10 px-4 py-3 text-sm text-pretty">
        <p className="font-medium">
          Falta configurar as credenciais do Google.
        </p>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-zinc-700 dark:text-zinc-300">
          <li>
            Crie um cliente OAuth do tipo “Web application” no Google Cloud,
            seguindo o passo a passo em <code>docs/google-credentials.md</code>.
          </li>
          <li>
            Cadastre este endereço em “Authorized redirect URIs”:
            <code
              translate="no"
              className="mt-1 block rounded-md bg-background px-2 py-1 break-all select-all"
            >
              {setup.redirect_uri}
            </code>
          </li>
          <li>
            Coloque <code>GOOGLE_CLIENT_ID</code> e{" "}
            <code>GOOGLE_CLIENT_SECRET</code> no arquivo <code>.env.local</code>{" "}
            e reinicie o <code>npm run dev</code>.
          </li>
        </ol>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {/* Navegação de verdade: o bord redireciona para o Google. */}
      <a href={GOOGLE_AUTHORIZE_URL} className={buttonStyles("primary")}>
        Conectar conta do Google
      </a>
      <p className="text-sm text-pretty text-zinc-600 dark:text-zinc-400">
        Você vai ao Google autorizar a leitura do Gmail e volta para cá. Repita
        para cada conta. O bord só lê: não envia, não apaga e não marca nada.
      </p>
    </div>
  );
}
