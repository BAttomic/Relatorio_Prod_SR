// Família de um produto (o tipo de ferramenta), a mesma regra nos Relatórios e
// na Apresentação. Os tamanhos/modelos viram variações dentro da família.

/**
 * Família pelo nome do produto: a 1ª palavra, com três ajustes —
 * - a linha "VILA" na frente é ignorada ("VILA TORQUES ARMADOR 12''" → "TORQUES");
 * - MACHADINHO e MACHADINHA ficam juntos ("MACHADINHA/O");
 * - "PE DE CABRA" fica por extenso ("PÉ DE CABRA").
 */
export function familiaDoProduto(nome: string): string {
  const toks = nome.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const t = toks[0] === "VILA" && toks.length > 1 ? toks.slice(1) : toks;
  const w = t[0] ?? "—";
  if (w.startsWith("MACHADINH")) return "MACHADINHA/O";
  if (w === "PE" && t[1] === "DE" && t[2] === "CABRA") return "PÉ DE CABRA";
  return w;
}
