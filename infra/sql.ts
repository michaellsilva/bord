/**
 * Padrão de `ILIKE` para "contém este texto", com os curingas do próprio texto
 * escapados: quem busca `100%` procura o sinal de porcentagem.
 */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}
