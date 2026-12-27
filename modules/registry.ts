import { CircleDot, Mail, Shapes, type LucideIcon } from "lucide-react";

export type BordModule = {
  id: "boards" | "github" | "gmail";
  name: string;
  description: string;
  href: string;
  icon: LucideIcon;
  /** `false` enquanto o módulo ainda não foi implementado. */
  available: boolean;
  /** O que o módulo vai fazer; aparece na página enquanto ele está em construção. */
  planned: readonly string[];
};

/**
 * Fonte única dos módulos do painel: a navegação e a página inicial são
 * montadas a partir desta lista. O detalhamento de cada um está em
 * docs/roadmap.md.
 */
export const MODULES: readonly BordModule[] = [
  {
    id: "boards",
    name: "Quadros",
    description: "Quadros livres para desenhar e colar imagens.",
    href: "/boards",
    icon: Shapes,
    available: false,
    planned: [
      "Desenho livre, formas, texto e setas em um quadro infinito",
      "Imagens com copiar e colar",
      "Salvamento automático",
    ],
  },
  {
    id: "github",
    name: "GitHub",
    description: "As issues do seu usuário, sem abrir o GitHub.",
    href: "/github",
    icon: CircleDot,
    available: false,
    planned: [
      "Issues atribuídas a você, criadas por você e que mencionam você",
      "Filtro por repositório e busca por título",
      "Sincronização automática",
    ],
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Suas caixas de entrada reunidas em uma só.",
    href: "/gmail",
    icon: Mail,
    available: false,
    planned: [
      "Várias contas em uma caixa unificada",
      "Não lidas primeiro",
      "Cada conversa abre no Gmail, na conta certa",
    ],
  },
];

export function getModule(id: BordModule["id"]): BordModule {
  const found = MODULES.find((bordModule) => bordModule.id === id);
  if (!found) throw new Error(`Módulo desconhecido: ${id}`);
  return found;
}
