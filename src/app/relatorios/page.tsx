"use client";

// Tela Relatórios (`/relatorios`): escolhe 1 mês ou o consolidado de vários,
// com cards, produção por grupo e por supervisor, top produtos (com o grupo e o
// supervisor de cada item), comparativos entre meses e
// exportação (CSV / impressão A4).

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { criarDimensao, type Dimensao } from "@/lib/dimensoes";
import { EmptyState } from "@/components/ui";
import { formatNumero, formatPercent } from "@/lib/format";
import { nomeMes, nomeMesAbrev, competenciaPorExtenso } from "@/lib/competencia";
import type { RelatorioImportado } from "@/lib/types";

const SEM = "__sem__";

interface MesInfo { comp: string; mes: number; ano: number; rel: RelatorioImportado; }
interface LinhaProduto { cod: string; produto: string; supKey: string; porMes: number[]; total: number; }

function compDe(mes: number, ano: number) {
  return `${String(mes).padStart(2, "0")}/${ano}`;
}
function porSupDoRel(rel: RelatorioImportado, mapa: Record<string, string>) {
  const m = new Map<string, number>();
  for (const it of rel.itens) {
    const k = mapa[it.cod] ?? SEM;
    m.set(k, (m.get(k) ?? 0) + it.producao);
  }
  return m;
}
/** Produção por chave (grupo ou supervisor) em cada mês, total e chaves (maior primeiro, SEM por último). */
function agregarDim(meses: MesInfo[], mapa: Record<string, string>) {
  const porMes = meses.map((mi) => ({
    info: mi,
    porSup: porSupDoRel(mi.rel, mapa),
    total: mi.rel.itens.reduce((s, i) => s + i.producao, 0),
  }));
  const totalPorSup = new Map<string, number>();
  for (const pm of porMes)
    for (const [k, v] of pm.porSup)
      totalPorSup.set(k, (totalPorSup.get(k) ?? 0) + v);
  const chaves = Array.from(totalPorSup.keys()).filter((k) => (totalPorSup.get(k) ?? 0) > 0);
  chaves.sort((a, b) => {
    if (a === SEM) return 1; if (b === SEM) return -1;
    return (totalPorSup.get(b) ?? 0) - (totalPorSup.get(a) ?? 0);
  });
  return { porMes, totalPorSup, chaves };
}

/** Uma dimensão (grupo ou supervisor) com a produção do período agregada nela. */
type Visao = { d: Dimensao } & ReturnType<typeof agregarDim>;

function fmtK(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (n >= 10_000) return `${Math.round(n / 1_000)}k`;
  return formatNumero(n);
}
/** Família do produto: usa o cadastro; sem ele, cai na 1ª palavra do nome. */
function primeiraPalavra(nome: string): string {
  return nome.trim().split(/\s+/)[0] || "—";
}

const IcoDownload = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);
const IcoPrint = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
  </svg>
);
const IcoWarn = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);
const IcoPresent = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
  </svg>
);

