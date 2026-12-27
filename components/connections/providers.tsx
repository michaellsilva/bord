import type { ReactNode } from "react";
import type { ConnectionProvider } from "@/models/connection";
import GitHubConnectForm from "./github-connect-form";
import GoogleConnect from "./google-connect";

export type ProviderInfo = {
  id: ConnectionProvider;
  name: string;
  description: string;
  /** Formulário ou botão para conectar uma conta; `null` enquanto não existe. */
  connect: ReactNode | null;
};

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: "github",
    name: "GitHub",
    description: "Issues e pull requests do seu usuário.",
    connect: <GitHubConnectForm />,
  },
  {
    id: "google",
    name: "Google",
    description: "Caixas de entrada do Gmail, só para leitura.",
    connect: <GoogleConnect />,
  },
];
