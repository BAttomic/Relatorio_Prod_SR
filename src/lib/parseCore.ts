// ============================================================================
// Núcleo de parsing — PURO (sem pdf.js, sem DOM, sem Node).
// Recebe os fragmentos de texto já extraídos (com coordenadas) e devolve os
// itens de produção + conferência por checksum do total impresso.
// Reutilizado pelo adaptador de servidor (Node + pdf.js legacy).
// ============================================================================

import type { ItemProducao, ResultadoParse } from "./types";

/** Fragmento de texto posicionado (1 item do getTextContent do pdf.js). */
export interface ItemTexto {
  str: string;
  x: number;
  y: number;
}

const RE_DATA = /\b(\d{2}\/\d{2}\/\d{4})\b/g;

/** Agrupa fragmentos de uma página em linhas, pela coordenada Y. */
function agruparEmLinhas(itens: ItemTexto[]): ItemTexto[][] {
  const TOL_Y = 3;
  const linhas: { y: number; itens: ItemTexto[] }[] = [];
  for (const it of itens) {
    if (it.str.trim() === "") continue;
    const linha = linhas.find((l) => Math.abs(l.y - it.y) <= TOL_Y);
    if (linha) linha.itens.push(it);
    else linhas.push({ y: it.y, itens: [it] });
  }
  linhas.sort((a, b) => b.y - a.y); // cima -> baixo
  for (const l of linhas) l.itens.sort((a, b) => a.x - b.x); // esq -> dir
  return linhas.map((l) => l.itens);
}

/**
 * Monta o resultado a partir das páginas (cada página = lista de fragmentos).
 */
export function montarResultado(paginas: ItemTexto[][]): ResultadoParse {
  const itens: ItemProducao[] = [];
  const avisos: string[] = [];
  const codsVistos = new Set<string>();

  let titulo = "";
  let periodoDe = "";
  let periodoAte = "";
  let totalImpresso: number | null = null;

  for (const pagina of paginas) {
    const linhas = agruparEmLinhas(pagina);
    for (const linhaItens of linhas) {
      const texto = linhaItens
        .map((i) => i.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!texto) continue;

      if (!titulo && /MAPA DE PRODU[ÇC][ÃA]O/i.test(texto)) {
        titulo = "MAPA DE PRODUÇÃO POR DATA";
        continue;
      }
      if (/^De:/i.test(texto)) {
        const datas = texto.match(RE_DATA);
        if (datas && datas.length >= 2) {
          periodoDe = datas[0];
          periodoAte = datas[1];
        }
        continue;
      }
      if (/TOTAL\s+PRODUZIDO/i.test(texto)) {
        const m = texto.match(/(\d[\d.\s]*)\s*$/);
        if (m) {
          const num = parseInt(m[1].replace(/[.\s]/g, ""), 10);
          if (!Number.isNaN(num)) totalImpresso = num;
        }
        continue;
      }

      const tokens = texto.split(" ");
      const primeiro = tokens[0];
      const ultimo = tokens[tokens.length - 1];
      if (
        /^\d{3,5}$/.test(primeiro) &&
        /^\d+$/.test(ultimo) &&
        tokens.length >= 3
      ) {
        const cod = primeiro;
        const producao = parseInt(ultimo, 10);
        const produto = tokens.slice(1, -1).join(" ").trim();
        if (codsVistos.has(cod)) {
          avisos.push(`Código duplicado: ${cod} (${produto}).`);
        }
        codsVistos.add(cod);
        itens.push({ cod, produto, producao });
      }
    }
  }

  const totalCalculado = itens.reduce((s, i) => s + i.producao, 0);
  const conferido = totalImpresso !== null && totalCalculado === totalImpresso;

  if (titulo === "") titulo = "MAPA DE PRODUÇÃO POR DATA";
  if (itens.length === 0) {
    avisos.push("Nenhuma linha de produto reconhecida.");
  }
  if (totalImpresso === null) {
    avisos.push('Linha "TOTAL PRODUZIDO NO PERÍODO" não encontrada.');
  } else if (!conferido) {
    avisos.push(
      `Conferência FALHOU: soma lida (${totalCalculado}) ≠ total impresso (${totalImpresso}).`
    );
  }

  return {
    titulo,
    periodoDe,
    periodoAte,
    itens,
    totalImpresso,
    totalCalculado,
    conferido,
    avisos,
  };
}
