"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

const CLASS_NAME =
  "flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-200/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current aria-[current=page]:bg-zinc-200/80 aria-[current=page]:font-medium aria-[current=page]:text-foreground dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:aria-[current=page]:bg-zinc-800";

type NavLinkProps = {
  href: string;
  children: ReactNode;
};

/** Link da navegação que se marca como atual conforme a rota. */
export default function NavLink(props: NavLinkProps) {
  // `usePathname` suspende no prerender de rotas com parâmetro dinâmico; o
  // fallback mantém o link no HTML estático, só sem a marcação de atual.
  return (
    <Suspense fallback={<NavLinkView {...props} isCurrent={false} />}>
      <CurrentAwareNavLink {...props} />
    </Suspense>
  );
}

function CurrentAwareNavLink(props: NavLinkProps) {
  const pathname = usePathname();
  const isCurrent =
    props.href === "/"
      ? pathname === "/"
      : pathname === props.href || pathname.startsWith(`${props.href}/`);

  return <NavLinkView {...props} isCurrent={isCurrent} />;
}

function NavLinkView({
  href,
  children,
  isCurrent,
}: NavLinkProps & { isCurrent: boolean }) {
  return (
    <Link
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className={CLASS_NAME}
    >
      {children}
    </Link>
  );
}
