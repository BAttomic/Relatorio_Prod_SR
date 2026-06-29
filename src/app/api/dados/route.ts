// GET /api/dados
// FONTE DE DADOS do app: lê todos os PDFs da pasta de relatórios, faz o parsing
// no servidor (Node + pdf.js) e devolve os relatórios já conferidos.
// Usa cache em memória por (caminho + data de modificação) para não reprocessar
// arquivos inalterados.
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getRelatoriosDir } from "@/lib/server/relatoriosDir";
import { parsePdfNode } from "@/lib/server/parsePdfNode";
import {
  conferirNomeComPeriodo,
  competenciaDoPeriodo,
  rotuloCompetencia,
  ehPeriodoConsolidado,
} from "@/lib/competencia";
import type { RelatorioImportado } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = new Map<string, RelatorioImportado>();

function chaveData(periodoDe: string): number {
  const m = periodoDe.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return parseInt(m[3] + m[2] + m[1], 10); // aaaammdd
}

export async function GET() {
  const dir = getRelatoriosDir();

  if (!fs.existsSync(dir)) {
    return NextResponse.json({ dir, existe: false, relatorios: [] });
  }

  const nomes = fs
    .readdirSync(dir)
    .filter((n) => n.toLowerCase().endsWith(".pdf"));

  const relatorios: RelatorioImportado[] = [];

  for (const nome of nomes) {
    const caminho = path.join(dir, nome);
    const stat = fs.statSync(caminho);
    const chaveCache = `${caminho}:${stat.mtimeMs}`;

    let rel = cache.get(chaveCache);
    if (!rel) {
      try {
        const buffer = fs.readFileSync(caminho);
        const r = await parsePdfNode(buffer);
        // Mapa consolidado (anual/multi-mês): não conta e é removido da pasta.
        if (ehPeriodoConsolidado(r.periodoDe, r.periodoAte)) {
          try {
            fs.unlinkSync(caminho);
          } catch {
            // se não conseguir remover, apenas ignora na listagem
          }
          continue;
        }
        const conf = conferirNomeComPeriodo(nome, r.periodoDe);
        const comp = competenciaDoPeriodo(r.periodoDe);
        rel = {
          id: nome,
          nomeArquivo: nome,
          titulo: r.titulo,
          periodoDe: r.periodoDe,
          periodoAte: r.periodoAte,
          itens: r.itens,
          totalImpresso: r.totalImpresso,
          totalCalculado: r.totalCalculado,
          conferido: r.conferido,
          competencia: comp ? rotuloCompetencia(comp) : undefined,
          nomeConferido: conf.comparavel ? conf.ok : undefined,
          avisos: [...r.avisos, ...(conf.comparavel && !conf.ok ? [conf.mensagem] : [])],
          importadoEm: stat.mtime.toISOString(),
        };
        cache.set(chaveCache, rel);
      } catch (e: any) {
        rel = {
          id: nome,
          nomeArquivo: nome,
          titulo: "",
          periodoDe: "",
          periodoAte: "",
          itens: [],
          totalImpresso: null,
          totalCalculado: 0,
          conferido: false,
          avisos: ["Falha ao ler o PDF: " + (e?.message ?? String(e))],
          importadoEm: stat.mtime.toISOString(),
        };
      }
    }
    relatorios.push(rel);
  }

  // Ordena por período (mais antigo -> mais novo).
  relatorios.sort((a, b) => chaveData(a.periodoDe) - chaveData(b.periodoDe));

  return NextResponse.json({ dir, existe: true, relatorios });
}
