import type { ReactNode } from "react";

/** Margens padrão das páginas do painel. Páginas de tela cheia não usam. */
export default function PageContainer({ children }: { children: ReactNode }) {
  return <div className="px-6 py-8 md:px-10 md:py-10">{children}</div>;
}
