import type { Metadata } from "next";
import { Suspense } from "react";
import ConnectionManager from "@/components/connections/connection-manager";
import GoogleConnectResult from "@/components/connections/google-connect-result";
import PageContainer from "@/components/panel/page-container";

export const metadata: Metadata = { title: "Conexões" };

export default function ConnectionsPage() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">Conexões</h1>
          <p className="max-w-2xl text-pretty text-zinc-600 dark:text-zinc-400">
            Contas que o bord pode ler. Os acessos ficam criptografados neste
            computador e nunca voltam para o navegador.
          </p>
        </header>

        {/* O resultado da conexão com o Google chega pela URL. */}
        <Suspense fallback={null}>
          <GoogleConnectResult />
        </Suspense>

        <ConnectionManager />
      </div>
    </PageContainer>
  );
}
