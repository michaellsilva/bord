import PanelNav from "@/components/panel/panel-nav";

export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <a
        href="#conteudo"
        className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-10 focus-visible:rounded-md focus-visible:bg-foreground focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm focus-visible:text-background"
      >
        Pular para o conteúdo
      </a>

      <PanelNav />

      <main
        id="conteudo"
        className="min-w-0 flex-1 px-6 py-8 md:px-10 md:py-10"
      >
        {children}
      </main>
    </div>
  );
}
