import { Activity, House, Plug } from "lucide-react";
import Link from "next/link";
import GlobalSearch from "@/components/search/global-search";
import { MODULES } from "@/modules/registry";
import NavLink from "./nav-link";

const ICON_CLASS_NAME = "size-4 shrink-0";

/**
 * Navegação do painel: barra no topo em telas pequenas, coluna lateral a
 * partir de `md`.
 */
export default function PanelNav() {
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-zinc-200 px-4 py-2 md:w-56 md:flex-col md:items-stretch md:gap-6 md:border-r md:border-b-0 md:px-3 md:py-5 dark:border-zinc-800">
      <Link
        href="/"
        translate="no"
        className="shrink-0 rounded-md px-3 py-1 text-xl font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        bord
      </Link>

      <GlobalSearch />

      <nav
        aria-label="Principal"
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto md:flex-col md:overflow-visible"
      >
        <NavLink href="/">
          <House aria-hidden="true" className={ICON_CLASS_NAME} />
          Início
        </NavLink>

        {MODULES.map((bordModule) => (
          <NavLink key={bordModule.id} href={bordModule.href}>
            <bordModule.icon aria-hidden="true" className={ICON_CLASS_NAME} />
            {bordModule.name}
          </NavLink>
        ))}

        <div className="flex gap-1 md:mt-auto md:flex-col">
          <NavLink href="/connections">
            <Plug aria-hidden="true" className={ICON_CLASS_NAME} />
            Conexões
          </NavLink>
          <NavLink href="/status">
            <Activity aria-hidden="true" className={ICON_CLASS_NAME} />
            Status
          </NavLink>
        </div>
      </nav>
    </header>
  );
}
