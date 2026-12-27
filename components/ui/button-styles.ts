const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60";

const VARIANTS = {
  primary: "bg-foreground px-3.5 py-2 text-background hover:opacity-90",
  secondary:
    "border border-zinc-300 px-3 py-1.5 hover:bg-zinc-200/60 dark:border-zinc-700 dark:hover:bg-zinc-800/60",
  danger: "bg-red-600 px-3 py-1.5 text-white hover:bg-red-700",
  ghost:
    "px-2 py-1 text-zinc-600 hover:bg-zinc-200/60 hover:text-foreground dark:text-zinc-400 dark:hover:bg-zinc-800/60",
  icon: "size-8 text-zinc-500 hover:bg-zinc-200/60 hover:text-foreground dark:text-zinc-400 dark:hover:bg-zinc-800/60",
} as const;

/** Classes dos botões do painel, para `<button>` e para links com cara de botão. */
export function buttonStyles(variant: keyof typeof VARIANTS): string {
  return `${BASE} ${VARIANTS[variant]}`;
}
