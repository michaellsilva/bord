import PanelNav from "@/components/panel/panel-nav";

export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <a
        href="#conteudo"
        className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-10 focus-visible:rounded-md focus-visible:bg-foreground focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm focus-visible:text-background"
      >
        Pular para o conteúdo
      </a>

      <PanelNav />

      {/* `relative`: os textos só para leitor de tela (posição absoluta) rolam
          junto com o conteúdo, em vez de esticar a página por fora. */}
      <main
        id="conteudo"
        className="relative min-h-0 min-w-0 flex-1 overflow-y-auto"
      >
        {children}
      </main>
    </div>
  );
}