export default function RelatoriosPage() {
  const { relatorios, supervisores, mapa, grupos, mapaGrupos, familias, carregado } = useStore();
  // Dimensões mostradas lado a lado: grupo e supervisor (só as que têm cadastro).
  const dims = useMemo<Dimensao[]>(() => [
    ...(grupos.length > 0 ? [criarDimensao("grupo", grupos, mapaGrupos, "#ef4444")] : []),
    ...(supervisores.length > 0 ? [criarDimensao("supervisor", supervisores, mapa, "#ef4444")] : []),
  ], [grupos, mapaGrupos, supervisores, mapa]);

  const mesesDisponiveis = useMemo<MesInfo[]>(() => {
    const arr: MesInfo[] = [];
    for (const rel of relatorios) {
      const m = rel.periodoDe.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!m) continue;
      arr.push({ comp: compDe(parseInt(m[2], 10), parseInt(m[3], 10)), mes: parseInt(m[2], 10), ano: parseInt(m[3], 10), rel });
    }
    arr.sort((a, b) => a.ano - b.ano || a.mes - b.mes);
    return arr;
  }, [relatorios]);

  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [buscaProd, setBuscaProd] = useState("");
  // Filtro da análise por produto em cada dimensão (id da dimensão -> chave; ausente = todos).
  const [filtrosProd, setFiltrosProd] = useState<Record<string, string>>({});
  const [consistenciaFiltro, setConsistenciaFiltro] = useState<string>("todos");
  const [ordemProd, setOrdemProd] = useState<"total" | "cod" | "nome">("total");
  const inicializado = useRef(false);

  useEffect(() => {
    if (!inicializado.current && mesesDisponiveis.length > 0) {
      // Padrão: os últimos 12 meses (mais limpo que abrir com tudo).
      setSelecionados(new Set(mesesDisponiveis.slice(-12).map((m) => m.comp)));
      inicializado.current = true;
    }
  }, [mesesDisponiveis]);

  const anosPresentes = useMemo(
    () => Array.from(new Set(mesesDisponiveis.map((m) => m.ano))).sort(),
    [mesesDisponiveis]
  );

  function aplicarAtalho(qtd: "ultimo" | "3" | "6" | "12" | "ano" | "todos") {
    if (mesesDisponiveis.length === 0) return;
    if (qtd === "todos") { setSelecionados(new Set(mesesDisponiveis.map((m) => m.comp))); return; }
    if (qtd === "ano") {
      const anoAtual = mesesDisponiveis[mesesDisponiveis.length - 1].ano;
      setSelecionados(new Set(mesesDisponiveis.filter((m) => m.ano === anoAtual).map((m) => m.comp)));
      return;
    }
    const n = qtd === "ultimo" ? 1 : parseInt(qtd);
    setSelecionados(new Set(mesesDisponiveis.slice(-n).map((m) => m.comp)));
  }

  function toggleMes(comp: string) {
    setSelecionados((prev) => {
      const n = new Set(prev);
      if (n.has(comp)) n.delete(comp); else n.add(comp);
      return n;
    });
  }

  const mesesSel = useMemo(
    () => mesesDisponiveis.filter((m) => selecionados.has(m.comp)),
    [mesesDisponiveis, selecionados]
  );

  const calc = useMemo(() => {
    const { porMes, totalPorSup, chaves } = agregarDim(mesesSel, mapa);
    const totalGeral = Array.from(totalPorSup.values()).reduce((s, v) => s + v, 0);
    const prodMap = new Map<string, LinhaProduto>();
    mesesSel.forEach((mi, idx) => {
      for (const it of mi.rel.itens) {
        let e = prodMap.get(it.cod);
        if (!e) { e = { cod: it.cod, produto: it.produto, supKey: mapa[it.cod] ?? SEM, porMes: Array(mesesSel.length).fill(0), total: 0 }; prodMap.set(it.cod, e); }
        e.produto = it.produto; e.supKey = mapa[it.cod] ?? SEM;
        e.porMes[idx] += it.producao; e.total += it.producao;
      }
    });
    const produtos = Array.from(prodMap.values()).sort((a, b) => b.total - a.total);
    const topProdutos = produtos.slice(0, 10);
    const totais = porMes.map((pm) => pm.total);
    const n = totais.length;
    const mediaMensal = n > 0 ? Math.round(totalGeral / n) : 0;
    const melhorMesIdx = n > 0 ? totais.indexOf(Math.max(...totais)) : -1;
    let slope = 0;
    if (n >= 2) {
      const xMed = (n - 1) / 2;
      const num = totais.reduce((s, v, i) => s + (i - xMed) * (v - mediaMensal), 0);
      const den = totais.reduce((s, _, i) => s + (i - xMed) ** 2, 0);
      slope = den !== 0 ? num / den : 0;
    }
    const variacaoPeriodo = n >= 2 && totais[0] > 0 ? (totais[n - 1] - totais[0]) / totais[0] : 0;
    let acum = 0, paretoCount = 0;
    for (const p of produtos) { acum += p.total; paretoCount++; if (totalGeral > 0 && acum / totalGeral >= 0.8) break; }
    let cv = 0;
    if (n >= 2 && mediaMensal > 0) {
      const variancia = totais.reduce((s, v) => s + (v - mediaMensal) ** 2, 0) / n;
      cv = Math.sqrt(variancia) / mediaMensal;
    }
    return { porMes, totalPorSup, totalGeral, chaves, produtos, topProdutos, melhorMesIdx, mediaMensal, slope, variacaoPeriodo, paretoCount, cv };
  }, [mesesSel, mapa]);

  // Produção do período agregada em cada dimensão (grupo, supervisor).
  const visoes = useMemo<Visao[]>(() => dims.map((d) => ({ d, ...agregarDim(mesesSel, d.mapa) })), [dims, mesesSel]);

  // Produção agregada por família (cadastro do config; fallback = 1ª palavra).
  const porFamilia = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of calc.produtos) {
      const fam = familias[p.cod]?.trim() || primeiraPalavra(p.produto);
      m.set(fam, (m.get(fam) ?? 0) + p.total);
    }
    return Array.from(m, ([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total);
  }, [calc.produtos, familias]);

  // Sazonalidade: média de produção por mês-calendário (jan..dez) no período.
  const sazonalidade = useMemo(() => {
    const acc = Array.from({ length: 12 }, () => ({ soma: 0, n: 0 }));
    for (const pm of calc.porMes) { const i = pm.info.mes - 1; acc[i].soma += pm.total; acc[i].n++; }
    return acc.map((a, i) => ({ mes: i + 1, media: a.n ? Math.round(a.soma / a.n) : 0, n: a.n }));
  }, [calc.porMes]);

  // Heatmap mês × ano: total de cada par (ano, mês) presente na seleção.
  const heatmap = useMemo(() => {
    const anos = Array.from(new Set(calc.porMes.map((p) => p.info.ano))).sort();
    const celulas = new Map<string, number>();
    let max = 0;
    for (const pm of calc.porMes) {
      celulas.set(`${pm.info.ano}-${pm.info.mes}`, pm.total);
      if (pm.total > max) max = pm.total;
    }
    return { anos, celulas, max };
  }, [calc.porMes]);

  const produtosOrdenados = useMemo(() => {
    let base = calc.produtos.filter((p) => dims.every((d) => {
      const f = filtrosProd[d.id];
      return !f || f === "todos" || d.chave(p.cod) === f;
    }));

    if (consistenciaFiltro !== "todos" && mesesSel.length >= 2) {
      base = base.filter((p) => {
        const vals = p.porMes;
        const n = vals.length;
        if (n < 2) return false;
        const media = vals.reduce((s, v) => s + v, 0) / n;
        const cv = media > 0
          ? Math.sqrt(vals.reduce((s, v) => s + (v - media) ** 2, 0) / n) / media
          : 0;
        const cat = cv < 0.1 ? "estavel" : cv < 0.2 ? "moderado" : "variavel";
        return cat === consistenciaFiltro;
      });
    }

    if (ordemProd === "total") return base;
    if (ordemProd === "cod")   return [...base].sort((a, b) => a.cod.localeCompare(b.cod));
    return [...base].sort((a, b) => a.produto.localeCompare(b.produto, "pt-BR"));
  }, [calc.produtos, dims, filtrosProd, consistenciaFiltro, ordemProd, mesesSel]);

  function exportarCSV() {
    const cab = ["Codigo", "Produto", ...dims.map((d) => d.rot.Singular), ...mesesSel.map((m) => `${nomeMesAbrev(m.mes)}/${m.ano}`), "Total"];
    const linhas = [cab];
    for (const p of calc.produtos)
      linhas.push([p.cod, p.produto, ...dims.map((d) => d.nome(d.chave(p.cod))), ...p.porMes.map(String), String(p.total)]);
    const csv = linhas.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "relatorio_producao.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  if (carregado && mesesDisponiveis.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-slate-900 mb-4">Relatórios de Produção</h1>
        <EmptyState icone="📊" titulo="Nenhum dado para analisar" descricao="Envie ao menos um PDF de produção nos Arquivos."
          acao={<Link href="/arquivos" className="btn-primary">Ir para Arquivos</Link>} />
      </div>
    );
  }

  const periodoTexto = (() => {
    if (mesesSel.length === 0) return "Nenhum mês selecionado";
    const a = mesesSel[0], b = mesesSel[mesesSel.length - 1];
    const cap = (m: number) => nomeMes(m).charAt(0).toUpperCase() + nomeMes(m).slice(1);
    if (mesesSel.length === 1) return competenciaPorExtenso(a.mes, a.ano);
    if (a.ano === b.ano) return `${cap(a.mes)} a ${cap(b.mes)} de ${a.ano}`;
    return `${competenciaPorExtenso(a.mes, a.ano)} a ${competenciaPorExtenso(b.mes, b.ano)}`;
  })();

  const algumNaoConferido = mesesSel.some((m) => !m.rel.conferido);
  const mostrarMeses   = mesesSel.length > 1;
  const anosMultiplos  = anosPresentes.length > 1;
  const temFiltroAtivo = Object.values(filtrosProd).some((f) => f !== "todos") || consistenciaFiltro !== "todos" || ordemProd !== "total";

  // Numeração sequencial das seções: cada chamada devolve "01", "02", … na
  // ordem em que as seções são renderizadas (renumera sozinho conforme o que
  // aparece, evitando números fixos espalhados pelo JSX).
  let _sec = 0;
  const secNum = () => String(++_sec).padStart(2, "0");

  return (
    <div>

      {/* ═══════════════════════ CONTROLES (não imprime) ═══════════════════════ */}
      <div className="no-print mb-6">

        {/* Toolbar */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Relatórios de Produção</h1>
            <p className="text-sm text-slate-500 mt-0.5">Selecione o período e exporte em PDF ou CSV.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/apresentacao"
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 transition-colors shadow-sm">
              <IcoPresent /> Modo Apresentação
            </Link>
            <button
              onClick={exportarCSV}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors shadow-sm">
              <IcoDownload /> CSV
            </button>
            <button
              onClick={() => window.print()}
              disabled={mesesSel.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-slate-900 text-white hover:bg-slate-700 transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed">
              <IcoPrint /> Exportar PDF
            </button>
          </div>
        </div>

        {/* Seletor de período */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Período de análise</h2>
              <p className="text-xs text-slate-400 mt-0.5">Clique nos meses para incluir ou remover da análise</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 font-medium tabular-nums">
                {mesesSel.length} / {mesesDisponiveis.length} meses
              </span>
              <div className="flex gap-1">
                <button onClick={() => setSelecionados(new Set(mesesDisponiveis.map((m) => m.comp)))}
                  className="text-xs px-2.5 py-1 rounded-md bg-slate-900 text-white hover:bg-slate-700 font-medium transition-colors">
                  Todos
                </button>
                <button onClick={() => setSelecionados(new Set())}
                  className="text-xs px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 hover:bg-slate-200 font-medium transition-colors">
                  Nenhum
                </button>
              </div>
            </div>
          </div>

          {/* Atalhos de período */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {([
              { id: "ultimo", label: "Último mês" },
              { id: "3",      label: "3 meses" },
              { id: "6",      label: "6 meses" },
              { id: "12",     label: "12 meses" },
              { id: "ano",    label: "Este ano" },
              { id: "todos",  label: "Tudo" },
            ] as const).map(({ id, label }) => (
              <button key={id} onClick={() => aplicarAtalho(id)}
                className="text-xs px-3 py-1 rounded-full border border-slate-200 text-slate-500 hover:border-slate-900 hover:text-slate-900 hover:bg-slate-50 font-medium transition-all">
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {anosPresentes.map((ano) => (
              <div key={ano}>
                <div className="text-xs font-bold text-slate-300 uppercase tracking-[0.15em] mb-2">{ano}</div>
                <div className="grid grid-cols-6 md:grid-cols-12 gap-1.5">
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((mes) => {
                    const comp = compDe(mes, ano);
                    const temDado = mesesDisponiveis.some((m) => m.comp === comp);
                    const sel = selecionados.has(comp);
                    return (
                      <button key={comp} disabled={!temDado} onClick={() => toggleMes(comp)}
                        className={`relative rounded-lg py-2 text-xs font-bold tracking-wide transition-all ${
                          !temDado
                            ? "bg-slate-50 text-slate-200 cursor-not-allowed"
                            : sel
                            ? "bg-slate-900 text-white shadow-sm"
                            : "bg-white border border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-800"
                        }`}>
                        {nomeMesAbrev(mes)}
                        {temDado && !sel && (
                          <span className="absolute top-1 right-1 w-1 h-1 rounded-full bg-brand-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {mesesSel.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span className="font-semibold text-slate-600">{periodoTexto}</span>
              <span>·</span>
              <span>{formatNumero(calc.totalGeral)} peças no total</span>
              <span>·</span>
              <span>{calc.produtos.length} produtos</span>
              {visoes.map(({ d, chaves }) => (
                <React.Fragment key={d.id}>
                  <span>·</span>
                  <span>{chaves.filter((k) => k !== SEM).length} {d.rot.plural}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {algumNaoConferido && (
          <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 flex items-center gap-2">
            <IcoWarn />
            Um ou mais meses tiveram problema na leitura do PDF.{" "}
            <Link href="/arquivos" className="underline font-semibold">Verificar arquivos</Link>.
          </div>
        )}
      </div>

      {/* Empty state */}
      {mesesSel.length === 0 && (
        <div className="no-print bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
          <div className="text-4xl text-slate-200 mb-3 font-thin select-none">◯</div>
          <div className="font-semibold text-slate-600">Nenhum mês selecionado</div>
          <p className="text-sm text-slate-400 mt-1">Selecione ao menos um mês acima para gerar o relatório.</p>
        </div>
      )}

      {/* ═══════════════════════ DOCUMENTO DO RELATÓRIO ═══════════════════════ */}
      {mesesSel.length > 0 && (
        <div className="print-folha bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">

          {/* ── Cabeçalho escuro ── */}
          <div className="bg-slate-900 px-8 py-6 print-avoid">
            <div className="flex items-start justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="bg-white rounded-lg p-2 shrink-0">
                  <img src="/assets/logo_sr.png" alt="São Romão" className="h-9 w-auto" />
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Relatório de Produção</div>
                  <div className="text-xl font-bold text-white mt-0.5">{periodoTexto}</div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Emitido em</div>
                <div className="text-sm font-semibold text-slate-200 mt-0.5">{new Date().toLocaleDateString("pt-BR")}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 mt-5 pt-5 border-t border-slate-700/60">
              <div className="pr-6 border-r border-slate-700/60">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Total produzido</div>
                <div className="text-2xl font-bold text-white mt-1 tabular-nums">{formatNumero(calc.totalGeral)}</div>
                <div className="text-xs text-slate-500 mt-0.5">peças no período</div>
              </div>
              <div className="px-6 border-r border-slate-700/60">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Média mensal</div>
                <div className="text-2xl font-bold text-white mt-1 tabular-nums">{formatNumero(calc.mediaMensal)}</div>
                <div className="text-xs text-slate-500 mt-0.5">peças por mês</div>
              </div>
              <div className="pl-6">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Escopo</div>
                <div className="text-2xl font-bold text-white mt-1 tabular-nums">{calc.produtos.length}</div>
                <div className="text-xs text-slate-500 mt-0.5">produtos · {mesesSel.length} {mesesSel.length === 1 ? "mês" : "meses"}</div>
              </div>
            </div>
          </div>

          <div className="px-8 py-7 space-y-9">

            {/* ── 01 · Destaques ── */}
            <Secao num={secNum()} titulo="Destaques do período">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 print-avoid">
                <Insight cor="azul">
                  Produção total de <strong>{formatNumero(calc.totalGeral)} peças</strong>
                  {mostrarMeses && <>, com média de <strong>{formatNumero(calc.mediaMensal)}</strong> peças/mês</>}.
                </Insight>

                {mostrarMeses && (
                  <Insight cor={calc.variacaoPeriodo >= 0 ? "verde" : "vermelho"}>
                    De {nomeMes(mesesSel[0].mes)} a {nomeMes(mesesSel[mesesSel.length - 1].mes)}, a produção{" "}
                    <strong>{calc.variacaoPeriodo >= 0 ? "cresceu" : "caiu"} {formatPercent(Math.abs(calc.variacaoPeriodo))}</strong> em relação ao início.
                  </Insight>
                )}

                {visoes.map(({ d, chaves, totalPorSup }) => {
                  const lider = chaves[0] && chaves[0] !== SEM ? chaves[0] : null;
                  if (!lider) return null;
                  const tot = totalPorSup.get(lider) ?? 0;
                  return (
                    <Insight key={d.id} cor="amarelo">
                      <strong>{d.nome(lider)}</strong> liderou entre os {d.rot.plural} com <strong>{formatPercent(tot / Math.max(calc.totalGeral, 1))}</strong> da produção — {formatNumero(tot)} peças.
                    </Insight>
                  );
                })}

                {calc.produtos[0] && (
                  <Insight cor="roxo">
                    Produto líder: <strong>{calc.produtos[0].produto}</strong> com <strong>{formatNumero(calc.produtos[0].total)} peças</strong> produzidas.
                  </Insight>
                )}

                {calc.produtos.length > 0 && (
                  <Insight cor="azul">
                    Concentração Pareto: apenas <strong>{calc.paretoCount} produto{calc.paretoCount !== 1 ? "s" : ""}</strong> respondem por 80% de toda a produção.
                  </Insight>
                )}

                {mostrarMeses && calc.melhorMesIdx >= 0 && (
                  <Insight cor="verde">
                    Melhor mês: <strong>{nomeMes(mesesSel[calc.melhorMesIdx].mes).replace(/^./, (c) => c.toUpperCase())}</strong> com <strong>{formatNumero(calc.porMes[calc.melhorMesIdx].total)} peças</strong>.
                  </Insight>
                )}
              </div>
            </Secao>

            {/* ── 02 · KPIs ── */}
            <Secao num={secNum()} titulo="Indicadores-chave">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 print-avoid">
                <KPI rotulo="Total produzido"   valor={formatNumero(calc.totalGeral)} destaque />
                <KPI rotulo="Média por mês"     valor={formatNumero(calc.mediaMensal)} />
                <KPI rotulo="Produtos ativos"   valor={String(calc.produtos.length)} />
                {visoes.map(({ d, chaves }) => (
                  <KPI key={d.id} rotulo={d.rot.Plural} valor={String(chaves.filter((k) => k !== SEM).length)} />
                ))}
                <KPI rotulo="Meses analisados"  valor={String(mesesSel.length)} />
                <KPI rotulo="Melhor mês"
                  valor={calc.melhorMesIdx >= 0
                    ? nomeMes(mesesSel[calc.melhorMesIdx].mes).replace(/^./, (c) => c.toUpperCase())
                    : "—"} />
              </div>
            </Secao>

            {/* ── Evolução ── */}
            {mostrarMeses && (
              <Secao num={secNum()} titulo="Evolução da produção">
                <GraficoEvolucao porMes={calc.porMes} anosMultiplos={anosMultiplos} slope={calc.slope} mediaMensal={calc.mediaMensal} />
              </Secao>
            )}

            {/* ── Sazonalidade (média por mês-calendário) ── */}
            {mostrarMeses && (
              <Secao num={secNum()} titulo="Sazonalidade — média por mês">
                <p className="text-xs text-slate-400 -mt-2 mb-3">Média de produção em cada mês do calendário, somando os anos do período. Revela o padrão sazonal.</p>
                <GraficoSazonalidade dados={sazonalidade} />
              </Secao>
            )}

            {/* ── Heatmap mês × ano ── */}
            {mostrarMeses && heatmap.anos.length >= 1 && (
              <Secao num={secNum()} titulo="Mapa de calor — mês × ano">
                <p className="text-xs text-slate-400 -mt-2 mb-3">Produção de cada mês em cada ano. Cores mais fortes = maior produção.</p>
                <HeatmapMesAno anos={heatmap.anos} celulas={heatmap.celulas} max={heatmap.max} />
              </Secao>
            )}

            {/* ── Por grupo e por supervisor (as mesmas seções para cada um) ── */}
            {visoes.map(({ d, porMes, totalPorSup, chaves }) => (
              <React.Fragment key={d.id}>
                <Secao num={secNum()} titulo={`Produção por ${d.rot.singular}`}>
                  <div className="flex gap-8 items-start print-avoid">
                    <DonutSupervisores chaves={chaves} totalPorSup={totalPorSup} totalGeral={calc.totalGeral} corSup={d.cor} />
                    <div className="flex-1 min-w-0">
                      <TabelaSupervisor titulo={d.rot.Singular} chaves={chaves} totalPorSup={totalPorSup} totalGeral={calc.totalGeral}
                        nomeSup={d.nome} corSup={d.cor} porMes={mostrarMeses ? porMes : undefined} />
                    </div>
                  </div>
                </Secao>

                {mostrarMeses && (
                  <Secao num={secNum()} titulo={`${d.rot.Singular} mês a mês`}>
                    <p className="text-xs text-slate-400 -mt-2 mb-3">Produção mensal por {d.rot.singular} e variação do último mês em relação ao anterior.</p>
                    <MatrizMeses titulo={d.rot.Singular} linhasChave={chaves} rotulo={d.nome} cor={d.cor}
                      destaqueVermelho={(k) => k === SEM}
                      valor={(k, idx) => porMes[idx].porSup.get(k) ?? 0}
                      totalLinha={(k) => totalPorSup.get(k) ?? 0}
                      mesesSel={mesesSel} porMesTotal={calc.porMes.map((p) => p.total)}
                      totalGeral={calc.totalGeral} anosMultiplos={anosMultiplos} mostrarVariacao />
                  </Secao>
                )}

                {mostrarMeses && (
                  <Secao num={secNum()} titulo={`Evolução de cada ${d.rot.singular}`}>
                    <EvolucaoSupervisores chaves={chaves} porMes={porMes} nomeSup={d.nome} corSup={d.cor} anosMultiplos={anosMultiplos} />
                  </Secao>
                )}
              </React.Fragment>
            ))}

            {/* ── Por família de produto ── */}
            {porFamilia.length > 0 && (
              <Secao num={secNum()} titulo="Produção por família">
                <GraficoFamilias familias={porFamilia} totalGeral={calc.totalGeral} />
              </Secao>
            )}

            {/* ── Top produtos ── */}
            <Secao num={secNum()} titulo="Ranking — Top 10 produtos">
              <TabelaTopProdutos itens={calc.topProdutos} dims={dims} totalGeral={calc.totalGeral} />
            </Secao>

            {mostrarMeses && (
              <Secao num={secNum()} titulo="Maiores variações — último mês vs anterior">
                <Variacoes produtos={calc.produtos} />
              </Secao>
            )}

            {/* ── Análise por produto — tela only ── */}
            {mostrarMeses && (
              <div className="no-print">
                <SecaoHeader num={secNum()} titulo="Análise por produto" />

                {/* Filtros */}
                <div className="flex flex-wrap gap-2 items-center mb-3">
                  <input className="input flex-1 min-w-44 text-sm" placeholder="Buscar por nome ou código…"
                    value={buscaProd}
                    onChange={(e) => setBuscaProd(e.target.value)} />

                  {visoes.map(({ d, chaves }) => (
                    <select key={d.id} value={filtrosProd[d.id] ?? "todos"}
                      onChange={(e) => setFiltrosProd((f) => ({ ...f, [d.id]: e.target.value }))}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 bg-white outline-none focus:border-brand-500">
                      <option value="todos">{d.rot.todos}</option>
                      {chaves.map((k) => (
                        <option key={k} value={k}>{d.nome(k)}</option>
                      ))}
                    </select>
                  ))}

                  <select value={consistenciaFiltro} onChange={(e) => setConsistenciaFiltro(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 bg-white outline-none focus:border-brand-500">
                    <option value="todos">Qualquer consistência</option>
                    <option value="estavel">Muito estável</option>
                    <option value="moderado">Variação moderada</option>
                    <option value="variavel">Alta variabilidade</option>
                  </select>

                  <div className="flex rounded-lg border border-slate-300 overflow-hidden text-sm font-medium">
                    {(["total", "nome", "cod"] as const).map((op) => (
                      <button key={op} onClick={() => setOrdemProd(op)}
                        className={`px-3 py-2 transition-colors ${ordemProd === op ? "bg-slate-900 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`}>
                        {op === "total" ? "Maior" : op === "nome" ? "A–Z" : "Cód."}
                      </button>
                    ))}
                  </div>

                  {temFiltroAtivo && (
                    <button onClick={() => { setFiltrosProd({}); setConsistenciaFiltro("todos"); setOrdemProd("total"); }}
                      className="text-xs text-slate-400 hover:text-slate-700 underline">
                      Limpar filtros
                    </button>
                  )}
                </div>

                {temFiltroAtivo && (
                  <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                    {dims.map((d) => {
                      const f = filtrosProd[d.id];
                      if (!f || f === "todos") return null;
                      return (
                        <span key={d.id} className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: d.cor(f) }} />
                          {d.nome(f)}
                        </span>
                      );
                    })}
                    {consistenciaFiltro !== "todos" && (
                      <span>{consistenciaFiltro === "estavel" ? "Muito estável" : consistenciaFiltro === "moderado" ? "Variação moderada" : "Alta variabilidade"}</span>
                    )}
                    <span>·</span>
                    <strong className="text-slate-700">{produtosOrdenados.length} produto{produtosOrdenados.length !== 1 ? "s" : ""}</strong>
                  </div>
                )}

                <TabelaProdutos produtos={produtosOrdenados} busca={buscaProd} mesesSel={mesesSel}
                  mostrarMeses={mostrarMeses} dims={dims} anosMultiplos={anosMultiplos} interativo />
              </div>
            )}

            {/* ── Tabela produtos — print (sempre) + tela sem multi-meses ── */}
            <div className={mostrarMeses ? "only-print" : ""}>
              <Secao num={secNum()} titulo={mostrarMeses ? "Produto por mês" : "Produção por produto"}>
                <TabelaProdutos produtos={calc.produtos} busca="" mesesSel={mesesSel}
                  mostrarMeses={mostrarMeses} dims={dims} anosMultiplos={anosMultiplos} interativo={false} />
              </Secao>
            </div>
          </div>

          {/* ── Rodapé ── */}
          <div className="px-8 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-500">Ferramentas São Romão</span>
            <span>{periodoTexto}</span>
            <span>Emitido em {new Date().toLocaleDateString("pt-BR")}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════ Sub-componentes ═════════════════════════ */

function SecaoHeader({ num, titulo }: { num: string; titulo: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded tabular-nums">{num}</span>
      <h3 className="text-base font-bold text-slate-900 tracking-tight">{titulo}</h3>
    </div>
  );
}

function Secao({ num, titulo, children }: { num: string; titulo: string; children: React.ReactNode }) {
  return (
    <div className="print-avoid">
      <SecaoHeader num={num} titulo={titulo} />
      {children}
    </div>
  );
}

const COR_INSIGHT: Record<string, string> = {
  azul:     "border-blue-400   bg-blue-50/60   text-blue-900",
  verde:    "border-emerald-400 bg-emerald-50/60 text-emerald-900",
  vermelho: "border-red-400    bg-red-50/60    text-red-900",
  amarelo:  "border-amber-400  bg-amber-50/60  text-amber-900",
  roxo:     "border-violet-400 bg-violet-50/60 text-violet-900",
};

function Insight({ cor, children }: { cor: string; children: React.ReactNode }) {
  return (
    <div className={`border-l-4 rounded-r-lg pl-4 pr-4 py-3 text-sm leading-relaxed ${COR_INSIGHT[cor]}`}>
      {children}
    </div>
  );
}

function KPI({ rotulo, valor, destaque = false }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destaque ? "border-slate-900 bg-slate-900" : "border-slate-200 bg-white"}`}>
      <div className={`text-xs uppercase tracking-widest font-semibold mb-2 ${destaque ? "text-slate-400" : "text-slate-400"}`}>{rotulo}</div>
      <div className={`text-3xl font-bold tabular-nums ${destaque ? "text-white" : "text-slate-900"}`}>{valor}</div>
    </div>
  );
}

function Variacao({ atual, anterior }: { atual: number; anterior: number | null }) {
  if (anterior === null) return <span className="text-slate-300">—</span>;
  if (anterior === 0) return <span className="text-slate-400 text-xs">{atual > 0 ? "novo" : "—"}</span>;
  const pct = (atual - anterior) / anterior;
  const pos = pct >= 0;
  return (
    <span className={`text-xs font-bold tabular-nums ${pos ? "text-emerald-600" : "text-red-600"}`}>
      {pos ? "▲" : "▼"} {formatPercent(Math.abs(pct))}
    </span>
  );
}

/* ── Gráfico de evolução ── */
function GraficoEvolucao({ porMes, anosMultiplos, slope, mediaMensal }: {
  porMes: { info: MesInfo; total: number }[];
  anosMultiplos: boolean; slope: number; mediaMensal: number;
}) {
  const vals = porMes.map((pm) => pm.total);
  const n = vals.length;
  if (n === 0) return null;
  const maxVal = Math.max(...vals, 1);
  // Largura dinâmica baseada nos dados; altura fixa 260px → não escala com a tela
  const W = Math.max(560, n * 62);
  const H = 260;
  const PL = 66, PR = 14, PT = 32, PB = 40;
  const cW = W - PL - PR, cH = H - PT - PB;
  const slotW = cW / n;
  const barW  = Math.min(slotW * 0.58, 66);
  const cx = (i: number) => PL + i * slotW + slotW / 2;
  const cy = (v: number) => PT + cH * (1 - Math.max(0, v) / maxVal);
  const maxI   = vals.indexOf(Math.max(...vals));
  const mediaY = cy(mediaMensal);
  const xMed   = (n - 1) / 2;
  const trendPts = vals.map((_, i) => `${cx(i)},${cy(mediaMensal + slope * (i - xMed))}`).join(" ");

  return (
    <div>
      <div className="overflow-x-auto mb-2">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: W, height: H, minWidth: "100%" }}>
          <rect x={PL} y={PT} width={cW} height={cH} fill="#f8fafc" rx={3} />
          {[0.25, 0.5, 0.75, 1].map((pct) => {
            const y = PT + cH * (1 - pct);
            return (
              <g key={pct}>
                <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                <text x={PL - 6} y={y + 3.5} textAnchor="end" fontSize={9} fill="#94a3b8" fontFamily="monospace">{fmtK(Math.round(maxVal * pct))}</text>
              </g>
            );
          })}
          <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="#cbd5e1" strokeWidth={1.5} />
          {vals.map((v, i) => {
            const bh = Math.max(2, (v / maxVal) * cH);
            const bx = cx(i) - barW / 2;
            const by = PT + cH - bh;
            const best = i === maxI;
            return (
              <g key={i}>
                <rect x={bx} y={by} width={barW} height={bh} fill={best ? "#0f172a" : "#3b82f6"} rx={3} />
                <text x={cx(i)} y={by - 5} textAnchor="middle" fontSize={8.5} fill={best ? "#0f172a" : "#475569"} fontWeight={600}>{fmtK(v)}</text>
                <text x={cx(i)} y={PT + cH + 16} textAnchor="middle" fontSize={9.5} fill="#64748b" fontWeight={500}>
                  {nomeMesAbrev(porMes[i].info.mes)}{anosMultiplos ? `/${String(porMes[i].info.ano).slice(-2)}` : ""}
                </text>
              </g>
            );
          })}
          <line x1={PL} y1={mediaY} x2={W - PR} y2={mediaY} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4,3" />
          <rect x={PL + 4} y={mediaY - 12} width={40} height={14} rx={3} fill="#fef3c7" />
          <text x={PL + 8} y={mediaY - 2} fontSize={8} fill="#d97706" fontWeight={700}>média</text>
          {n >= 3 && (
            <polyline points={trendPts} fill="none" stroke={slope >= 0 ? "#10b981" : "#f43f5e"}
              strokeWidth={2.5} strokeDasharray="6,3" strokeLinecap="round" opacity={0.85} />
          )}
        </svg>
      </div>

      <div className="flex flex-wrap gap-4 mb-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-5 border-t-2 border-dashed border-amber-400" />
          Média: {formatNumero(mediaMensal)}
        </span>
        {n >= 3 && (
          <span className="flex items-center gap-1.5">
            <span className={`inline-block w-5 border-t-2 border-dashed ${slope >= 0 ? "border-emerald-500" : "border-rose-500"}`} />
            Tendência: {slope >= 0 ? "crescente" : "decrescente"} ({slope >= 0 ? "+" : ""}{formatNumero(Math.round(slope))} peças/mês)
          </span>
        )}
      </div>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b-2 border-slate-200">
            <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">Mês</th>
            <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-32">Produção</th>
            <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-28">Variação</th>
            <th className="py-2 w-40" />
          </tr>
        </thead>
        <tbody>
          {porMes.map((pm, i) => {
            const ant = i > 0 ? porMes[i - 1].total : null;
            const best = i === vals.indexOf(Math.max(...vals));
            return (
              <tr key={pm.info.comp} className={`border-b border-slate-100 ${best ? "bg-amber-50/40" : ""}`}>
                <td className="py-2 font-medium text-slate-700">
                  {nomeMes(pm.info.mes).replace(/^./, (c) => c.toUpperCase())}
                  {anosMultiplos ? <span className="text-slate-400 font-normal"> / {pm.info.ano}</span> : ""}
                  {best && <span className="ml-2 text-xs text-amber-600 font-bold bg-amber-100 px-1.5 py-0.5 rounded">melhor</span>}
                </td>
                <td className="py-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(pm.total)}</td>
                <td className="py-2 text-right"><Variacao atual={pm.total} anterior={ant} /></td>
                <td className="py-2 pl-3">
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-400" style={{ width: `${(pm.total / Math.max(...porMes.map((x) => x.total), 1)) * 100}%` }} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Gráfico produto inline (accordion) ── */
function GraficoProdutoInline({ produto, mesesSel, anosMultiplos }: {
  produto: LinhaProduto; mesesSel: MesInfo[]; anosMultiplos: boolean;
}) {
  const vals = produto.porMes;
  const n = vals.length;
  if (n === 0) return null;
  const media = Math.round(vals.reduce((s, v) => s + v, 0) / n);
  const maxVal = Math.max(...vals, 1);
  const xMed = (n - 1) / 2;
  const num2 = vals.reduce((s, v, i) => s + (i - xMed) * (v - media), 0);
  const den2 = vals.reduce((s, _, i) => s + (i - xMed) ** 2, 0);
  const slope = den2 !== 0 ? num2 / den2 : 0;
  const cv   = media > 0 ? Math.sqrt(vals.reduce((s, v) => s + (v - media) ** 2, 0) / n) / media : 0;
  const maxI = vals.indexOf(Math.max(...vals));
  // Largura dinâmica; altura fixa 170px
  const W = Math.max(380, n * 48);
  const H = 170;
  const PL = 52, PR = 8, PT = 22, PB = 30;
  const cW = W - PL - PR, cH = H - PT - PB;
  const slotW = cW / n, barW = Math.min(slotW * 0.58, 52);
  const cx = (i: number) => PL + i * slotW + slotW / 2;
  const cy = (v: number) => PT + cH * (1 - Math.max(0, v) / maxVal);
  const mediaY = cy(media);
  const trendPts = vals.map((_, i) => `${cx(i)},${cy(media + slope * (i - xMed))}`).join(" ");
  const estab = cv < 0.1 ? "Muito estável" : cv < 0.2 ? "Variação moderada" : "Alta variabilidade";
  const estabCor = cv < 0.1 ? "text-emerald-600" : cv < 0.2 ? "text-amber-600" : "text-red-600";

  return (
    <div className="flex items-start gap-5 py-1">
      {/* Stats verticais à esquerda */}
      <div className="shrink-0 space-y-3 min-w-[120px]">
        <div>
          <div className="text-xs text-slate-400 uppercase tracking-wider">Média / mês</div>
          <div className="font-bold text-slate-900">{formatNumero(media)}</div>
        </div>
        <div>
          <div className="text-xs text-slate-400 uppercase tracking-wider">Tendência</div>
          <div className={`font-bold text-sm ${slope >= 0 ? "text-emerald-600" : "text-red-600"}`}>
            {slope >= 0 ? "▲ +" : "▼ "}{formatNumero(Math.abs(Math.round(slope)))}/mês
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400 uppercase tracking-wider">Melhor mês</div>
          <div className="font-bold text-slate-900">
            {nomeMes(mesesSel[maxI].mes).replace(/^./, (c) => c.toUpperCase())}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400 uppercase tracking-wider">Consistência</div>
          <div className={`font-bold text-sm ${estabCor}`}>{estab}</div>
        </div>
      </div>

      {/* Gráfico */}
      <div className="overflow-x-auto flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: W, height: H, minWidth: "100%" }}>
          <rect x={PL} y={PT} width={cW} height={cH} fill="#f8fafc" rx={3} />
          {[0.5, 1].map((pct) => {
            const y = PT + cH * (1 - pct);
            return (
              <g key={pct}>
                <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                <text x={PL - 4} y={y + 3} textAnchor="end" fontSize={8} fill="#94a3b8" fontFamily="monospace">{fmtK(Math.round(maxVal * pct))}</text>
              </g>
            );
          })}
          <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="#cbd5e1" strokeWidth={1} />
          {vals.map((v, i) => {
            const bh = Math.max(2, (v / maxVal) * cH);
            const bx = cx(i) - barW / 2, by = PT + cH - bh;
            return (
              <g key={i}>
                <rect x={bx} y={by} width={barW} height={bh} fill={i === maxI ? "#0f172a" : "#3b82f6"} rx={2} />
                <text x={cx(i)} y={PT + cH + 14} textAnchor="middle" fontSize={8.5} fill="#64748b">
                  {nomeMesAbrev(mesesSel[i].mes)}{anosMultiplos ? `/${String(mesesSel[i].ano).slice(-2)}` : ""}
                </text>
              </g>
            );
          })}
          <line x1={PL} y1={mediaY} x2={W - PR} y2={mediaY} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4,3" />
          {n >= 3 && (
            <polyline points={trendPts} fill="none" stroke={slope >= 0 ? "#10b981" : "#f43f5e"}
              strokeWidth={2} strokeDasharray="5,3" strokeLinecap="round" opacity={0.85} />
          )}
        </svg>
      </div>
    </div>
  );
}

/* ── Donut supervisores ── */
function DonutSupervisores({ chaves, totalPorSup, totalGeral, corSup }: {
  chaves: string[]; totalPorSup: Map<string, number>; totalGeral: number; corSup: (k: string) => string;
}) {
  const r = 36, stroke = 14, circum = 2 * Math.PI * r;
  let offset = 0;
  const segs = chaves.map((k) => {
    const pct = totalGeral > 0 ? (totalPorSup.get(k) ?? 0) / totalGeral : 0;
    const seg = { k, pct, offset }; offset += pct; return seg;
  });
  return (
    <svg viewBox="0 0 100 100" style={{ width: 136, height: 136, flexShrink: 0 }}>
      <circle cx={50} cy={50} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
      {segs.map((s) => (
        <circle key={s.k} cx={50} cy={50} r={r} fill="none"
          stroke={corSup(s.k)} strokeWidth={stroke - 1}
          strokeDasharray={`${s.pct * circum} ${circum}`}
          strokeDashoffset={-(s.offset * circum)}
          transform="rotate(-90 50 50)" />
      ))}
      <text x={50} y={46} textAnchor="middle" fontSize={7} fill="#94a3b8" fontWeight={700} letterSpacing={0.5}>TOTAL</text>
      <text x={50} y={58} textAnchor="middle" fontSize={10.5} fontWeight="bold" fill="#0f172a">{fmtK(totalGeral)}</text>
    </svg>
  );
}

/* ── Sparkline ── */
function Sparkline({ valores, cor }: { valores: number[]; cor: string }) {
  if (valores.length < 2) return <span className="text-slate-200 text-xs">—</span>;
  const max = Math.max(...valores, 1), min = Math.min(...valores, 0);
  const range = max - min || 1;
  const W = 64, H = 22;
  const pts = valores.map((v, i) => `${(i / (valores.length - 1)) * W},${H - ((v - min) / range) * (H - 4) - 2}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, height: H }}>
      <polyline points={pts} fill="none" stroke={cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* ── Tabela supervisor ── */
function TabelaSupervisor({ titulo, chaves, totalPorSup, totalGeral, nomeSup, corSup, porMes }: {
  titulo: string; chaves: string[]; totalPorSup: Map<string, number>; totalGeral: number;
  nomeSup: (k: string) => string; corSup: (k: string) => string;
  porMes?: { info: MesInfo; porSup: Map<string, number>; total: number }[];
}) {
  const temTend = porMes && porMes.length >= 2;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b-2 border-slate-200">
          <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">{titulo}</th>
          <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-28">Total</th>
          <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-20">Part.</th>
          <th className="py-2 w-32" />
          {temTend && <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-20">Tendência</th>}
        </tr>
      </thead>
      <tbody>
        {chaves.map((k) => {
          const total = totalPorSup.get(k) ?? 0;
          const pct   = totalGeral > 0 ? total / totalGeral : 0;
          const vals  = porMes ? porMes.map((pm) => pm.porSup.get(k) ?? 0) : [];
          return (
            <tr key={k} className="border-b border-slate-100">
              <td className="py-2">
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: corSup(k) }} />
                  <span className={`font-medium ${k === SEM ? "text-red-600" : "text-slate-800"}`}>{nomeSup(k)}</span>
                </span>
              </td>
              <td className="py-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(total)}</td>
              <td className="py-2 text-right tabular-nums text-xs font-bold text-slate-500">{formatPercent(pct)}</td>
              <td className="py-2 pl-2">
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, backgroundColor: corSup(k) }} />
                </div>
              </td>
              {temTend && <td className="py-2 text-right"><Sparkline valores={vals} cor={corSup(k)} /></td>}
            </tr>
          );
        })}
        <tr className="border-t-2 border-slate-300 bg-slate-50">
          <td className="py-2 text-xs uppercase tracking-wider font-bold text-slate-900">Total</td>
          <td className="py-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(totalGeral)}</td>
          <td className="py-2 text-right text-xs font-bold text-slate-500">100%</td>
          <td />{temTend && <td />}
        </tr>
      </tbody>
    </table>
  );
}

/* ── Top produtos ── */
function TabelaTopProdutos({ itens, dims, totalGeral }: {
  itens: LinhaProduto[]; dims: Dimensao[]; totalGeral: number;
}) {
  const maxProd = Math.max(...itens.map((i) => i.total), 1);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b-2 border-slate-200">
          <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold w-8">#</th>
          <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">Produto</th>
          {dims.map((d) => (
            <th key={d.id} className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">{d.rot.Singular}</th>
          ))}
          <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-28">Produção</th>
          <th className="py-2 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-16">Part.</th>
          <th className="py-2 w-28" />
        </tr>
      </thead>
      <tbody>
        {itens.map((it, i) => (
          <tr key={it.cod} className={`border-b border-slate-100 ${i === 0 ? "bg-amber-50/40" : ""}`}>
            <td className="py-2 tabular-nums text-xs">
              {i === 0
                ? <span className="font-bold text-amber-500">1º</span>
                : <span className="text-slate-400 font-medium">{i + 1}º</span>}
            </td>
            <td className="py-2 font-medium text-slate-800">{it.produto}</td>
            {dims.map((d) => {
              const k = d.chave(it.cod);
              return (
                <td key={d.id} className="py-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.cor(k) }} />
                    <span className="text-slate-500 text-xs">{d.nome(k)}</span>
                  </span>
                </td>
              );
            })}
            <td className="py-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(it.total)}</td>
            <td className="py-2 text-right tabular-nums text-xs font-semibold text-slate-400">
              {totalGeral > 0 ? formatPercent(it.total / totalGeral) : "—"}
            </td>
            <td className="py-2 pl-2">
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-blue-400" style={{ width: `${(it.total / maxProd) * 100}%` }} />
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── Tabela produtos com accordion inline ── */
function TabelaProdutos({ produtos, busca, mesesSel, mostrarMeses, dims, anosMultiplos, interativo = false }: {
  produtos: LinhaProduto[]; busca: string; mesesSel: MesInfo[]; mostrarMeses: boolean;
  dims: Dimensao[]; anosMultiplos: boolean;
  interativo?: boolean;
}) {
  const [expandido, setExpandido] = useState<string | null>(null);
  const termo = busca.trim().toLowerCase();
  const lista = termo ? produtos.filter((p) => `${p.cod} ${p.produto}`.toLowerCase().includes(termo)) : produtos;
  // Na versão interativa as colunas mensais são omitidas (detalhe fica no accordion)
  const mostrarColunasMeses = mostrarMeses && !interativo;
  const totalCols = (interativo ? 1 : 0) + 2 + dims.length + (mostrarColunasMeses ? mesesSel.length : 0) + 1;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b-2 border-slate-200">
            {interativo && mostrarMeses && <th className="py-2 w-6" />}
            <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold w-14">Cód.</th>
            <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">Produto</th>
            {dims.map((d) => (
              <th key={d.id} className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">{d.rot.Singular}</th>
            ))}
            {mostrarColunasMeses && mesesSel.map((m) => (
              <th key={m.comp} className="py-2 text-right px-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
                {nomeMesAbrev(m.mes)}{anosMultiplos ? `/${String(m.ano).slice(-2)}` : ""}
              </th>
            ))}
            <th className="py-2 text-right px-2 text-xs uppercase tracking-wider text-slate-900 font-bold">Total</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p, idx) => {
            const isExp = p.cod === expandido;
            const canExpand = interativo && mostrarMeses;
            return (
              <React.Fragment key={p.cod}>
                <tr
                  onClick={canExpand ? () => setExpandido(isExp ? null : p.cod) : undefined}
                  className={`border-b border-slate-100 transition-colors ${canExpand ? "cursor-pointer hover:bg-blue-50/30" : ""} ${isExp ? "bg-blue-50/50" : idx % 2 !== 0 ? "bg-slate-50/40" : ""}`}>
                  {canExpand && (
                    <td className="py-1.5 pl-2 text-slate-300 text-xs select-none">
                      <span style={{ display: "inline-block", transition: "transform 0.15s", transform: isExp ? "rotate(180deg)" : "rotate(0deg)" }}>▼</span>
                    </td>
                  )}
                  <td className="py-1.5 font-mono text-slate-300 text-xs">{p.cod}</td>
                  <td className="py-1.5 font-medium text-slate-800">{p.produto}</td>
                  {dims.map((d) => {
                    const k = d.chave(p.cod);
                    return (
                      <td key={d.id} className="py-1.5">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.cor(k) }} />
                          <span className={`text-xs ${k === SEM ? "text-red-600 font-medium" : "text-slate-500"}`}>{d.nome(k)}</span>
                        </span>
                      </td>
                    );
                  })}
                  {mostrarColunasMeses && p.porMes.map((v, i) => (
                    <td key={i} className="py-1.5 px-2 text-right tabular-nums text-slate-500 text-xs">{formatNumero(v)}</td>
                  ))}
                  <td className="py-1.5 px-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(p.total)}</td>
                </tr>
                {isExp && (
                  <tr className="border-b border-blue-100 bg-blue-50/30">
                    <td colSpan={totalCols} className="px-4 py-4">
                      <GraficoProdutoInline produto={p} mesesSel={mesesSel} anosMultiplos={anosMultiplos} />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
          {lista.length === 0 && (
            <tr>
              <td colSpan={totalCols} className="py-8 text-center text-slate-400 text-sm">
                Nenhum produto encontrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ── Matriz meses ── */
function MatrizMeses({ titulo, linhasChave, rotulo, cor, destaqueVermelho, valor, totalLinha, mesesSel, porMesTotal, totalGeral, anosMultiplos, mostrarVariacao = false }: {
  titulo: string; linhasChave: string[]; rotulo: (k: string) => string; cor: (k: string) => string;
  destaqueVermelho: (k: string) => boolean; valor: (k: string, idx: number) => number;
  totalLinha: (k: string) => number; mesesSel: MesInfo[]; porMesTotal: number[];
  totalGeral: number; anosMultiplos: boolean; mostrarVariacao?: boolean;
}) {
  const ult = mesesSel.length - 1;
  const temVar = mostrarVariacao && mesesSel.length >= 2;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b-2 border-slate-200">
            <th className="py-2 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">{titulo}</th>
            {mesesSel.map((m) => (
              <th key={m.comp} className="py-2 text-right px-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
                {nomeMesAbrev(m.mes)}{anosMultiplos ? `/${String(m.ano).slice(-2)}` : ""}
              </th>
            ))}
            <th className="py-2 text-right px-2 text-xs uppercase tracking-wider text-slate-900 font-bold">Total</th>
            {temVar && <th className="py-2 text-right px-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">Var.</th>}
          </tr>
        </thead>
        <tbody>
          {linhasChave.map((k, idx) => (
            <tr key={k} className={`border-b border-slate-100 ${idx % 2 !== 0 ? "bg-slate-50/40" : ""}`}>
              <td className="py-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cor(k) }} />
                  <span className={`font-medium ${destaqueVermelho(k) ? "text-red-600" : "text-slate-800"}`}>{rotulo(k)}</span>
                </span>
              </td>
              {mesesSel.map((m, i) => (
                <td key={m.comp} className="py-2 px-2 text-right tabular-nums text-slate-600 text-xs">{formatNumero(valor(k, i))}</td>
              ))}
              <td className="py-2 px-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(totalLinha(k))}</td>
              {temVar && (
                <td className="py-2 px-2 text-right whitespace-nowrap">
                  <Variacao atual={valor(k, ult)} anterior={valor(k, ult - 1)} />
                </td>
              )}
            </tr>
          ))}
          <tr className="border-t-2 border-slate-300 bg-slate-50">
            <td className="py-2 text-xs uppercase tracking-wider font-bold text-slate-900">Total</td>
            {mesesSel.map((m, i) => (
              <td key={m.comp} className="py-2 px-2 text-right tabular-nums font-bold text-slate-900 text-xs">{formatNumero(porMesTotal[i])}</td>
            ))}
            <td className="py-2 px-2 text-right tabular-nums font-bold text-slate-900">{formatNumero(totalGeral)}</td>
            {temVar && (
              <td className="py-2 px-2 text-right whitespace-nowrap">
                <Variacao atual={porMesTotal[ult]} anterior={porMesTotal[ult - 1]} />
              </td>
            )}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* ── Variações extremas ── */
function Variacoes({ produtos }: { produtos: LinhaProduto[] }) {
  const comDelta = produtos
    .filter((p) => p.porMes.length >= 2)
    .map((p) => {
      const ult = p.porMes[p.porMes.length - 1];
      const ant = p.porMes[p.porMes.length - 2];
      return { ...p, ult, ant, delta: ult - ant };
    });
  const altas  = [...comDelta].sort((a, b) => b.delta - a.delta).slice(0, 10);
  const quedas = [...comDelta].sort((a, b) => a.delta - b.delta).slice(0, 10);

  const Bloco = ({ titulo, itens, positivo }: { titulo: string; itens: typeof comDelta; positivo: boolean }) => (
    <div className="flex-1">
      <div className={`text-xs font-bold uppercase tracking-widest mb-3 pb-2 border-b-2 ${positivo ? "text-emerald-700 border-emerald-200" : "text-red-700 border-red-200"}`}>{titulo}</div>
      <table className="w-full text-sm">
        <tbody>
          {itens.map((p, i) => (
            <tr key={p.cod} className="border-b border-slate-100">
              <td className="py-1.5 text-slate-400 text-xs w-5">{i + 1}.</td>
              <td className="py-1.5 font-medium text-slate-700">{p.produto}</td>
              <td className={`py-1.5 text-right tabular-nums font-bold ${positivo ? "text-emerald-600" : "text-red-600"}`}>
                {positivo ? "+" : ""}{formatNumero(p.delta)}
              </td>
            </tr>
          ))}
          {itens.length === 0 && <tr><td className="py-3 text-slate-400 text-sm" colSpan={3}>Sem dados suficientes.</td></tr>}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="flex flex-col md:flex-row gap-6">
      <Bloco titulo="Maiores altas" itens={altas} positivo />
      <div className="hidden md:block w-px bg-slate-200" />
      <Bloco titulo="Maiores quedas" itens={quedas} positivo={false} />
    </div>
  );
}

/* ── Evolução supervisor ── */
function EvolucaoSupervisores({ chaves, porMes, nomeSup, corSup, anosMultiplos }: {
  chaves: string[];
  porMes: { info: MesInfo; porSup: Map<string, number>; total: number }[];
  nomeSup: (k: string) => string; corSup: (k: string) => string; anosMultiplos: boolean;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {chaves.map((k) => {
        const valores = porMes.map((pm) => pm.porSup.get(k) ?? 0);
        return (
          <div key={k} className="print-avoid bg-slate-50 rounded-xl border border-slate-100 p-4">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: corSup(k) }} />
              <span className={`font-bold text-sm ${k === SEM ? "text-red-600" : "text-slate-800"}`}>{nomeSup(k)}</span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="pb-1.5 text-left text-xs text-slate-400 font-semibold uppercase tracking-wider">Mês</th>
                  <th className="pb-1.5 text-right text-xs text-slate-400 font-semibold uppercase tracking-wider w-24">Produção</th>
                  <th className="pb-1.5 text-right text-xs text-slate-400 font-semibold uppercase tracking-wider w-20">Var.</th>
                </tr>
              </thead>
              <tbody>
                {porMes.map((pm, i) => (
                  <tr key={pm.info.comp} className="border-b border-slate-100/70">
                    <td className="py-1 text-slate-700 text-xs">
                      {nomeMes(pm.info.mes).replace(/^./, (c) => c.toUpperCase())}
                      {anosMultiplos ? <span className="text-slate-400"> / {pm.info.ano}</span> : ""}
                    </td>
                    <td className="py-1 text-right tabular-nums font-semibold text-slate-900 text-xs">{formatNumero(valores[i])}</td>
                    <td className="py-1 text-right">
                      <Variacao atual={valores[i]} anterior={i > 0 ? valores[i - 1] : null} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

/* ── Produção por família (barras horizontais) ── */
function GraficoFamilias({ familias, totalGeral }: {
  familias: { nome: string; total: number }[]; totalGeral: number;
}) {
  const max = Math.max(...familias.map((f) => f.total), 1);
  // Paleta cíclica só para diferenciar as barras visualmente.
  const cores = ["#3b82f6", "#6366f1", "#8b5cf6", "#a855f7", "#ec4899", "#f43f5e", "#f97316", "#f59e0b", "#10b981", "#14b8a6", "#06b6d4", "#0ea5e9"];
  return (
    <div className="space-y-2 print-avoid">
      {familias.map((f, i) => {
        const pct = totalGeral > 0 ? f.total / totalGeral : 0;
        return (
          <div key={f.nome} className="flex items-center gap-3">
            <div className="w-36 md:w-44 shrink-0 text-sm font-medium text-slate-700 truncate" title={f.nome}>{f.nome}</div>
            <div className="flex-1 h-6 rounded-md bg-slate-100 overflow-hidden">
              <div className="h-full rounded-md transition-all" style={{ width: `${(f.total / max) * 100}%`, backgroundColor: cores[i % cores.length] }} />
            </div>
            <div className="w-24 shrink-0 text-right tabular-nums text-sm font-bold text-slate-900">{formatNumero(f.total)}</div>
            <div className="w-14 shrink-0 text-right tabular-nums text-xs font-semibold text-slate-400">{formatPercent(pct)}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Sazonalidade: média por mês-calendário (jan..dez) ── */
function GraficoSazonalidade({ dados }: { dados: { mes: number; media: number; n: number }[] }) {
  const medias = dados.filter((d) => d.n > 0).map((d) => d.media);
  if (medias.length === 0) return null;
  const max = Math.max(...dados.map((d) => d.media), 1);
  const maxMedia = Math.max(...medias);
  const minMedia = Math.min(...medias);
  const mediaGeral = Math.round(medias.reduce((s, v) => s + v, 0) / medias.length);
  const W = 720, H = 240, PL = 60, PR = 14, PT = 26, PB = 34;
  const cW = W - PL - PR, cH = H - PT - PB;
  const slotW = cW / 12, barW = Math.min(slotW * 0.6, 44);
  const cx = (i: number) => PL + i * slotW + slotW / 2;
  const mediaY = PT + cH * (1 - mediaGeral / max);
  return (
    <div className="print-avoid">
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: W, height: H, minWidth: "100%" }}>
          <rect x={PL} y={PT} width={cW} height={cH} fill="#f8fafc" rx={3} />
          {[0.25, 0.5, 0.75, 1].map((p) => {
            const y = PT + cH * (1 - p);
            return (
              <g key={p}>
                <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                <text x={PL - 6} y={y + 3.5} textAnchor="end" fontSize={9} fill="#94a3b8" fontFamily="monospace">{fmtK(Math.round(max * p))}</text>
              </g>
            );
          })}
          <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="#cbd5e1" strokeWidth={1.5} />
          {dados.map((d, i) => {
            if (d.n === 0)
              return <text key={i} x={cx(i)} y={PT + cH + 16} textAnchor="middle" fontSize={9.5} fill="#cbd5e1">{nomeMesAbrev(d.mes)}</text>;
            const bh = Math.max(2, (d.media / max) * cH);
            const by = PT + cH - bh;
            const cor = d.media === maxMedia ? "#0f172a" : d.media === minMedia ? "#f43f5e" : "#3b82f6";
            return (
              <g key={i}>
                <rect x={cx(i) - barW / 2} y={by} width={barW} height={bh} fill={cor} rx={3} />
                <text x={cx(i)} y={by - 5} textAnchor="middle" fontSize={8.5} fill="#475569" fontWeight={600}>{fmtK(d.media)}</text>
                <text x={cx(i)} y={PT + cH + 16} textAnchor="middle" fontSize={9.5} fill="#64748b" fontWeight={500}>{nomeMesAbrev(d.mes)}</text>
              </g>
            );
          })}
          <line x1={PL} y1={mediaY} x2={W - PR} y2={mediaY} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4,3" />
        </svg>
      </div>
      <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#0f172a" }} />Mês de pico</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#f43f5e" }} />Mês de vale</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-dashed border-amber-400" />Média geral: {formatNumero(mediaGeral)}</span>
      </div>
    </div>
  );
}

/* ── Heatmap mês × ano ── */
function HeatmapMesAno({ anos, celulas, max }: {
  anos: number[]; celulas: Map<string, number>; max: number;
}) {
  const meses = Array.from({ length: 12 }, (_, i) => i + 1);
  const corDe = (v: number | undefined) =>
    v === undefined ? "transparent" : `rgba(37, 99, 235, ${0.1 + 0.85 * (max > 0 ? v / max : 0)})`;
  return (
    <div className="overflow-x-auto print-avoid">
      <table className="text-xs border-separate" style={{ borderSpacing: 3, width: "100%" }}>
        <thead>
          <tr>
            <th className="text-left text-slate-400 font-semibold uppercase tracking-wider pr-2">Ano</th>
            {meses.map((m) => <th key={m} className="text-center text-slate-400 font-semibold">{nomeMesAbrev(m)}</th>)}
          </tr>
        </thead>
        <tbody>
          {anos.map((ano) => (
            <tr key={ano}>
              <td className="text-slate-700 font-bold pr-2 whitespace-nowrap">{ano}</td>
              {meses.map((m) => {
                const v = celulas.get(`${ano}-${m}`);
                const forte = v !== undefined && max > 0 && v / max > 0.6;
                return (
                  <td key={m} className="text-center rounded" style={{ backgroundColor: corDe(v), height: 32, minWidth: 42 }}>
                    <span className={`tabular-nums font-semibold ${v === undefined ? "text-slate-200" : forte ? "text-white" : "text-slate-700"}`}>
                      {v === undefined ? "·" : fmtK(v)}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
