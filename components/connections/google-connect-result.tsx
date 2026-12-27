"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { fetchJson } from "@/lib/api-client";
import type { Connection } from "@/models/connection";
import type { GoogleConnectFailure } from "@/models/google-account";
import { CONNECTIONS_ENDPOINT } from "./endpoints";

const FAILURE_MESSAGES: Record<GoogleConnectFailure, string> = {
  not_configured: "As credenciais do Google ainda não foram configuradas.",
  access_denied:
    "A autorização foi cancelada no Google. Nenhuma conta foi conectada.",
  expired: "A tentativa de conexão expirou. Tente conectar de novo.",
  state_mismatch:
    "A resposta do Google não corresponde a uma tentativa feita neste navegador. Tente conectar de novo.",
  no_refresh_token:
    "O Google não devolveu a autorização permanente. Remova o acesso do app em myaccount.google.com/permissions e conecte de novo.",
  missing_scope:
    "A permissão de leitura do Gmail não foi concedida. Conecte de novo e mantenha a permissão marcada.",
  api_disabled:
    "A API do Gmail não está ativada no seu projeto do Google Cloud. Ative a Gmail API no console (passo 1 de docs/google-credentials.md), espere alguns minutos e conecte de novo.",
  refused:
    "O Google recusou o acesso ao Gmail desta conta. Tente de novo; se continuar, confira se a conta tem permissão para usar a API do Gmail.",
  invalid_client:
    "O Google recusou as credenciais do app. Confira o GOOGLE_CLIENT_ID e o GOOGLE_CLIENT_SECRET no .env.local.",
  unavailable:
    "Não foi possível falar com o Google. Verifique sua conexão e tente de novo.",
};

/**
 * Mostra o resultado de uma tentativa de conectar o Google. O bord volta do
 * consentimento com o resultado na URL; depois de lido, ele sai de lá, para
 * não reaparecer ao recarregar a página.
 */
export default function GoogleConnectResult() {
  const searchParams = useSearchParams();
  const [result] = useState(() => ({
    connected: searchParams.get("google_connected"),
    error: searchParams.get("google_error"),
  }));

  useEffect(() => {
    if (result.connected || result.error) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [result]);

  // A URL pode ser montada por qualquer um: o aviso de sucesso só aparece se a
  // conta estiver mesmo entre as conexões.
  const { data: connections } = useSWR<Connection[]>(
    result.connected ? CONNECTIONS_ENDPOINT : null,
    fetchJson,
  );
  const isConnected =
    connections?.some(
      ({ provider, account_name }) =>
        provider === "google" && account_name === result.connected,
    ) ?? false;

  if (result.connected) {
    if (!isConnected) return null;

    return (
      <p
        role="status"
        className="max-w-3xl rounded-lg bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
      >
        Conta <span translate="no">{result.connected}</span> conectada.
      </p>
    );
  }

  if (result.error) {
    return (
      <p
        role="alert"
        className="max-w-3xl rounded-lg bg-red-500/10 px-4 py-3 text-sm text-pretty text-red-700 dark:text-red-300"
      >
        {FAILURE_MESSAGES[result.error as GoogleConnectFailure] ??
          "Não foi possível conectar a conta do Google."}
      </p>
    );
  }

  return null;
}
