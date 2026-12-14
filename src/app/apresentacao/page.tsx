"use client";

// ============================================================================
// MODO APRESENTAÇÃO — deck em tela cheia, tema "boardroom" escuro.
// Monta slides a partir dos mesmos dados dos Relatórios e oferece três telas de
// comparação (períodos, produtos, grupos e supervisores).
// Navegação manual (setas/clique)
// + auto-play opcional. Botões na tela e atalhos de teclado.
// ============================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/Store";
import { criarDimensao, type Dimensao, type Rotulos } from "@/lib/dimensoes";
import { formatNumero, formatPercent } from "@/lib/format";
import { nomeMes, nomeMesAbrev, competenciaPorExtenso } from "@/lib/competencia";
import type { RelatorioImportado } from "@/lib/types";

const SEM = "__sem__";

// ─── Tooltip estilizado compartilhado (hover de pontos/barras) ───
interface TipLinha { k?: string; v: string; cor?: string }
interface TipData { titulo: string; linhas: TipLinha[] }
const TooltipCtx = createContext<{ show: (d: TipData, x: number, y: number) => void; hide: () => void }>({ show: () => {}, hide: () => {} });
function useTip() { return useContext(TooltipCtx); }

function TooltipHost({ children }: { children: React.ReactNode }) {
  const [tip, setTip] = useState<{ d: TipData; x: number; y: number } | null>(null);
  const show = useCallback((d: TipData, x: number, y: number) => setTip({ d, x, y }), []);
  const hide = useCallback(() => setTip(null), []);
  // Some o tooltip ao navegar (clique/teclado) — senão ele "gruda" ao trocar de slide,
  // já que o elemento com onMouseLeave é desmontado sem disparar o evento.
  useEffect(() => {
    const limpar = () => setTip(null);
    window.addEventListener("click", limpar, true);
    window.addEventListener("keydown", limpar, true);
    window.addEventListener("wheel", limpar, true);
    return () => {
      window.removeEventListener("click", limpar, true);
      window.removeEventListener("keydown", limpar, true);
      window.removeEventListener("wheel", limpar, true);
    };
  }, []);
  const left = tip ? Math.min(tip.x + 16, (typeof window !== "undefined" ? window.innerWidth : 1920) - 300) : 0;
  const top = tip ? Math.min(tip.y + 16, (typeof window !== "undefined" ? window.innerHeight : 1080) - 180) : 0;
  return (
    <TooltipCtx.Provider value={{ show, hide }}>
      {children}
      {tip && (
        <div className="fixed z-[80] pointer-events-none rounded-xl px-3.5 py-2.5 shadow-2xl aprez-in-fade"
          style={{ left, top, maxWidth: 300, background: "#0b1326", border: "1px solid rgba(255,255,255,0.16)", boxShadow: "0 10px 40px rgba(0,0,0,0.5)" }}>
          <div className="text-sm font-bold text-white mb-1.5 whitespace-nowrap">{tip.d.titulo}</div>
          <div className="space-y-1">
            {tip.d.linhas.map((l, i) => (
              <div key={i} className="flex items-center justify-between gap-5 text-sm whitespace-nowrap">
                <span className="text-slate-400 flex items-center gap-1.5">
                  {l.cor && <span className="w-2.5 h-2.5 rounded-sm" style={{ background: l.cor }} />}{l.k}
                </span>
                <span className="font-bold tabular-nums" style={{ color: l.cor ?? "#fff" }}>{l.v}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </TooltipCtx.Provider>
  );
}

type Unidade = "mes" | "bimestre" | "trimestre" | "semestre" | "ano";
interface Periodo { key: string; label: string; curto: string; meses: MesInfo[]; }

interface MesInfo { comp: string; mes: number; ano: number; rel: RelatorioImportado; }
interface LinhaProduto { cod: string; produto: string; supKey: string; porMes: number[]; total: number; }
interface PorMes { info: MesInfo; porSup: Map<string, number>; total: number; }
interface Familia { nome: string; total: number; variacoes: LinhaProduto[]; porMes: number[]; }

/**
 * Família/base de um produto: trecho inicial do nome até a primeira "variação"
 * (token com dígito — medida/calibre como 1", 3/4, C.01, 08" — ou separador X).
 * Ex.: "DOBRADICA PORTEIRA C.01" → "DOBRADICA PORTEIRA";
 *      "TORQUES ARMADOR 14\" PREMIUM" → "TORQUES ARMADOR".
 */
function familiaDe(nome: string): string {
  const toks = nome.trim().split(/\s+/);
  const out: string[] = [];
  for (const t of toks) {
    if (/\d/.test(t)) break;
    if (t === "X" || t === "-" || t === "–") break;
    out.push(t);
  }
  const base = out.join(" ").replace(/[/\-\s]+$/, "").trim();
  return base || toks[0] || nome;
}

function agruparFamilias(produtos: LinhaProduto[], nMeses: number): Familia[] {
  const m = new Map<string, Familia>();
  for (const p of produtos) {
    const nome = familiaDe(p.produto);
    let f = m.get(nome);
    if (!f) { f = { nome, total: 0, variacoes: [], porMes: Array(nMeses).fill(0) }; m.set(nome, f); }
    f.total += p.total;
    f.variacoes.push(p);
    p.porMes.forEach((v, i) => { f!.porMes[i] += v; });
  }
  return Array.from(m.values()).sort((a, b) => b.total - a.total);
}
interface Stats {
  porMes: PorMes[];
  totalGeral: number;
  mediaMensal: number;
  melhorMesIdx: number;
  totalPorSup: Map<string, number>;
  chaves: string[];
  produtos: LinhaProduto[];
  slope: number;
  variacaoPeriodo: number;
  paretoCount: number;
  // indicadores analíticos
  desvio: number;            // desvio-padrão da produção mensal
  cv: number;                // coeficiente de variação (desvio / média)
  mediaMovel: number[];      // média móvel de 3 meses (trailing)
  forecast: number;          // projeção do próximo mês (regressão linear)
  mom: number | null;        // variação último mês vs anterior
  yoy: number | null;        // variação último mês vs mesmo mês do ano anterior
  momentum: number | null;   // últimos 3 meses vs 3 meses anteriores
  cagr: number | null;       // taxa de crescimento média por mês
  acumulado: number[];       // produção acumulada
  pico: number;              // maior produção mensal
}

function compDe(mes: number, ano: number) { return `${String(mes).padStart(2, "0")}/${ano}`; }
function porSupDoRel(rel: RelatorioImportado, mapa: Record<string, string>) {
  const m = new Map<string, number>();
  for (const it of rel.itens) {
    const k = mapa[it.cod] ?? SEM;
    m.set(k, (m.get(k) ?? 0) + it.producao);
  }
  return m;
}
function fmtK(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (n >= 10_000) return `${Math.round(n / 1_000)}k`;
  return formatNumero(n);
}
function capitalizar(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

function computeStats(meses: MesInfo[], mapa: Record<string, string>): Stats {
  const porMes: PorMes[] = meses.map((mi) => ({
    info: mi,
    porSup: porSupDoRel(mi.rel, mapa),
    total: mi.rel.itens.reduce((s, i) => s + i.producao, 0),
  }));
  const totalPorSup = new Map<string, number>();
  for (const pm of porMes) for (const [k, v] of pm.porSup) totalPorSup.set(k, (totalPorSup.get(k) ?? 0) + v);
  const totalGeral = Array.from(totalPorSup.values()).reduce((s, v) => s + v, 0);
  const chaves = Array.from(totalPorSup.keys()).filter((k) => (totalPorSup.get(k) ?? 0) > 0);
  chaves.sort((a, b) => {
    if (a === SEM) return 1; if (b === SEM) return -1;
    return (totalPorSup.get(b) ?? 0) - (totalPorSup.get(a) ?? 0);
  });
  const prodMap = new Map<string, LinhaProduto>();
  meses.forEach((mi, idx) => {
    for (const it of mi.rel.itens) {
      let e = prodMap.get(it.cod);
      if (!e) { e = { cod: it.cod, produto: it.produto, supKey: mapa[it.cod] ?? SEM, porMes: Array(meses.length).fill(0), total: 0 }; prodMap.set(it.cod, e); }
      e.produto = it.produto; e.supKey = mapa[it.cod] ?? SEM;
      e.porMes[idx] += it.producao; e.total += it.producao;
    }
  });
  const produtos = Array.from(prodMap.values()).sort((a, b) => b.total - a.total);
  const totais = porMes.map((p) => p.total);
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
  let acumP = 0, paretoCount = 0;
  for (const p of produtos) { acumP += p.total; paretoCount++; if (totalGeral > 0 && acumP / totalGeral >= 0.8) break; }

  // ── indicadores analíticos ──
  const desvio = n > 0 ? Math.sqrt(totais.reduce((s, v) => s + (v - mediaMensal) ** 2, 0) / n) : 0;
  const cv = mediaMensal > 0 ? desvio / mediaMensal : 0;
  const mediaMovel = totais.map((_, i) => {
    const ini = Math.max(0, i - 2);
    const janela = totais.slice(ini, i + 1);
    return Math.round(janela.reduce((s, v) => s + v, 0) / janela.length);
  });
  const xMed = (n - 1) / 2;
  const intercept = mediaMensal - slope * xMed;
  const forecast = n >= 2 ? Math.max(0, Math.round(intercept + slope * n)) : (totais[n - 1] ?? 0);
  const mom = n >= 2 && totais[n - 2] > 0 ? (totais[n - 1] - totais[n - 2]) / totais[n - 2] : null;

  // YoY: mesmo mês do ano anterior (casa por competência, não por posição)
  let yoy: number | null = null;
  if (n >= 1) {
    const ult = porMes[n - 1].info;
    const ant = porMes.find((p) => p.info.mes === ult.mes && p.info.ano === ult.ano - 1);
    if (ant && ant.total > 0) yoy = (porMes[n - 1].total - ant.total) / ant.total;
  }

  // Momentum: média dos últimos 3 meses vs 3 meses anteriores
  let momentum: number | null = null;
  if (n >= 6) {
    const last3 = totais.slice(n - 3).reduce((s, v) => s + v, 0) / 3;
    const prev3 = totais.slice(n - 6, n - 3).reduce((s, v) => s + v, 0) / 3;
    if (prev3 > 0) momentum = (last3 - prev3) / prev3;
  }

  const cagr = n >= 2 && totais[0] > 0 ? Math.pow(totais[n - 1] / totais[0], 1 / (n - 1)) - 1 : null;
  let run = 0; const acumulado = totais.map((v) => (run += v));
  const pico = n > 0 ? Math.max(...totais) : 0;

  return {
    porMes, totalGeral, mediaMensal, melhorMesIdx, totalPorSup, chaves, produtos, slope, variacaoPeriodo, paretoCount,
    desvio, cv, mediaMovel, forecast, mom, yoy, momentum, cagr, acumulado, pico,
  };
}

/** Indicadores de uma série qualquer (média móvel 3, tendência, projeção). */
function serieStats(vals: number[]) {
  const n = vals.length;
  const media = n ? vals.reduce((s, v) => s + v, 0) / n : 0;
  let slope = 0;
  if (n >= 2) {
    const xm = (n - 1) / 2;
    const num = vals.reduce((s, v, i) => s + (i - xm) * (v - media), 0);
    const den = vals.reduce((s, _, i) => s + (i - xm) ** 2, 0);
    slope = den ? num / den : 0;
  }
  const intercept = media - slope * ((n - 1) / 2);
  const forecast = n >= 2 ? Math.max(0, Math.round(intercept + slope * n)) : Math.round(vals[n - 1] ?? 0);
  const mediaMovel = vals.map((_, i) => {
    const w = vals.slice(Math.max(0, i - 2), i + 1);
    return Math.round(w.reduce((s, v) => s + v, 0) / w.length);
  });
  return { media: Math.round(media), slope, forecast, mediaMovel };
}

/** Agrupa os meses disponíveis em períodos (mês, semestre ou ano). */
function buildPeriodos(meses: MesInfo[], unidade: Unidade): Periodo[] {
  const grupos = new Map<string, Periodo>();
  for (const mi of meses) {
    let key: string, label: string, curto: string, ordem: number;
    if (unidade === "mes") {
      key = mi.comp;
      label = `${capitalizar(nomeMes(mi.mes))} / ${mi.ano}`;
      curto = `${nomeMesAbrev(mi.mes)}/${String(mi.ano).slice(-2)}`;
      ordem = mi.ano * 100 + mi.mes;
    } else if (unidade === "bimestre") {
      const bi = Math.ceil(mi.mes / 2);
      key = `${mi.ano}-B${bi}`;
      label = `${bi}º bimestre / ${mi.ano}`;
      curto = `${bi}ºbim ${String(mi.ano).slice(-2)}`;
      ordem = mi.ano * 10 + bi;
    } else if (unidade === "trimestre") {
      const tri = Math.ceil(mi.mes / 3);
      key = `${mi.ano}-T${tri}`;
      label = `${tri}º trimestre / ${mi.ano}`;
      curto = `${tri}ºtri ${String(mi.ano).slice(-2)}`;
      ordem = mi.ano * 10 + tri;
    } else if (unidade === "semestre") {
      const sem = mi.mes <= 6 ? 1 : 2;
      key = `${mi.ano}-S${sem}`;
      label = `${sem}º semestre / ${mi.ano}`;
      curto = `${sem}ºsem ${String(mi.ano).slice(-2)}`;
      ordem = mi.ano * 10 + sem;
    } else {
      key = `${mi.ano}`;
      label = `Ano ${mi.ano}`;
      curto = String(mi.ano);
      ordem = mi.ano;
    }
    let g = grupos.get(key);
    if (!g) { g = { key, label, curto, meses: [] }; grupos.set(key, g); (g as any)._o = ordem; }
    g.meses.push(mi);
  }
  const arr = Array.from(grupos.values());
  arr.forEach((p) => p.meses.sort((a, b) => a.ano - b.ano || a.mes - b.mes));
  arr.sort((a, b) => (a as any)._o - (b as any)._o);
  return arr;
}

/** Anima a entrada (barras crescendo): false no mount, true no próximo frame. */
function useGrow(): boolean {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(id);
  }, []);
  return grown;
}

// ─── ícones ───
const Ico = {
  play: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4" /></svg>,
  pause: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>,
  close: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>,
};

export default function ApresentacaoPage() {
  const router = useRouter();
  const { relatorios, supervisores, mapa, grupos, mapaGrupos, carregado } = useStore();
  // Dimensões mostradas lado a lado: grupo e supervisor (só as que têm cadastro).
  const dims = useMemo<Dimensao[]>(() => [
    ...(grupos.length > 0 ? [criarDimensao("grupo", grupos, mapaGrupos, "#f87171")] : []),
    ...(supervisores.length > 0 ? [criarDimensao("supervisor", supervisores, mapa, "#f87171")] : []),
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

  // ── Período A (escopo do relatório) + Período B opcional (comparativo) ──
  // Seleção por conjunto de meses (comp "MM/AAAA"), via grade na capa.
  const [mesesA, setMesesA] = useState<Set<string>>(new Set());
  const [compararOn, setCompararOn] = useState<boolean>(false);
  const [mesesB, setMesesB] = useState<Set<string>>(new Set());
  // Filtros do "Período vs período" (id da dimensão -> chave; ausente = todos).
  const [cmpFiltros, setCmpFiltros] = useState<Record<string, string>>({});
  const [familiaSel, setFamiliaSel] = useState<string>("");

  // inicializa A = todo o histórico; B = penúltimo trimestre disponível
  const initRef = useRef(false);
  useEffect(() => {
    if (initRef.current || mesesDisponiveis.length === 0) return;
    initRef.current = true;
    setMesesA(new Set(mesesDisponiveis.map((m) => m.comp)));
    setMesesB(new Set(mesesDisponiveis.slice(0, Math.min(3, mesesDisponiveis.length)).map((m) => m.comp)));
  }, [mesesDisponiveis]);

  const mesesSel = useMemo<MesInfo[]>(() => {
    if (mesesDisponiveis.length === 0) return [];
    const sel = mesesDisponiveis.filter((m) => mesesA.has(m.comp));
    return sel.length > 0 ? sel : mesesDisponiveis;
  }, [mesesDisponiveis, mesesA]);
  const mesesBSel = useMemo<MesInfo[]>(() => mesesDisponiveis.filter((m) => mesesB.has(m.comp)), [mesesDisponiveis, mesesB]);

  const stats = useMemo(() => computeStats(mesesSel, mapa), [mesesSel, mapa]);
  const anosMultiplos = useMemo(() => new Set(mesesSel.map((m) => m.ano)).size > 1, [mesesSel]);

  const podeComparar = compararOn && mesesSel.length > 0 && mesesBSel.length > 0;
  // Stats do Período B (só quando comparando) — usados nos slides em modo A vs B.
  const statsB = useMemo(() => (podeComparar ? computeStats(mesesBSel, mapa) : null), [podeComparar, mesesBSel, mapa]);
  const anosMultiplosB = useMemo(() => new Set(mesesBSel.map((m) => m.ano)).size > 1, [mesesBSel]);
  // Stats de cada dimensão (grupo, supervisor) nos períodos A e B.
  const visoes = useMemo(() => dims.map((d) => ({
    d,
    stats: computeStats(mesesSel, d.mapa),
    statsB: podeComparar ? computeStats(mesesBSel, d.mapa) : null,
  })), [dims, mesesSel, mesesBSel, podeComparar]);

  // ── deck ── (kicker/titulo ficam no header FIXO; full = slide sem header padrão)
  type SlideDef = { id: string; kicker?: string; titulo?: string; full?: boolean; render: () => React.ReactNode };
  const slides = useMemo<SlideDef[]>(() => {
    const arr: SlideDef[] = [];
    arr.push({ id: "capa", full: true, render: () => <SlideCapa stats={stats} mesesSel={mesesSel} mesesBSel={mesesBSel} meses={mesesDisponiveis} mesesA={mesesA} setMesesA={setMesesA} comparar={compararOn} setComparar={setCompararOn} mesesB={mesesB} setMesesB={setMesesB} /> });
    const cmp = podeComparar && statsB ? { statsB, anosMultiplosB, lblA: periodoTexto(mesesSel), lblB: periodoTexto(mesesBSel) } : undefined;
    const kCmp = cmp ? " · A vs B" : "";
    if (mesesSel.length >= 2) arr.push({ id: "evolucao", kicker: "Linha do tempo · análise" + kCmp, titulo: cmp ? "Evolução · A vs B" : "Evolução e tendência", render: () => cmp ? <SlideEvolucaoCmp stats={stats} anosMultiplos={anosMultiplos} cmp={cmp} /> : <SlideEvolucao stats={stats} anosMultiplos={anosMultiplos} /> });
    if (mesesSel.length >= 3) arr.push({ id: "diagnostico", kicker: "Leitura analítica", titulo: "Diagnóstico do período", render: () => <SlideDiagnostico stats={stats} mesesSel={mesesSel} visoes={visoes} /> });
    if (stats.produtos.length > 0) arr.push({ id: "ranking", kicker: "Ranking" + kCmp, titulo: cmp ? "Top produtos · A vs B" : "Ranking de produtos", render: () => cmp ? <SlideRankingCmp stats={stats} cmp={cmp} dims={dims} /> : <SlideRanking stats={stats} dims={dims} /> });
    if (stats.produtos.length >= 2) arr.push({ id: "familia", kicker: "Composição · agrupamento" + kCmp, titulo: cmp ? "Famílias · A vs B" : "Análise por família", render: () => cmp ? <SlideFamiliasCmp stats={stats} cmp={cmp} sel={familiaSel} setSel={setFamiliaSel} /> : <SlideFamilias stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} sel={familiaSel} setSel={setFamiliaSel} /> });
    // Um slide por dimensão: Grupos, depois Supervisores.
    for (const { d, stats: sd, statsB: sdB } of visoes) {
      if (sd.chaves.length === 0) continue;
      const cmpD = cmp && sdB ? { ...cmp, statsB: sdB } : undefined;
      arr.push({ id: d.id, kicker: `${d.rot.Plural} · participação e evolução` + kCmp, titulo: cmpD ? `${d.rot.Plural} · A vs B` : d.rot.Plural, render: () => cmpD ? <SlideSupervisoresCmp stats={sd} anosMultiplos={anosMultiplos} cmp={cmpD} rot={d.rot} nomeSup={d.nome} corSup={d.cor} /> : <SlideSupervisores stats={sd} mesesSel={mesesSel} anosMultiplos={anosMultiplos} nomeSup={d.nome} corSup={d.cor} /> });
    }
    if (podeComparar) arr.push({ id: "cmp-periodo", kicker: "Comparativo · A vs B", titulo: "Período vs período", render: () => <SlideCmpPeriodo mesesA={mesesSel} mesesB={mesesBSel} dims={dims} filtros={cmpFiltros} setFiltros={setCmpFiltros} /> });
    arr.push({ id: "fim", full: true, render: () => <SlideFim stats={stats} mesesSel={mesesSel} /> });
    return arr;
  }, [stats, statsB, anosMultiplosB, mesesSel, mesesBSel, mesesDisponiveis, anosMultiplos, dims, visoes, mesesA, mesesB, compararOn, podeComparar, cmpFiltros, familiaSel]);

  const [idx, setIdx] = useState(0);
  const total = slides.length;
  const clampedIdx = Math.min(idx, total - 1);
  const slide = slides[clampedIdx];

  const irPara = useCallback((n: number) => setIdx(() => Math.max(0, Math.min(total - 1, n))), [total]);
  const prox = useCallback(() => setIdx((i) => (i + 1 < total ? i + 1 : i)), [total]);
  const ant = useCallback(() => setIdx((i) => (i > 0 ? i - 1 : 0)), []);

  const sair = useCallback(() => { router.push("/relatorios"); }, [router]);

  // Responsivo: escala a fonte-raiz pelo viewport (tudo usa rem → deck inteiro vira relativo).
  useEffect(() => {
    const prev = document.documentElement.style.fontSize;
    const aplicar = () => {
      const f = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      document.documentElement.style.fontSize = `${Math.max(10, Math.min(19, 18 * f))}px`;
    };
    aplicar();
    window.addEventListener("resize", aplicar);
    return () => { window.removeEventListener("resize", aplicar); document.documentElement.style.fontSize = prev; };
  }, []);

  // atalhos de teclado (tela cheia fica por conta do F11 do Windows)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      switch (e.key) {
        case "ArrowRight": case "PageDown": case " ": e.preventDefault(); prox(); break;
        case "ArrowLeft": case "PageUp": e.preventDefault(); ant(); break;
        case "Home": irPara(0); break;
        case "End": irPara(total - 1); break;
        case "Escape": sair(); break;
        default:
          if (/^[1-9]$/.test(e.key)) irPara(parseInt(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prox, ant, irPara, total, sair]);

  // ── estados de carregamento / vazio ──
  if (!carregado) {
    return <div className="aprez-root fixed inset-0 z-[60] flex items-center justify-center" style={{ background: "var(--aprez-bg)" }}>
      <div className="text-slate-400 text-lg aprez-in-fade">Carregando dados…</div>
    </div>;
  }
  if (mesesDisponiveis.length === 0) {
    return <div className="aprez-root fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5" style={{ background: "var(--aprez-bg)" }}>
      <div className="text-6xl opacity-30">📊</div>
      <div className="text-slate-200 text-2xl font-bold">Nenhum dado para apresentar</div>
      <div className="text-slate-400">Envie ao menos um PDF de produção na tela de Arquivos.</div>
      <button onClick={sair} className="aprez-ctrl px-5 py-2.5 mt-2 !rounded-lg">Voltar</button>
    </div>;
  }

  return (
    <TooltipHost>
    <div className="aprez-root fixed inset-0 z-[60] flex flex-col select-none" style={{ background: "var(--aprez-bg)", color: "#f8fafc" }}>
      {/* brilho de fundo */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-[44rem] h-[44rem] rounded-full opacity-[0.13] blur-3xl" style={{ background: "radial-gradient(circle, #599cff, transparent 70%)" }} />
        <div className="absolute -bottom-52 -left-40 w-[40rem] h-[40rem] rounded-full opacity-[0.10] blur-3xl" style={{ background: "radial-gradient(circle, #a78bfa, transparent 70%)" }} />
      </div>

      {/* topo: marca + indicador + saída (sempre no mesmo lugar) */}
      <header className="relative shrink-0 flex items-center justify-between px-8 md:px-16 lg:px-24 pt-5">
        <div className="flex items-center gap-3">
          <div className="bg-white rounded-md p-1.5 shadow-lg">
            <img src="/assets/logo_sr.png" alt="São Romão" className="h-6 w-auto" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">Relatório de Produção</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm tabular-nums text-slate-400 font-semibold">{clampedIdx + 1} <span className="text-slate-600">/ {total}</span></span>
          <button onClick={sair} title="Sair (Esc)" className="aprez-ctrl w-9 h-9 opacity-40 hover:opacity-100">{Ico.close}</button>
        </div>
      </header>

      {/* faixa de TÍTULO fixa (sobre-título + título no mesmo lugar em todo slide) */}
      {!slide?.full && (
        <div className="relative shrink-0 px-8 md:px-16 lg:px-24 pt-4 pb-3">
          <div key={`t${clampedIdx}`} className="aprez-in-fade">
            <div className="text-xs md:text-sm font-bold uppercase tracking-[0.3em] text-[color:var(--aprez-accent)] mb-2">{slide?.kicker}</div>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight text-white leading-none">{slide?.titulo}</h2>
          </div>
        </div>
      )}

      {/* corpo do slide (navegação só pelas setas do teclado).
          Ancorado no topo e preenchendo a altura: o conteúdo NÃO é centralizado
          verticalmente (evita o layout "pular" entre slides) e cada slide cresce
          para ocupar o espaço livre (flex-1) — assim não sobra buraco nem corta. */}
      <main className="relative flex-1 min-h-0 overflow-hidden px-8 md:px-16 lg:px-24 pb-3 flex flex-col">
        <div key={clampedIdx} className={`w-full flex-1 min-h-0 flex flex-col ${slide?.full ? "max-w-[1600px] mx-auto justify-center" : ""}`}>
          {slide?.render()}
        </div>
      </main>

      {/* rodapé: só o indicador de páginas */}
      <footer className="relative shrink-0 px-8 pb-5 pt-2 flex items-center justify-center">
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {slides.map((s, i) => (
            <button key={s.id} onClick={() => irPara(i)} title={`Slide ${i + 1}`}
              className="h-2 rounded-full transition-all"
              style={{ width: i === clampedIdx ? 26 : 8, background: i === clampedIdx ? "var(--aprez-accent)" : "rgba(255,255,255,0.22)" }} />
          ))}
        </div>
      </footer>
    </div>
    </TooltipHost>
  );
}

/* ═══════════════════════════ Blocos reutilizáveis ═══════════════════════════ */

function periodoTexto(meses: MesInfo[]): string {
  if (meses.length === 0) return "—";
  const a = meses[0], b = meses[meses.length - 1];
  if (meses.length === 1) return competenciaPorExtenso(a.mes, a.ano);
  if (a.ano === b.ano) return `${capitalizar(nomeMes(a.mes))} a ${capitalizar(nomeMes(b.mes))} de ${a.ano}`;
  return `${competenciaPorExtenso(a.mes, a.ano)} — ${competenciaPorExtenso(b.mes, b.ano)}`;
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <div className="text-xs md:text-sm font-bold uppercase tracking-[0.3em] text-[color:var(--aprez-accent)] mb-3 aprez-in">{children}</div>;
}
function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="text-3xl md:text-5xl font-black tracking-tight text-white mb-6 md:mb-8 aprez-in" style={{ animationDelay: "0.05s" }}>{children}</h2>;
}
function Delta({ pct, className = "" }: { pct: number; className?: string }) {
  const pos = pct >= 0;
  return <span className={`tabular-nums font-bold whitespace-nowrap inline-block ${pos ? "text-emerald-400" : "text-rose-400"} ${className}`}>{pos ? "▲" : "▼"} {formatPercent(Math.abs(pct))}</span>;
}

/* ─── Seletor de período em grade (3 colunas × 4 linhas; linha = trimestre; ano no topo) ─── */
function SeletorGrid({ titulo, cor, sel, setSel, meses }: {
  titulo: string; cor: string; sel: Set<string>; setSel: (s: Set<string>) => void; meses: MesInfo[];
}) {
  const anos = useMemo(() => Array.from(new Set(meses.map((m) => m.ano))).sort((a, b) => a - b), [meses]);
  const dispo = useMemo(() => new Set(meses.map((m) => m.comp)), [meses]);
  const [ano, setAno] = useState<number>(anos[anos.length - 1] ?? 2026);
  useEffect(() => { if (anos.length && !anos.includes(ano)) setAno(anos[anos.length - 1]); }, [anos, ano]);
  const compDe2 = (mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;
  const idxAno = anos.indexOf(ano);
  const mesesTri = (tri: number) => [tri * 3 - 2, tri * 3 - 1, tri * 3].map(compDe2).filter((c) => dispo.has(c));
  const toggleMes = (mes: number) => { const c = compDe2(mes); if (!dispo.has(c)) return; const n = new Set(sel); n.has(c) ? n.delete(c) : n.add(c); setSel(n); };
  // Clicar no trimestre ativa/desativa os meses daquele trimestre do ano exibido (aditivo).
  const toggleTri = (tri: number) => { const ms = mesesTri(tri); if (!ms.length) return; const n = new Set(sel); const todos = ms.every((c) => n.has(c)); ms.forEach((c) => todos ? n.delete(c) : n.add(c)); setSel(n); };

  return (
    <div className="rounded-2xl border p-4" style={{ background: "var(--aprez-surface)", borderColor: cor + "66" }}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs uppercase tracking-widest font-bold" style={{ color: cor }}>{titulo}</span>
        <div className="flex items-center gap-1.5">
          <button onClick={() => setAno(anos[Math.max(0, idxAno - 1)])} disabled={idxAno <= 0} className="aprez-ctrl w-7 h-7 text-base leading-none">‹</button>
          <span className="text-lg font-black text-white tabular-nums w-14 text-center">{ano}</span>
          <button onClick={() => setAno(anos[Math.min(anos.length - 1, idxAno + 1)])} disabled={idxAno >= anos.length - 1} className="aprez-ctrl w-7 h-7 text-base leading-none">›</button>
        </div>
      </div>
      <div className="space-y-1.5">
        {[1, 2, 3, 4].map((tri) => {
          const ms = mesesTri(tri);
          const triAtivo = ms.length > 0 && ms.every((c) => sel.has(c));
          return (
            <div key={tri} className="flex items-center gap-1.5">
              <button onClick={() => toggleTri(tri)} disabled={ms.length === 0} title={`${tri}º trimestre (selecionar linha)`}
                className="shrink-0 w-9 h-9 rounded-lg text-xs font-bold transition-colors disabled:opacity-25"
                style={triAtivo ? { background: cor, color: "#06121f" } : { background: "rgba(255,255,255,0.05)", color: "#94a3b8", border: "1px solid rgba(255,255,255,0.1)" }}>
                T{tri}
              </button>
              <div className="grid grid-cols-3 gap-1.5 flex-1">
                {[tri * 3 - 2, tri * 3 - 1, tri * 3].map((mes) => {
                  const c = compDe2(mes), has = dispo.has(c), on = sel.has(c);
                  return (
                    <button key={mes} onClick={() => toggleMes(mes)} disabled={!has}
                      className="h-9 rounded-lg text-sm font-bold transition-colors"
                      style={!has ? { background: "rgba(255,255,255,0.02)", color: "#3a4151", cursor: "not-allowed" }
                        : on ? { background: cor, color: "#06121f" }
                          : { background: "rgba(255,255,255,0.05)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)" }}>
                      {nomeMesAbrev(mes)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-3 text-xs">
        <span className="text-slate-500 tabular-nums">{sel.size} {sel.size === 1 ? "mês" : "meses"}</span>
        <span className="flex gap-1.5">
          <button onClick={() => setSel(new Set(meses.map((m) => m.comp)))} className="aprez-chip !py-1 !px-2.5 !text-xs">Tudo</button>
          <button onClick={() => setSel(new Set())} className="aprez-chip !py-1 !px-2.5 !text-xs">Limpar</button>
        </span>
      </div>
    </div>
  );
}

/* ─── Slide: Capa (define Período A = relatório; Período B opcional = comparativo) ─── */
function SlideCapa({ stats, mesesSel, mesesBSel, meses, mesesA, setMesesA, comparar, setComparar, mesesB, setMesesB }: {
  stats: Stats; mesesSel: MesInfo[]; mesesBSel: MesInfo[]; meses: MesInfo[];
  mesesA: Set<string>; setMesesA: (s: Set<string>) => void; comparar: boolean; setComparar: (b: boolean) => void;
  mesesB: Set<string>; setMesesB: (s: Set<string>) => void;
}) {
  return (
    <div className="grid lg:grid-cols-[1.1fr_minmax(360px,420px)] gap-10 lg:gap-16 items-center">
      {/* manchete */}
      <div className="text-center lg:text-left">
        <div className="text-xs md:text-sm font-bold uppercase tracking-[0.3em] text-[color:var(--aprez-accent)] mb-4 aprez-in">São Romão · Apresentação executiva</div>
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-black tracking-tighter text-white leading-[0.95] aprez-in" style={{ animationDelay: "0.05s" }}>
          {periodoTexto(mesesSel)}
        </h1>
        <div className="mt-8 md:mt-12 flex flex-col sm:flex-row sm:items-end gap-6 sm:gap-14 aprez-in justify-center lg:justify-start" style={{ animationDelay: "0.18s" }}>
          <div>
            <div className="text-sm uppercase tracking-widest text-slate-400 mb-1">Produção total</div>
            <div className="text-5xl md:text-7xl font-black text-white tabular-nums leading-none">{formatNumero(stats.totalGeral)}</div>
            <div className="text-slate-400 mt-2">peças no período</div>
          </div>
        </div>
        {comparar && mesesBSel.length > 0 && (
          <div className="mt-6 text-slate-400 aprez-in-fade">
            Comparando <strong className="text-white">{periodoTexto(mesesSel)}</strong> com <strong className="text-emerald-400">{periodoTexto(mesesBSel)}</strong>
          </div>
        )}
      </div>

      {/* seletores em grade */}
      <div className="space-y-3 w-full aprez-in" style={{ animationDelay: "0.28s" }}>
        <SeletorGrid titulo="Período A · relatório" cor="#599cff" sel={mesesA} setSel={setMesesA} meses={meses} />
        <button onClick={() => setComparar(!comparar)}
          className="aprez-chip w-full flex items-center justify-center gap-2 !py-2.5" data-on={comparar}>
          <span className="text-base leading-none">{comparar ? "☑" : "☐"}</span> Comparar com um Período B
        </button>
        {comparar && <SeletorGrid titulo="Período B · comparar" cor="#34d399" sel={mesesB} setSel={setMesesB} meses={meses} />}
      </div>
    </div>
  );
}

function rotuloCV(cv: number) { return cv < 0.1 ? "Muito estável" : cv < 0.2 ? "Estável" : cv < 0.35 ? "Moderada" : "Alta variação"; }
function corCresc(v: number) { return v >= 0 ? "#34d399" : "#f87171"; }
const sinalPct = (v: number) => `${v >= 0 ? "+" : ""}${formatPercent(v)}`;

/* ─── Medidor semicircular (só o arco; rótulo vai por fora) ─── */
function Gauge({ frac, cor }: { frac: number; cor: string }) {
  const grown = useGrow();
  const r = 56, circ = Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  return (
    <svg viewBox="0 0 150 82" style={{ width: 200, height: 110 }}>
      <path d="M19 78 A56 56 0 0 1 131 78" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth={13} strokeLinecap="round" />
      <path d="M19 78 A56 56 0 0 1 131 78" fill="none" stroke={cor} strokeWidth={13} strokeLinecap="round"
        strokeDasharray={`${(grown ? f : 0) * circ} ${circ}`} className="aprez-grow" />
      <text x={75} y={72} textAnchor="middle" fontSize={20} fontWeight={800} fill="#fff">{Math.round(f * 100)}<tspan fontSize={11} fill="#64748b">%</tspan></text>
    </svg>
  );
}

const INS_COR: Record<string, string> = { verde: "#34d399", vermelho: "#f87171", amarelo: "#fbbf24", azul: "#599cff", roxo: "#a78bfa" };

/* ─── Slide: Diagnóstico (leitura analítica) ─── */
function SlideDiagnostico({ stats, mesesSel, visoes }: { stats: Stats; mesesSel: MesInfo[]; visoes: { d: Dimensao; stats: Stats }[] }) {
  const slopeMes = Math.round(stats.slope);
  const melhor = stats.melhorMesIdx >= 0 ? mesesSel[stats.melhorMesIdx] : null;
  const ins: { cor: string; texto: React.ReactNode }[] = [];

  ins.push({ cor: "azul", texto: <>Produção média de <b className="text-white">{formatNumero(stats.mediaMensal)}</b> peças/mês ao longo de <b className="text-white">{stats.porMes.length}</b> {stats.porMes.length === 1 ? "mês" : "meses"} (média móvel 3m em <b className="text-white">{formatNumero(stats.mediaMovel[stats.mediaMovel.length - 1] ?? 0)}</b>).</> });
  ins.push({ cor: stats.slope >= 0 ? "verde" : "vermelho", texto: <>Produção em tendência {stats.slope >= 0 ? "de alta" : "de queda"} (<b className="text-white">{slopeMes >= 0 ? "+" : ""}{formatNumero(slopeMes)}</b>/mês). Projeção de <b className="text-white">{formatNumero(stats.forecast)}</b> peças no próximo mês.</> });
  if (stats.momentum !== null) ins.push({ cor: stats.momentum >= 0 ? "verde" : "vermelho", texto: <>Momentum {stats.momentum >= 0 ? "positivo" : "negativo"}: últimos 3 meses <b className="text-white">{sinalPct(stats.momentum)}</b> vs o trimestre anterior.</> });
  if (stats.mom !== null) ins.push({ cor: stats.mom >= 0 ? "verde" : "vermelho", texto: <>No último mês, a produção {stats.mom >= 0 ? "subiu" : "caiu"} <b className="text-white">{formatPercent(Math.abs(stats.mom))}</b> ante o anterior.</> });
  if (stats.yoy !== null) ins.push({ cor: stats.yoy >= 0 ? "verde" : "vermelho", texto: <>Comparação anual (YoY): <b className="text-white">{sinalPct(stats.yoy)}</b> frente ao mesmo mês do ano passado.</> });
  ins.push({ cor: "amarelo", texto: <>Consistência <b className="text-white">{rotuloCV(stats.cv)}</b> — CV de {formatPercent(stats.cv)} (desvio de {formatNumero(Math.round(stats.desvio))} peças/mês).</> });
  ins.push({ cor: "azul", texto: <>Concentração: <b className="text-white">{stats.paretoCount}</b> produto{stats.paretoCount !== 1 ? "s" : ""} respondem por 80% do volume (Pareto).</> });
  if (melhor) ins.push({ cor: "roxo", texto: <>Pico de produção em <b className="text-white">{capitalizar(nomeMes(melhor.mes))}</b>: <b className="text-white">{formatNumero(stats.pico)}</b> peças.</> });
  for (const { d, stats: sd } of visoes) {
    const lider = sd.chaves.find((k) => k !== SEM);
    if (lider) ins.push({ cor: "azul", texto: <><b className="text-white">{d.nome(lider)}</b> concentra {formatPercent((sd.totalPorSup.get(lider) ?? 0) / Math.max(sd.totalGeral, 1))} da produção entre os {d.rot.plural}.</> });
  }

  const consistencia = Math.max(0, 1 - stats.cv);
  const corCV = stats.cv < 0.2 ? "#34d399" : stats.cv < 0.35 ? "#fbbf24" : "#f87171";

  // Painel de performance (preenche o medidor com mais métricas)
  const mmUlt = stats.mediaMovel[stats.mediaMovel.length - 1] ?? 0;
  const metricas: { rotulo: string; valor: string; cor?: string }[] = [
    { rotulo: "Projeção próx.", valor: formatNumero(stats.forecast), cor: "#34d399" },
    { rotulo: "Média móvel 3m", valor: formatNumero(mmUlt) },
    { rotulo: "Tendência", valor: `${slopeMes >= 0 ? "+" : ""}${formatNumero(slopeMes)}/mês`, cor: corCresc(stats.slope) },
    { rotulo: "Desvio (σ)", valor: formatNumero(Math.round(stats.desvio)) },
    { rotulo: "Pico mensal", valor: formatNumero(stats.pico) },
    { rotulo: "Média mensal", valor: formatNumero(stats.mediaMensal) },
  ];
  if (stats.momentum !== null) metricas.push({ rotulo: "Momentum 3m", valor: sinalPct(stats.momentum), cor: corCresc(stats.momentum) });
  if (stats.mom !== null) metricas.push({ rotulo: "Var. mês (MoM)", valor: sinalPct(stats.mom), cor: corCresc(stats.mom) });
  if (stats.yoy !== null) metricas.push({ rotulo: "Var. ano (YoY)", valor: sinalPct(stats.yoy), cor: corCresc(stats.yoy) });

  return (
    <div className="h-full flex flex-col">
      <div className="grid lg:grid-cols-3 gap-5 flex-1 min-h-0">
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3 auto-rows-fr min-h-0">
          {ins.map((x, i) => (
            <div key={i} className="aprez-in rounded-xl border-l-4 pr-4 pl-4 py-3.5 text-[15px] leading-relaxed text-slate-300 flex items-center"
              style={{ animationDelay: `${0.08 + i * 0.06}s`, borderColor: INS_COR[x.cor], background: "var(--aprez-surface)" }}>
              <span>{x.texto}</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border p-5 md:p-6 flex flex-col aprez-in-scale min-h-0" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.2s" }}>
          <div className="flex flex-col items-center gap-2 shrink-0">
            <Gauge frac={consistencia} cor={corCV} />
            <div className="text-center -mt-1">
              <div className="text-xl font-black" style={{ color: corCV }}>{rotuloCV(stats.cv)}</div>
              <div className="text-xs uppercase tracking-widest text-slate-500 mt-0.5">Consistência · CV {formatPercent(stats.cv)}</div>
            </div>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-x-4 gap-y-2 content-center pt-3 mt-3 border-t" style={{ borderColor: "var(--aprez-border)" }}>
            {metricas.map((m) => (
              <div key={m.rotulo} className="flex flex-col">
                <div className="text-[11px] uppercase tracking-widest text-slate-500">{m.rotulo}</div>
                <div className="text-xl md:text-2xl font-black tabular-nums leading-tight" style={{ color: m.cor ?? "#fff" }}>{m.valor}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Barras empilhadas (composição por supervisor) ─── */
function BarrasEmpilhadas({ rotulos, segmentos, max, grown, height = 220, large = false, media, fitH, variacao, rotuloSeg }: {
  rotulos: string[];
  segmentos: { key: string; color: string; valores: number[] }[];
  max: number; grown: boolean; height?: number; large?: boolean; media?: number; fitH?: number | string;
  variacao?: boolean; rotuloSeg?: (key: string) => string;
}) {
  const uid = React.useId().replace(/[:]/g, "");
  const { show, hide } = useTip();
  const n = Math.max(rotulos.length, 1);
  const W = Math.max(large ? 680 : 300, n * (large ? 100 : 82));
  const H = height, PL = large ? 72 : 46, PR = 16, PT = variacao ? 44 : 30, PB = 34;
  const cW = W - PL - PR, cH = H - PT - PB;
  const slot = cW / n, barW = Math.min(slot * 0.62, large ? 74 : 56);
  const cx = (i: number) => PL + i * slot + slot / 2;
  const yTop = (v: number) => PT + cH * (1 - v / max);
  const totais = rotulos.map((_, i) => segmentos.reduce((s, seg) => s + (seg.valores[i] || 0), 0));
  const tip = (i: number): TipData => {
    const linhas: TipLinha[] = [{ k: "Total", v: `${formatNumero(totais[i])} pç` }];
    if (segmentos.length > 1) for (const seg of segmentos) { const v = seg.valores[i] || 0; if (v > 0) linhas.push({ k: rotuloSeg ? rotuloSeg(seg.key) : seg.key, v: formatNumero(v), cor: seg.color }); }
    if (i > 0 && totais[i - 1] > 0) { const d = (totais[i] - totais[i - 1]) / totais[i - 1]; linhas.push({ k: "vs anterior", v: `${d >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(d))}`, cor: d >= 0 ? "#34d399" : "#f87171" }); }
    return { titulo: rotulos[i], linhas };
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={fitH ? "xMidYMid meet" : undefined} style={fitH ? { width: "100%", height: fitH, display: "block" } : { width: "100%", height: "auto", display: "block" }}>
      {[0, 0.5, 1].map((p) => {
        const y = PT + cH * (1 - p);
        return <g key={p}>
          <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
          <text x={PL - 10} y={y + 5} textAnchor="end" fontSize={large ? 14 : 12} fill="#64748b" fontFamily="monospace">{fmtK(Math.round(max * p))}</text>
        </g>;
      })}
      <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="rgba(255,255,255,0.16)" strokeWidth={1} />
      <clipPath id={`clip${uid}`}>
        <rect className="aprez-grow" x={PL - 4} y={grown ? PT : PT + cH} width={cW + 8} height={grown ? cH : 0} />
      </clipPath>
      <g clipPath={`url(#clip${uid})`}>
        {rotulos.map((_, i) => {
          let acc = 0;
          return segmentos.map((seg, si) => {
            const v = seg.valores[i] || 0;
            if (v <= 0) return null;
            const h = (v / max) * cH;
            const y = PT + cH - ((acc + v) / max) * cH;
            acc += v;
            const topo = si === segmentos.length - 1 || segmentos.slice(si + 1).every((s) => (s.valores[i] || 0) === 0);
            const x = cx(i) - barW / 2;
            // Só o TOPO do conjunto é arredondado; a base de cada segmento (ex.: verde
            // sobre azul) fica reta, complementando o segmento de baixo como uma candle.
            if (topo) {
              const r = Math.min(4, h, barW / 2);
              return <path key={si} d={`M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + barW - r},${y} Q${x + barW},${y} ${x + barW},${y + r} L${x + barW},${y + h} Z`} fill={seg.color} />;
            }
            return <rect key={si} x={x} y={y} width={barW} height={h} fill={seg.color} />;
          });
        })}
      </g>
      {media !== undefined && (
        <line x1={PL} y1={yTop(media)} x2={W - PR} y2={yTop(media)} stroke="#fbbf24" strokeWidth={2} strokeDasharray="7,5" opacity={grown ? 0.85 : 0} style={{ transition: "opacity .6s .7s" }} />
      )}
      {/* variação entre períodos consecutivos */}
      {variacao && totais.map((t, i) => {
        if (i === 0 || totais[i - 1] <= 0) return null;
        const pct = (t - totais[i - 1]) / totais[i - 1];
        return <text key={`v${i}`} x={cx(i)} y={PT - 26} textAnchor="middle" fontSize={large ? 13 : 11} fontWeight={800} fill={pct >= 0 ? "#34d399" : "#f87171"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .8s" }}>{pct >= 0 ? "▲" : "▼"}{formatPercent(Math.abs(pct), 0)}</text>;
      })}
      {totais.map((t, i) => t > 0 ? (
        <text key={i} x={cx(i)} y={yTop(t) - 9} textAnchor="middle" fontSize={large ? 16 : 13} fontWeight={700} fill="#e2e8f0" opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(t)}</text>
      ) : null)}
      {rotulos.map((l, i) => <text key={i} x={cx(i)} y={PT + cH + 23} textAnchor="middle" fontSize={large ? 15 : 13} fill="#94a3b8" fontWeight={600}>{l}</text>)}
      {/* camada de hover: tooltip estilizado por período */}
      {rotulos.map((_, i) => (
        <rect key={`hit${i}`} x={cx(i) - slot / 2} y={PT} width={slot} height={cH} fill="transparent" style={{ cursor: "pointer" }}
          onMouseMove={(e) => show(tip(i), e.clientX, e.clientY)} onMouseLeave={hide} />
      ))}
    </svg>
  );
}

/* Legenda de supervisores (chips com cor + nome + total opcional) */
function LegendaSup({ chaves, nomeSup, corSup, totalPorSup }: {
  chaves: string[]; nomeSup: (k: string) => string; corSup: (k: string) => string; totalPorSup?: Map<string, number>;
}) {
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2">
      {chaves.map((k) => (
        <span key={k} className="flex items-center gap-2 text-sm">
          <span className="w-3.5 h-3.5 rounded" style={{ background: corSup(k) }} />
          <span className={k === SEM ? "text-rose-400 font-semibold" : "text-slate-200 font-semibold"}>{nomeSup(k)}</span>
          {totalPorSup && <span className="text-slate-500 tabular-nums">{formatNumero(totalPorSup.get(k) ?? 0)}</span>}
        </span>
      ))}
    </div>
  );
}

/* ═══════════════════ Modo comparação (A vs B) — colunas reutilizáveis ═══════════════════ */
// Quando há Período B selecionado, os slides Evolução, Família e Supervisores
// viram duas colunas lado a lado (A | B) — o foco passa a ser a comparação.
type CmpProp = { statsB: Stats; anosMultiplosB: boolean; lblA: string; lblB: string } | undefined;

/** Agrupa uma série em ≤ maxBars baldes consecutivos (evita barras espremidas). */
function agruparSerie(vals: number[], rots: string[], maxBars = 14) {
  const n = vals.length;
  const bk = n <= maxBars ? 1 : Math.ceil(n / maxBars);
  if (bk === 1) return { vals, rots, bk };
  const v: number[] = [], r: string[] = [];
  for (let i = 0; i < n; i += bk) {
    v.push(vals.slice(i, i + bk).reduce((a, b) => a + b, 0));
    r.push(`${rots[i]}–${rots[Math.min(i + bk - 1, n - 1)]}`);
  }
  return { vals: v, rots: r, bk };
}

function CmpColuna({ titulo, cor, children }: { titulo: string; cor: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border p-4 md:p-5 aprez-in flex flex-col min-h-0" style={{ background: "var(--aprez-surface)", borderColor: cor + "55" }}>
      <div className="flex items-center gap-2 mb-3 shrink-0">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: cor }} />
        <span className="text-xs uppercase tracking-widest text-slate-400 truncate">{titulo}</span>
      </div>
      {children}
    </div>
  );
}

/** Gráfico combinado compacto: barras + média móvel + tendência + projeção, com
 *  eixo Y dinâmico (sobe a base p/ destacar a diferença entre as barras). */
function ComboChart({ vals, rots, cor = "#599cff", grown }: { vals: number[]; rots: string[]; cor?: string; grown: boolean }) {
  const { show, hide } = useTip();
  const uid = React.useId().replace(/[:]/g, "");
  const m = vals.length;
  const fs = serieStats(vals);
  const media = fs.media;
  const desvio = m ? Math.sqrt(vals.reduce((s, v) => s + (v - media) ** 2, 0) / m) : 0;
  const pico = m ? Math.max(...vals) : 0;
  const maxI = vals.indexOf(pico);
  const temForecast = m >= 3;
  const slots = m + (temForecast ? 1 : 0);
  const W = Math.max(440, slots * 72), H = 300, PL = 56, PR = 16, PT = 30, PB = 34;
  const cW = W - PL - PR, cH = H - PT - PB;
  const valoresGraf = [...vals, ...fs.mediaMovel, ...(temForecast ? [fs.forecast] : [])];
  const vMax = Math.max(...valoresGraf, 1), vMin = Math.min(...valoresGraf);
  const faixa = (vMax - vMin) || vMax || 1;
  const domMin = Math.max(0, Math.round(vMin - faixa * 0.45)); // base elevada e dinâmica
  const domMax = vMax + faixa * 0.2;
  const span = (domMax - domMin) || 1;
  const eixoAmpliado = domMin > 0;
  const clampDom = (v: number) => Math.max(domMin, Math.min(domMax, v));
  const slot = cW / slots, barW = Math.min(slot * 0.5, 48);
  const cx = (i: number) => PL + i * slot + slot / 2;
  const cy = (v: number) => PT + cH * (1 - (clampDom(v) - domMin) / span);
  const barHt = (v: number) => Math.max(0, (PT + cH) - cy(v));
  const bandaTop = cy(media + desvio), bandaBot = cy(media - desvio);
  const mmPts = fs.mediaMovel.map((v, i) => `${cx(i)},${cy(v)}`).join(" ");
  const intercept = media - fs.slope * ((m - 1) / 2);
  const trendY = (i: number) => cy(intercept + fs.slope * i);
  const trendPts = Array.from({ length: slots }, (_, i) => `${cx(i)},${trendY(i)}`).join(" ");
  const len = 4000;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id={`cb${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={cor} /><stop offset="100%" stopColor={cor} stopOpacity={0.55} /></linearGradient>
        <clipPath id={`cl${uid}`}><rect className="aprez-grow" x={PL - 4} y={grown ? PT : PT + cH} width={cW + 8} height={grown ? cH : 0} /></clipPath>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((p) => {
        const y = PT + cH * (1 - p);
        return <g key={p}>
          <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />
          <text x={PL - 9} y={y + 4} textAnchor="end" fontSize={12} fill="#64748b" fontFamily="monospace">{fmtK(Math.round(domMin + span * p))}</text>
        </g>;
      })}
      {desvio > 0 && <rect x={PL} y={bandaTop} width={cW} height={Math.max(0, bandaBot - bandaTop)} fill="#fbbf24" opacity={grown ? 0.07 : 0} style={{ transition: "opacity .6s .6s" }} />}
      <g clipPath={`url(#cl${uid})`}>
        {vals.map((v, i) => <rect key={i} x={cx(i) - barW / 2} y={cy(v)} width={barW} height={barHt(v)} rx={5} fill={i === maxI ? "#fbbf24" : `url(#cb${uid})`} />)}
        {temForecast && <rect x={cx(m) - barW / 2} y={cy(fs.forecast)} width={barW} height={barHt(fs.forecast)} rx={5} fill="#34d399" opacity={0.18} stroke="#34d399" strokeWidth={1.5} strokeDasharray="4,3" />}
      </g>
      <line x1={PL} y1={cy(media)} x2={W - PR} y2={cy(media)} stroke="#fbbf24" strokeWidth={1.5} strokeDasharray="2,4" opacity={grown ? 0.6 : 0} style={{ transition: "opacity .6s .7s" }} />
      {m >= 2 && <polyline points={trendPts} fill="none" stroke={fs.slope >= 0 ? "#34d399" : "#f87171"} strokeWidth={2.5} strokeDasharray="8,5" strokeLinecap="round" className="aprez-grow" style={{ strokeDasharray: len, strokeDashoffset: grown ? 0 : len }} />}
      {m >= 3 && <polyline points={mmPts} fill="none" stroke="#e2e8f0" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" className="aprez-grow" style={{ strokeDasharray: len, strokeDashoffset: grown ? 0 : len }} />}
      {temForecast && <g opacity={grown ? 1 : 0} style={{ transition: "opacity .5s 1s" }}>
        <circle cx={cx(m)} cy={cy(fs.forecast)} r={5} fill="#070b16" stroke="#34d399" strokeWidth={2.5} />
        <text x={cx(m)} y={cy(fs.forecast) - 11} textAnchor="middle" fontSize={12} fontWeight={700} fill="#34d399">{fmtK(fs.forecast)}</text>
      </g>}
      {vals.map((v, i) => {
        const ant = i > 0 ? vals[i - 1] : null;
        const d = ant && ant > 0 ? (v - ant) / ant : null;
        return <g key={i}>
          {d !== null && <text x={cx(i)} y={PT - 16} textAnchor="middle" fontSize={11} fontWeight={800} fill={d >= 0 ? "#34d399" : "#f87171"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .9s" }}>{d >= 0 ? "▲" : "▼"}{formatPercent(Math.abs(d), 0)}</text>}
          <text x={cx(i)} y={cy(v) - 8} textAnchor="middle" fontSize={12} fontWeight={700} fill={i === maxI ? "#fbbf24" : "#cbd5e1"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(v)}</text>
          <text x={cx(i)} y={PT + cH + 22} textAnchor="middle" fontSize={12} fill="#94a3b8" fontWeight={600}>{rots[i]}</text>
          <rect x={cx(i) - slot / 2} y={PT} width={slot} height={cH} fill="transparent" style={{ cursor: "pointer" }}
            onMouseMove={(e) => show({ titulo: rots[i], linhas: [{ k: "Produção", v: `${formatNumero(v)} pç`, cor }, { k: "Média móvel", v: formatNumero(fs.mediaMovel[i]), cor: "#e2e8f0" }, ...(d !== null ? [{ k: "vs anterior", v: `${d >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(d))}`, cor: d >= 0 ? "#34d399" : "#f87171" }] : [])] }, e.clientX, e.clientY)} onMouseLeave={hide} />
        </g>;
      })}
      {temForecast && <text x={cx(m)} y={PT + cH + 22} textAnchor="middle" fontSize={11} fill="#34d399" fontWeight={700}>proj.</text>}
      <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="rgba(255,255,255,0.16)" />
      {eixoAmpliado && <text x={W - PR} y={PT - 16} textAnchor="end" fontSize={10} fill="#64748b" fontStyle="italic">eixo ampliado</text>}
    </svg>
  );
}

/** Coluna de tendência (Evolução A vs B): total + indicadores + barras mensais. */
function TrendCol({ stats, anos, titulo, cor }: { stats: Stats; anos: boolean; titulo: string; cor: string }) {
  const grown = useGrow();
  const totais = stats.porMes.map((p) => p.total);
  const rotMes = stats.porMes.map((p) => `${nomeMesAbrev(p.info.mes)}${anos ? "/" + String(p.info.ano).slice(-2) : ""}`);
  const fs = serieStats(totais);
  const g = agruparSerie(totais, rotMes);
  return (
    <CmpColuna titulo={titulo} cor={cor}>
      <div className="flex items-end justify-between gap-2 mb-2 shrink-0">
        <div>
          <div className="text-3xl md:text-4xl font-black text-white tabular-nums leading-none">{formatNumero(stats.totalGeral)}</div>
          <div className="text-xs text-slate-500">peças{g.bk > 1 ? ` · agrupado ${g.bk}m` : ""}</div>
        </div>
        <div className="text-right text-xs leading-relaxed">
          <div className="text-slate-400">Méd. móvel <strong className="text-white tabular-nums">{formatNumero(fs.mediaMovel[fs.mediaMovel.length - 1] ?? 0)}</strong></div>
          <div className="text-slate-400">Tend. <strong className="tabular-nums" style={{ color: corCresc(fs.slope) }}>{fs.slope >= 0 ? "+" : ""}{formatNumero(Math.round(fs.slope))}/mês</strong> · σ <strong className="text-white tabular-nums">{formatNumero(Math.round(stats.desvio))}</strong></div>
          <div className="text-slate-400">Projeção <strong className="text-emerald-400 tabular-nums">{formatNumero(fs.forecast)}</strong></div>
        </div>
      </div>
      <div className="flex-1 min-h-0">
        <ComboChart vals={g.vals} rots={g.rots} cor={cor} grown={grown} />
      </div>
    </CmpColuna>
  );
}

/** Detalhe da família selecionada em comparação: 1 gráfico A vs B (mês a mês) + variações A vs B. */
function DetalheFamiliaCmp({ fa, fb, nome, mesesA, mesesB }: { fa?: Familia; fb?: Familia; nome: string; mesesA: MesInfo[]; mesesB: MesInfo[] }) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const [pag, setPag] = useState(0);
  const totA = fa?.total ?? 0, totB = fb?.total ?? 0;
  const d = totA > 0 && totB > 0 ? (totB - totA) / totA : null;

  const anosDif = new Set([...mesesA, ...mesesB].map((m) => m.ano)).size > 1;
  // "alinhado": A e B cobrem os mesmos meses na mesma ordem (ex.: Jan–Dez/24 vs Jan–Dez/25).
  // Nesse caso comparamos posição a posição (Jan de A vs Jan de B) — mesmo sendo anos
  // diferentes, as barras caem no MESMO slot. Caso contrário, alinha pelo mês-calendário.
  const alinhado = mesesA.length > 0 && mesesA.length === mesesB.length
    && mesesA.every((m, i) => m.mes === mesesB[i].mes);
  const rotulos: string[] = [], serieA: number[] = [], serieB: number[] = [];
  let bk = 1;
  if (alinhado) {
    const n = mesesA.length;
    bk = n <= 12 ? 1 : Math.ceil(n / 12);
    for (let i = 0; i < n; i += bk) {
      let sa = 0, sb = 0;
      for (let j = i; j < Math.min(i + bk, n); j++) { sa += fa?.porMes[j] ?? 0; sb += fb?.porMes[j] ?? 0; }
      serieA.push(sa); serieB.push(sb);
      const lbl = (j: number) => nomeMesAbrev(mesesA[j].mes); // ano vai na legenda (A·… / B·…)
      rotulos.push(bk === 1 ? lbl(i) : `${lbl(i)}–${lbl(Math.min(i + bk - 1, n - 1))}`);
    }
  } else {
    // tamanhos/meses diferentes → alinha pelo mês-calendário (chave ano-mes)
    const mapA = new Map<string, number>(); mesesA.forEach((m, i) => mapA.set(`${m.ano}-${m.mes}`, fa?.porMes[i] ?? 0));
    const mapB = new Map<string, number>(); mesesB.forEach((m, i) => mapB.set(`${m.ano}-${m.mes}`, fb?.porMes[i] ?? 0));
    const comps = Array.from(new Set([...mesesA, ...mesesB].map((m) => `${m.ano}-${m.mes}`)));
    comps.sort((x, y) => { const [ax, am] = x.split("-").map(Number); const [bx, bm] = y.split("-").map(Number); return ax * 100 + am - (bx * 100 + bm); });
    bk = comps.length <= 12 ? 1 : Math.ceil(comps.length / 12);
    for (let i = 0; i < comps.length; i += bk) {
      const grupo = comps.slice(i, i + bk);
      serieA.push(grupo.reduce((s, c) => s + (mapA.get(c) ?? 0), 0));
      serieB.push(grupo.reduce((s, c) => s + (mapB.get(c) ?? 0), 0));
      const lbl = (c: string) => { const [ano, mes] = c.split("-").map(Number); return `${nomeMesAbrev(mes)}${anosDif ? "/" + String(ano).slice(-2) : ""}`; };
      rotulos.push(bk === 1 ? lbl(grupo[0]) : `${lbl(grupo[0])}–${lbl(grupo[grupo.length - 1])}`);
    }
  }

  // variações: união por código, A vs B
  const vm = new Map<string, { cod: string; produto: string; a: number; b: number }>();
  (fa?.variacoes ?? []).forEach((v) => vm.set(v.cod, { cod: v.cod, produto: v.produto, a: v.total, b: 0 }));
  (fb?.variacoes ?? []).forEach((v) => { const e = vm.get(v.cod); if (e) e.b = v.total; else vm.set(v.cod, { cod: v.cod, produto: v.produto, a: 0, b: v.total }); });
  const PER = 4;
  const allVars = Array.from(vm.values()).sort((x, y) => (y.a + y.b) - (x.a + x.b));
  const totalPag = Math.ceil(allVars.length / PER);
  const vars = allVars.slice(pag * PER, pag * PER + PER);
  const maxVar = Math.max(1, ...allVars.flatMap((v) => [v.a, v.b]));

  return (
    <div className="rounded-2xl border p-5 md:p-6 aprez-in-scale flex flex-col h-full min-h-0" style={{ background: "var(--aprez-surface)", borderColor: "#599cff55" }}>
      <div className="flex items-start justify-between gap-3 mb-2 shrink-0">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-widest text-slate-400">Família</div>
          <div className="text-xl md:text-2xl font-black text-white leading-tight truncate">{nome}</div>
        </div>
        <div className="text-right shrink-0 tabular-nums">
          <div className="flex items-baseline gap-3 justify-end leading-none">
            <span className="text-2xl md:text-3xl font-black" style={{ color: "#7ab2ff" }}>{formatNumero(totA)}</span>
            <span className="text-2xl md:text-3xl font-black" style={{ color: "#34d399" }}>{formatNumero(totB)}</span>
          </div>
          {d !== null && <div className="text-sm mt-1"><Delta pct={d} /></div>}
        </div>
      </div>
      <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-1 shrink-0">Produção mês a mês · A vs B{bk > 1 ? ` · agrupado ${bk}m` : ""}</div>
      <div className="flex-[2] min-h-0"><GroupedBars rotulos={rotulos} serieA={serieA} serieB={serieB} grown={grown} fitH="100%" /></div>
      <div className="flex items-center justify-between mt-2 mb-1 shrink-0">
        <span className="text-[11px] uppercase tracking-widest text-slate-500">Variações · A vs B</span>
        {totalPag > 1 && (
          <span className="flex items-center gap-1.5">
            <button onClick={() => setPag((p) => Math.max(0, p - 1))} disabled={pag === 0} className="aprez-ctrl w-6 h-6 text-sm leading-none">‹</button>
            <span className="text-[11px] text-slate-400 tabular-nums w-10 text-center">{pag + 1}/{totalPag}</span>
            <button onClick={() => setPag((p) => Math.min(totalPag - 1, p + 1))} disabled={pag === totalPag - 1} className="aprez-ctrl w-6 h-6 text-sm leading-none">›</button>
          </span>
        )}
      </div>
      <div className="flex-[1] min-h-0 flex flex-col justify-start gap-2.5">
        {vars.map((v) => {
          const dv = v.a > 0 && v.b > 0 ? (v.b - v.a) / v.a : null;
          return (
            <div key={v.cod} style={{ cursor: "pointer" }}
              onMouseMove={(e) => show({ titulo: v.produto, linhas: [{ k: "Período A", v: `${formatNumero(v.a)} pç`, cor: "#599cff" }, { k: "Período B", v: `${formatNumero(v.b)} pç`, cor: "#34d399" }, ...(dv !== null ? [{ k: "B vs A", v: `${dv >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(dv))}`, cor: dv >= 0 ? "#34d399" : "#f87171" }] : [])] }, e.clientX, e.clientY)}
              onMouseLeave={hide}>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="text-slate-200 truncate">{v.produto}</span>
                <span className="flex gap-2 tabular-nums shrink-0 font-bold"><span style={{ color: "#7ab2ff" }}>{formatNumero(v.a)}</span><span style={{ color: "#34d399" }}>{formatNumero(v.b)}</span></span>
              </div>
              <div className="space-y-0.5">
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}><div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(v.a / maxVar) * 100}%` : "0%", background: "#599cff" }} /></div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}><div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(v.b / maxVar) * 100}%` : "0%", background: "#34d399" }} /></div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Coluna de supervisores (A vs B): rosca + barras de participação + evolução mensal. */
function ParticipacaoCol({ stats, titulo, cor, nomeSup, corSup, anos }: { stats: Stats; titulo: string; cor: string; nomeSup: (k: string) => string; corSup: (k: string) => string; anos: boolean }) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const labels = stats.porMes.map((p) => `${nomeMesAbrev(p.info.mes)}${anos ? "/" + String(p.info.ano).slice(-2) : ""}`);
  const series = stats.chaves.map((k) => ({ label: nomeSup(k), color: corSup(k), valores: stats.porMes.map((pm) => pm.porSup.get(k) ?? 0) }));
  const temEvol = stats.porMes.length >= 2;
  return (
    <CmpColuna titulo={titulo} cor={cor}>
      {/* topo: rosca + barras de participação (compacto) */}
      <div className="grid grid-cols-[auto_1fr] gap-4 items-center mb-3 shrink-0">
        <Donut chaves={stats.chaves} totalPorSup={stats.totalPorSup} totalGeral={stats.totalGeral} corSup={corSup} size={104} grown={grown} nomeSup={nomeSup} />
        <div className="space-y-2 min-w-0">
          {stats.chaves.map((k) => {
            const tot = stats.totalPorSup.get(k) ?? 0;
            const pct = stats.totalGeral > 0 ? tot / stats.totalGeral : 0;
            return (
              <div key={k} style={{ cursor: "pointer" }}
                onMouseMove={(e) => show({ titulo: nomeSup(k), linhas: [{ k: "Produção", v: `${formatNumero(tot)} pç`, cor: corSup(k) }, { k: "Participação", v: formatPercent(pct) }] }, e.clientX, e.clientY)}
                onMouseLeave={hide}>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: corSup(k) }} />
                    <span className={`text-sm font-bold truncate ${k === SEM ? "text-rose-400" : "text-white"}`}>{nomeSup(k)}</span>
                  </span>
                  <span className="flex items-baseline gap-2 shrink-0">
                    <span className="text-xs text-slate-400 tabular-nums">{formatPercent(pct)}</span>
                    <span className="text-sm font-black text-white tabular-nums">{formatNumero(tot)}</span>
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${pct * 100}%` : "0%", background: corSup(k) }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* embaixo: evolução mensal por supervisor */}
      <div className="flex items-center gap-2 mb-1 shrink-0">
        <span className="text-[11px] uppercase tracking-widest text-slate-500">Produção mês a mês</span>
      </div>
      <div className="flex-1 min-h-0">
        {temEvol
          ? <MultiLinha series={series} labels={labels} variacao fitH="100%" />
          : <div className="h-full flex items-center justify-center text-slate-500 text-sm">Período de 1 mês — sem progressão.</div>}
      </div>
    </CmpColuna>
  );
}

/* ─── Slides de comparação (A vs B) — usados quando há Período B ─── */
function SlideEvolucaoCmp({ stats, anosMultiplos, cmp }: { stats: Stats; anosMultiplos: boolean; cmp: NonNullable<CmpProp> }) {
  const deltaBA = stats.totalGeral > 0 ? (cmp.statsB.totalGeral - stats.totalGeral) / stats.totalGeral : 0;
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-4 mb-3 shrink-0">
        <p className="text-slate-400 text-sm">Cada período lado a lado — barras com média móvel, tendência, projeção e <strong className="text-slate-200">eixo dinâmico</strong> p/ destacar a diferença. ▲▼ = variação mês a mês.</p>
        <div className="flex items-center gap-2 shrink-0 rounded-xl border px-4 py-2" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)" }}>
          <span className="text-xs uppercase tracking-widest text-slate-500">B vs A</span>
          <span className="text-2xl md:text-3xl"><Delta pct={deltaBA} /></span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-5 flex-1 min-h-0">
        <TrendCol stats={stats} anos={anosMultiplos} titulo={cmp.lblA} cor="#599cff" />
        <TrendCol stats={cmp.statsB} anos={cmp.anosMultiplosB} titulo={cmp.lblB} cor="#34d399" />
      </div>
    </div>
  );
}

function SlideFamiliasCmp({ stats, cmp, sel, setSel }: { stats: Stats; cmp: NonNullable<CmpProp>; sel: string; setSel: (s: string) => void }) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const nA = stats.porMes.length, nB = cmp.statsB.porMes.length;
  const famA = useMemo(() => agruparFamilias(stats.produtos, nA), [stats.produtos, nA]);
  const famB = useMemo(() => agruparFamilias(cmp.statsB.produtos, nB), [cmp.statsB.produtos, nB]);
  const merged = useMemo(() => {
    const mb = new Map(famB.map((f) => [f.nome, f] as const));
    const seen = new Set<string>();
    const out: { nome: string; a: number; b: number; fa?: Familia; fb?: Familia }[] = [];
    for (const f of famA) { seen.add(f.nome); out.push({ nome: f.nome, a: f.total, b: mb.get(f.nome)?.total ?? 0, fa: f, fb: mb.get(f.nome) }); }
    for (const f of famB) if (!seen.has(f.nome)) out.push({ nome: f.nome, a: 0, b: f.total, fb: f });
    return out.sort((x, y) => (y.a + y.b) - (x.a + x.b));
  }, [famA, famB]);
  const maxList = Math.max(1, ...merged.flatMap((x) => [x.a, x.b]));
  useEffect(() => { if (merged.length && !merged.some((x) => x.nome === sel)) setSel(merged[0].nome); }, [merged, sel, setSel]);
  const atual = merged.find((x) => x.nome === sel) ?? merged[0];

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-4 mb-3 shrink-0">
        <p className="text-slate-400 text-sm">Clique numa família p/ comparar a produção <strong style={{ color: "#7ab2ff" }}>A</strong> vs <strong style={{ color: "#34d399" }}>B</strong> daquela família.</p>
        <div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-slate-300"><span className="w-3.5 h-2.5 rounded-sm" style={{ background: "#599cff" }} /> A · {cmp.lblA}</span>
          <span className="flex items-center gap-1.5 text-slate-300"><span className="w-3.5 h-2.5 rounded-sm" style={{ background: "#34d399" }} /> B · {cmp.lblB}</span>
        </div>
      </div>
      <div className="grid lg:grid-cols-[1fr_2fr] gap-6 flex-1 min-h-0">
        {/* lista compacta de TODAS as famílias, com rolagem local (estilo Top produtos) */}
        <div className="flex flex-col gap-1.5 min-h-0 overflow-y-auto aprez-scroll pr-1">
          {merged.map((x) => {
            const dx = x.a > 0 && x.b > 0 ? (x.b - x.a) / x.a : null;
            const ativo = x.nome === atual?.nome;
            return (
              <button key={x.nome} onClick={() => setSel(x.nome)}
                onMouseMove={(e) => show({ titulo: x.nome, linhas: [{ k: "Período A", v: `${formatNumero(x.a)} pç`, cor: "#599cff" }, { k: "Período B", v: `${formatNumero(x.b)} pç`, cor: "#34d399" }, ...(dx !== null ? [{ k: "B vs A", v: `${dx >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(dx))}`, cor: dx >= 0 ? "#34d399" : "#f87171" }] : [])] }, e.clientX, e.clientY)}
                onMouseLeave={hide}
                className="w-full text-left rounded-lg border px-3 py-1.5 transition-colors shrink-0"
                style={{ background: ativo ? "rgba(89,156,255,0.12)" : "var(--aprez-surface)", borderColor: ativo ? "#599cff" : "var(--aprez-border)" }}>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <span className="font-bold text-white truncate text-sm">{x.nome}</span>
                  <span className="flex items-baseline gap-2.5 shrink-0 tabular-nums text-sm">
                    <span className="font-black" style={{ color: "#7ab2ff" }}>{formatNumero(x.a)}</span>
                    <span className="font-black" style={{ color: "#34d399" }}>{formatNumero(x.b)}</span>
                    {dx !== null && <Delta pct={dx} className="text-xs w-16 text-right" />}
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden flex" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(x.a / maxList) * 100}%` : "0%", background: "#599cff" }} />
                </div>
                <div className="h-1.5 rounded-full overflow-hidden flex mt-0.5" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(x.b / maxList) * 100}%` : "0%", background: "#34d399" }} />
                </div>
              </button>
            );
          })}
        </div>
        {atual && <DetalheFamiliaCmp key={atual.nome} fa={atual.fa} fb={atual.fb} nome={atual.nome} mesesA={stats.porMes.map((p) => p.info)} mesesB={cmp.statsB.porMes.map((p) => p.info)} />}
      </div>
    </div>
  );
}

function SlideSupervisoresCmp({ stats, anosMultiplos, cmp, rot, nomeSup, corSup }: { stats: Stats; anosMultiplos: boolean; cmp: NonNullable<CmpProp>; rot: Rotulos; nomeSup: (k: string) => string; corSup: (k: string) => string }) {
  return (
    <div className="h-full flex flex-col">
      <p className="text-slate-400 text-sm mb-3 shrink-0">Participação de cada {rot.singular} por período — compare quanto cada um representou em A e B.</p>
      <div className="grid grid-cols-2 gap-5 flex-1 min-h-0">
        <ParticipacaoCol stats={stats} titulo={cmp.lblA} cor="#599cff" nomeSup={nomeSup} corSup={corSup} anos={anosMultiplos} />
        <ParticipacaoCol stats={cmp.statsB} titulo={cmp.lblB} cor="#34d399" nomeSup={nomeSup} corSup={corSup} anos={cmp.anosMultiplosB} />
      </div>
    </div>
  );
}

function SlideRankingCmp({ stats, cmp, dims }: { stats: Stats; cmp: NonNullable<CmpProp>; dims: Dimensao[] }) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const lista = stats.produtos;
  const bMap = useMemo(() => new Map(cmp.statsB.produtos.map((p) => [p.cod, p.total])), [cmp.statsB]);
  const max = Math.max(1, ...lista.map((p) => Math.max(p.total, bMap.get(p.cod) ?? 0)));
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-4 mb-2 shrink-0">
        <p className="text-slate-400 text-sm">Top produtos do Período A, comparados ao Período B (Δ = B vs A).</p>
        <div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-slate-300"><span className="w-3.5 h-2.5 rounded-sm" style={{ background: "#599cff" }} /> A · {cmp.lblA}</span>
          <span className="flex items-center gap-1.5 text-slate-300"><span className="w-3.5 h-2.5 rounded-sm" style={{ background: "#34d399" }} /> B · {cmp.lblB}</span>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto aprez-scroll pr-1 flex flex-col gap-2.5">
        {lista.map((p, i) => {
          const b = bMap.get(p.cod) ?? 0;
          const d = b > 0 && p.total > 0 ? (b - p.total) / p.total : null;
          return (
            <div key={p.cod} className="aprez-in flex items-center gap-3 shrink-0" style={{ animationDelay: `${0.06 + Math.min(i, 12) * 0.04}s`, cursor: "pointer" }}
              onMouseMove={(e) => show({ titulo: `${i + 1}º · ${p.produto}`, linhas: [{ k: "Período A", v: `${formatNumero(p.total)} pç`, cor: "#599cff" }, { k: "Período B", v: `${formatNumero(b)} pç`, cor: "#34d399" }, ...(d !== null ? [{ k: "B vs A", v: `${d >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(d))}`, cor: d >= 0 ? "#34d399" : "#f87171" }] : []), ...linhasDims(dims, p.cod)] }, e.clientX, e.clientY)}
              onMouseLeave={hide}>
              <div className={`w-7 text-right text-xl font-black tabular-nums ${i === 0 ? "text-amber-400" : "text-slate-600"}`}>{i + 1}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <span className="font-bold text-white truncate">{p.produto}</span>
                  <span className="shrink-0 flex items-baseline gap-3 tabular-nums">
                    <span className="font-black" style={{ color: "#7ab2ff" }}>{formatNumero(p.total)}</span>
                    <span className="font-black" style={{ color: "#34d399" }}>{formatNumero(b)}</span>
                    {d !== null && <Delta pct={d} className="text-sm w-20 text-right" />}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                    <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(p.total / max) * 100}%` : "0%", background: "#599cff" }} />
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                    <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(b / max) * 100}%` : "0%", background: "#34d399" }} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Slide: Evolução (gráfico combinado profissional + agrupamento por período) ─── */
function SlideEvolucao({ stats, anosMultiplos }: { stats: Stats; anosMultiplos: boolean }) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const uid = React.useId().replace(/[:]/g, "");
  const nMeses = stats.porMes.length;

  // agrupamento de barras: 1M / 2M / 3M / 6M (precisa de ≥2 grupos p/ liberar a opção)
  const opcoes = [1, 2, 3, 6].filter((k) => k === 1 || nMeses >= k * 2);
  // auto: menor agrupamento que mantém as barras legíveis (≤ ~16)
  const bucketAuto = useMemo(() => { for (const k of opcoes) if (Math.ceil(nMeses / k) <= 16) return k; return opcoes[opcoes.length - 1]; }, [nMeses, opcoes.join()]);
  const [bucketManual, setBucketManual] = useState<number | null>(null);
  const bk = bucketManual && opcoes.includes(bucketManual) ? bucketManual : bucketAuto;
  const auto = !(bucketManual && opcoes.includes(bucketManual));
  const proxBucket = () => setBucketManual(opcoes[(opcoes.indexOf(bk) + 1) % opcoes.length]);
  const yy = (mi: MesInfo) => (anosMultiplos ? "/" + String(mi.ano).slice(-2) : "");

  // monta os baldes consecutivos
  const baldes = useMemo(() => {
    const out: { total: number; ini: MesInfo; fim: MesInfo }[] = [];
    for (let i = 0; i < nMeses; i += bk) {
      const g = stats.porMes.slice(i, i + bk);
      out.push({ total: g.reduce((s, p) => s + p.total, 0), ini: g[0].info, fim: g[g.length - 1].info });
    }
    return out;
  }, [stats.porMes, nMeses, bk]);

  const totais = baldes.map((b) => b.total);
  const rotulos = baldes.map((b) => bk === 1 ? `${nomeMesAbrev(b.ini.mes)}${yy(b.ini)}` : `${nomeMesAbrev(b.ini.mes)}–${nomeMesAbrev(b.fim.mes)}${yy(b.fim)}`);
  const m = totais.length;
  const fs = serieStats(totais);
  const media = fs.media;
  const desvio = m ? Math.sqrt(totais.reduce((s, v) => s + (v - media) ** 2, 0) / m) : 0;
  const pico = m ? Math.max(...totais) : 0;
  const maxI = totais.indexOf(pico);
  const temForecast = m >= 3;
  const unidadeNome = bk === 1 ? "mensal" : bk === 2 ? "bimestral" : bk === 3 ? "trimestral" : "semestral";

  const slots = m + (temForecast ? 1 : 0);
  const W = Math.max(900, slots * 96), H = 460, PL = 76, PR = 28, PT = 40, PB = 44;
  const cW = W - PL - PR, cH = H - PT - PB;
  const valoresGraf = [...totais, ...fs.mediaMovel, ...(temForecast ? [fs.forecast] : [])];
  const vMax = Math.max(...valoresGraf, 1);
  const vMin = Math.min(...valoresGraf);
  const faixa = (vMax - vMin) || vMax || 1;
  const domMin = Math.max(0, Math.round(vMin - faixa * 0.4));
  const domMax = vMax + faixa * 0.18;
  const span = (domMax - domMin) || 1;
  const eixoAmpliado = domMin > 0;
  const clampDom = (v: number) => Math.max(domMin, Math.min(domMax, v));
  const slot = cW / slots, barW = Math.min(slot * 0.5, 64);
  const cx = (i: number) => PL + i * slot + slot / 2;
  const cy = (v: number) => PT + cH * (1 - (clampDom(v) - domMin) / span);
  const barH = (v: number) => Math.max(0, (PT + cH) - cy(v));

  const bandaTop = cy(media + desvio), bandaBot = cy(media - desvio);
  const mmPts = fs.mediaMovel.map((v, i) => `${cx(i)},${cy(v)}`).join(" ");
  const intercept = media - fs.slope * ((m - 1) / 2);
  const trendY = (i: number) => cy(intercept + fs.slope * i);
  const trendPts = Array.from({ length: slots }, (_, i) => `${cx(i)},${trendY(i)}`).join(" ");
  const lineLen = 5000;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap shrink-0">
        <p className="text-slate-400 text-sm">Produção {unidadeNome} com média móvel, tendência, projeção e banda de controle (média ± desvio). Passe o mouse nas barras p/ detalhes.</p>
        {opcoes.length > 1 && (
          <button onClick={proxBucket} title="Agrupar barras por período (clique para alternar)"
            className="aprez-ctrl h-9 px-4 gap-2 !rounded-full text-sm font-bold" style={{ color: "#fff", borderColor: "var(--aprez-accent)" }}>
            <span style={{ color: "var(--aprez-accent)" }}>⤢</span> Agrupar: {bk}M{auto ? " (auto)" : ""}
          </button>
        )}
      </div>

      <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale flex-1 min-h-0 flex flex-col" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.1s" }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ width: "100%", height: "100%", flex: 1, minHeight: 0, display: "block" }}>
          <defs>
            <linearGradient id={`bg${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#599cff" /><stop offset="100%" stopColor="#1f59e0" /></linearGradient>
            <clipPath id={`clip${uid}`}><rect className="aprez-grow" x={PL - 4} y={grown ? PT : PT + cH} width={cW + 8} height={grown ? cH : 0} /></clipPath>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((p) => {
            const y = PT + cH * (1 - p);
            return <g key={p}>
              <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />
              <text x={PL - 10} y={y + 5} textAnchor="end" fontSize={13} fill="#64748b" fontFamily="monospace">{fmtK(Math.round(domMin + span * p))}</text>
            </g>;
          })}

          {desvio > 0 && <rect x={PL} y={bandaTop} width={cW} height={Math.max(0, bandaBot - bandaTop)} fill="#fbbf24" opacity={grown ? 0.08 : 0} style={{ transition: "opacity .6s .6s" }} />}

          <g clipPath={`url(#clip${uid})`}>
            {totais.map((v, i) => (
              <rect key={i} x={cx(i) - barW / 2} y={cy(v)} width={barW} height={barH(v)} rx={5} fill={i === maxI ? "#fbbf24" : `url(#bg${uid})`} />
            ))}
            {temForecast && <rect x={cx(m) - barW / 2} y={cy(fs.forecast)} width={barW} height={barH(fs.forecast)} rx={5} fill="#34d399" opacity={0.18} stroke="#34d399" strokeWidth={1.5} strokeDasharray="4,3" />}
          </g>

          <line x1={PL} y1={cy(media)} x2={W - PR} y2={cy(media)} stroke="#fbbf24" strokeWidth={1.5} strokeDasharray="2,4" opacity={grown ? 0.6 : 0} style={{ transition: "opacity .6s .7s" }} />
          {m >= 2 && <polyline points={trendPts} fill="none" stroke={fs.slope >= 0 ? "#34d399" : "#f87171"} strokeWidth={2.5} strokeDasharray="8,5" strokeLinecap="round" className="aprez-grow" style={{ strokeDasharray: lineLen, strokeDashoffset: grown ? 0 : lineLen }} />}
          {m >= 3 && <polyline points={mmPts} fill="none" stroke="#e2e8f0" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" className="aprez-grow" style={{ strokeDasharray: lineLen, strokeDashoffset: grown ? 0 : lineLen }} />}

          {temForecast && <g opacity={grown ? 1 : 0} style={{ transition: "opacity .5s 1s" }}>
            <circle cx={cx(m)} cy={cy(fs.forecast)} r={6} fill="#070b16" stroke="#34d399" strokeWidth={3} />
            <text x={cx(m)} y={cy(fs.forecast) - 14} textAnchor="middle" fontSize={14} fontWeight={700} fill="#34d399">{fmtK(fs.forecast)}</text>
          </g>}

          {/* variação entre períodos + valores + rótulos */}
          {totais.map((v, i) => {
            const ant = i > 0 ? totais[i - 1] : null;
            const d = ant && ant > 0 ? (v - ant) / ant : null;
            return <g key={i}>
              {d !== null && <text x={cx(i)} y={PT - 24} textAnchor="middle" fontSize={12} fontWeight={800} fill={d >= 0 ? "#34d399" : "#f87171"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .9s" }}>{d >= 0 ? "▲" : "▼"}{formatPercent(Math.abs(d), 0)}</text>}
              <text x={cx(i)} y={cy(v) - 10} textAnchor="middle" fontSize={13} fontWeight={700} fill={i === maxI ? "#fbbf24" : "#94a3b8"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(v)}</text>
              <text x={cx(i)} y={PT + cH + 26} textAnchor="middle" fontSize={14} fill="#94a3b8" fontWeight={600}>{rotulos[i]}</text>
              <rect x={cx(i) - slot / 2} y={PT} width={slot} height={cH} fill="transparent" style={{ cursor: "pointer" }}
                onMouseMove={(e) => show({ titulo: rotulos[i], linhas: [{ k: "Produção", v: `${formatNumero(v)} pç` }, { k: "Média móvel", v: formatNumero(fs.mediaMovel[i]), cor: "#e2e8f0" }, ...(d !== null ? [{ k: "vs anterior", v: `${d >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(d))}`, cor: d >= 0 ? "#34d399" : "#f87171" }] : [])] }, e.clientX, e.clientY)} onMouseLeave={hide} />
            </g>;
          })}
          {temForecast && <text x={cx(m)} y={PT + cH + 26} textAnchor="middle" fontSize={13} fill="#34d399" fontWeight={700}>proj.</text>}
          <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="rgba(255,255,255,0.16)" />
        </svg>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-7 gap-y-2 text-sm aprez-in-fade shrink-0" style={{ animationDelay: "0.5s" }}>
        <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-4 h-3 rounded-sm" style={{ background: "#599cff" }} /> Produção</span>
        {m >= 3 && <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-6 border-t-[3px] border-slate-200" /> Média móvel</span>}
        {m >= 2 && <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-6 border-t-2 border-dashed" style={{ borderColor: fs.slope >= 0 ? "#34d399" : "#f87171" }} /> Tendência</span>}
        {temForecast && <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-3 h-3 rounded-full border-2 border-emerald-400" /> Projeção: <strong className="text-white">{formatNumero(fs.forecast)}</strong></span>}
        <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-4 h-3 rounded-sm bg-amber-400/20 border border-amber-400/40" /> Média ± desvio</span>
        {eixoAmpliado && <span className="text-slate-500 italic">· eixo ampliado p/ destacar diferenças</span>}
      </div>
    </div>
  );
}

/* ─── Slide: Ranking de produtos ─── */
function SlideRanking({ stats, dims }: { stats: Stats; dims: Dimensao[] }) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const lista = stats.produtos;
  const maxProd = Math.max(...lista.map((p) => p.total), 1);
  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto aprez-scroll pr-1 flex flex-col gap-2.5">
        {lista.map((p, i) => (
          <div key={p.cod} className="aprez-in flex items-center gap-4 shrink-0" style={{ animationDelay: `${0.08 + Math.min(i, 12) * 0.04}s`, cursor: "pointer" }}
            onMouseMove={(e) => show({ titulo: `${i + 1}º · ${p.produto}`, linhas: [{ k: "Produção", v: `${formatNumero(p.total)} pç`, cor: "#599cff" }, { k: "Do total", v: formatPercent(p.total / Math.max(stats.totalGeral, 1)) }, ...linhasDims(dims, p.cod)] }, e.clientX, e.clientY)}
            onMouseLeave={hide}>
            <div className={`w-9 text-right text-2xl font-black tabular-nums ${i === 0 ? "text-amber-400" : "text-slate-600"}`}>{i + 1}</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-4 mb-1">
                <span className="font-bold text-white truncate text-lg">{p.produto}</span>
                <span className="shrink-0 flex items-baseline gap-3">
                  <span className="text-xs text-slate-500 hidden md:inline">{formatPercent(p.total / Math.max(stats.totalGeral, 1))}</span>
                  <span className="tabular-nums font-black text-white text-xl">{formatNumero(p.total)}</span>
                </span>
              </div>
              <div className="h-3 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(p.total / maxProd) * 100}%` : "0%", background: i === 0 ? "linear-gradient(90deg,#fbbf24,#f59e0b)" : "linear-gradient(90deg,#599cff,#1f59e0)" }} />
              </div>
            </div>
            <div className="hidden lg:flex flex-col gap-0.5 w-44 shrink-0">
              {dims.map((d) => {
                const k = d.chave(p.cod);
                return (
                  <span key={d.id} className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: d.cor(k) }} />
                    <span className="text-sm text-slate-400 truncate">{d.nome(k)}</span>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Donut ─── */
function Donut({ chaves, totalPorSup, totalGeral, corSup, size = 240, grown, nomeSup }: {
  chaves: string[]; totalPorSup: Map<string, number>; totalGeral: number; corSup: (k: string) => string; size?: number; grown: boolean; nomeSup?: (k: string) => string;
}) {
  const r = 36, stroke = 15, circum = 2 * Math.PI * r;
  const { show, hide } = useTip();
  let offset = 0;
  const segs = chaves.map((k) => {
    const pct = totalGeral > 0 ? (totalPorSup.get(k) ?? 0) / totalGeral : 0;
    const seg = { k, pct, offset }; offset += pct; return seg;
  });
  return (
    <svg viewBox="0 0 100 100" style={{ width: size, height: size, flexShrink: 0 }}>
      <circle cx={50} cy={50} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
      {segs.map((s) => (
        <circle key={s.k} cx={50} cy={50} r={r} fill="none" stroke={corSup(s.k)} strokeWidth={stroke - 1}
          strokeDasharray={`${(grown ? s.pct : 0) * circum} ${circum}`} strokeDashoffset={-(s.offset * circum)}
          transform="rotate(-90 50 50)" className="aprez-grow" strokeLinecap="butt" style={{ cursor: "pointer" }}
          onMouseMove={(e) => show({ titulo: nomeSup ? nomeSup(s.k) : s.k, linhas: [{ k: "Produção", v: `${formatNumero(totalPorSup.get(s.k) ?? 0)} pç`, cor: corSup(s.k) }, { k: "Participação", v: formatPercent(s.pct) }] }, e.clientX, e.clientY)}
          onMouseLeave={hide} />
      ))}
      <text x={50} y={47} textAnchor="middle" fontSize={6} fill="#64748b" fontWeight={700} letterSpacing={1}>TOTAL</text>
      <text x={50} y={58} textAnchor="middle" fontSize={11} fontWeight="bold" fill="#fff">{fmtK(totalGeral)}</text>
    </svg>
  );
}

/* ─── Slide: Supervisores (participação + progressão no tempo) ─── */
function SlideSupervisores({ stats, mesesSel, anosMultiplos, nomeSup, corSup }: {
  stats: Stats; mesesSel: MesInfo[]; anosMultiplos: boolean; nomeSup: (k: string) => string; corSup: (k: string) => string;
}) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const temEvolucao = mesesSel.length >= 2;
  const labels = mesesSel.map((m) => `${nomeMesAbrev(m.mes)}${anosMultiplos ? "/" + String(m.ano).slice(-2) : ""}`);
  const series = stats.chaves.map((k) => ({ label: nomeSup(k), color: corSup(k), valores: stats.porMes.map((pm) => pm.porSup.get(k) ?? 0) }));

  return (
    <div className="h-full flex flex-col">
      {/* topo: participação (rosca + barras) */}
      <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-6 lg:gap-10 items-center mb-5 shrink-0">
        <div className="justify-self-center aprez-in-scale" style={{ animationDelay: "0.1s" }}>
          <Donut chaves={stats.chaves} totalPorSup={stats.totalPorSup} totalGeral={stats.totalGeral} corSup={corSup} size={150} grown={grown} nomeSup={nomeSup} />
        </div>
        <div className="space-y-2.5">
          {stats.chaves.map((k, i) => {
            const tot = stats.totalPorSup.get(k) ?? 0;
            const pct = stats.totalGeral > 0 ? tot / stats.totalGeral : 0;
            const vals = stats.porMes.map((pm) => pm.porSup.get(k) ?? 0);
            const tend = vals.length >= 2 && vals[0] > 0 ? (vals[vals.length - 1] - vals[0]) / vals[0] : null;
            return (
              <div key={k} className="aprez-in" style={{ animationDelay: `${0.15 + i * 0.06}s`, cursor: "pointer" }}
                onMouseMove={(e) => show({ titulo: nomeSup(k), linhas: [{ k: "Produção", v: `${formatNumero(tot)} pç`, cor: corSup(k) }, { k: "Do total", v: formatPercent(pct) }, ...(tend !== null ? [{ k: "Variação no período", v: `${tend >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(tend))}`, cor: tend >= 0 ? "#34d399" : "#f87171" }] : [])] }, e.clientX, e.clientY)}
                onMouseLeave={hide}>
                <div className="flex items-baseline justify-between mb-1">
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: corSup(k) }} />
                    <span className={`font-bold text-lg truncate ${k === SEM ? "text-rose-400" : "text-white"}`}>{nomeSup(k)}</span>
                  </span>
                  <span className="flex items-baseline gap-3 shrink-0">
                    {tend !== null && <Delta pct={tend} className="text-sm" />}
                    <span className="text-slate-400 text-sm tabular-nums">{formatPercent(pct)}</span>
                    <span className="font-black text-white text-xl tabular-nums">{formatNumero(tot)}</span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${pct * 100}%` : "0%", background: corSup(k) }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* embaixo: evolução mês a mês com variação entre meses */}
      <div className="rounded-2xl border p-4 md:p-5 aprez-in-scale flex-1 min-h-0 flex flex-col" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.25s" }}>
        <div className="flex items-center justify-between gap-4 mb-2 shrink-0">
          <span className="text-xs uppercase tracking-widest text-slate-400">Produção mês a mês · variação entre meses</span>
          <div className="hidden sm:flex flex-wrap gap-x-4 gap-y-1">
            {stats.chaves.map((k) => (
              <span key={k} className="flex items-center gap-1.5 text-xs">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: corSup(k) }} />
                <span className={k === SEM ? "text-rose-400" : "text-slate-300"}>{nomeSup(k)}</span>
              </span>
            ))}
          </div>
        </div>
        {temEvolucao
          ? <div className="flex-1 min-h-0"><MultiLinha series={series} labels={labels} variacao fitH="100%" /></div>
          : <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">Escolha um escopo com 2+ meses na capa para ver a progressão.</div>}
      </div>
    </div>
  );
}

/* ─── Gráfico multi-linha (comparações); variacao = mostra Δ% entre meses ─── */
function MultiLinha({ series, labels, variacao, fitH }: {
  series: { label: string; color: string; valores: number[] }[]; labels: string[]; variacao?: boolean; fitH?: number | string;
}) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const n = labels.length;
  const allVals = series.flatMap((s) => s.valores);
  const maxVal = Math.max(...allVals, 1);
  const W = 1240, H = 460, PL = 86, PR = 30, PT = 24, PB = 48;
  const cW = W - PL - PR, cH = H - PT - PB;
  const x = (i: number) => n <= 1 ? PL + cW / 2 : PL + (i / (n - 1)) * cW;
  const y = (v: number) => PT + cH * (1 - v / maxVal);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={fitH ? "xMidYMid meet" : undefined} style={fitH ? { width: "100%", height: fitH, display: "block" } : { width: "100%", height: "auto", display: "block" }}>
      {[0, 0.25, 0.5, 0.75, 1].map((p) => {
        const yy = PT + cH * (1 - p);
        return <g key={p}>
          <line x1={PL} y1={yy} x2={W - PR} y2={yy} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
          <text x={PL - 12} y={yy + 5} textAnchor="end" fontSize={14} fill="#64748b" fontFamily="monospace">{fmtK(Math.round(maxVal * p))}</text>
        </g>;
      })}
      {labels.map((l, i) => <text key={i} x={x(i)} y={PT + cH + 28} textAnchor="middle" fontSize={15} fill="#94a3b8" fontWeight={600}>{l}</text>)}
      {series.map((s) => {
        const pts = s.valores.map((v, i) => `${x(i)},${y(v)}`).join(" ");
        const len = 4000;
        return <g key={s.label}>
          <polyline points={pts} fill="none" stroke={s.color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round"
            className="aprez-grow" style={{ strokeDasharray: len, strokeDashoffset: grown ? 0 : len }} />
          {s.valores.map((v, i) => {
            const ant = i > 0 ? s.valores[i - 1] : null;
            const d = ant && ant > 0 ? (v - ant) / ant : null;
            const td: TipData = { titulo: labels[i], linhas: [{ k: s.label, v: `${formatNumero(v)} pç`, cor: s.color }, ...(d !== null ? [{ k: "vs anterior", v: `${d >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(d))}`, cor: d >= 0 ? "#34d399" : "#f87171" }] : [])] };
            return <circle key={i} cx={x(i)} cy={y(v)} r={7} fill="#070b16" stroke={s.color} strokeWidth={3} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s", cursor: "pointer" }}
              onMouseMove={(e) => show(td, e.clientX, e.clientY)} onMouseLeave={hide} />;
          })}
          {/* Δ% entre meses consecutivos */}
          {variacao && s.valores.map((v, i) => {
            if (i === 0) return null;
            const ant = s.valores[i - 1];
            if (ant <= 0) return null;
            const pct = (v - ant) / ant;
            const mx = (x(i - 1) + x(i)) / 2, my = (y(ant) + y(v)) / 2 - 12;
            return <text key={`d${i}`} x={mx} y={my} textAnchor="middle" fontSize={13} fontWeight={800} fill={pct >= 0 ? "#34d399" : "#f87171"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .9s" }}>{pct >= 0 ? "▲" : "▼"}{formatPercent(Math.abs(pct), 0)}</text>;
          })}
        </g>;
      })}
    </svg>
  );
}

/* ─── Barras agrupadas A vs B (mês a mês, lado a lado) ─── */
function GroupedBars({ rotulos, serieA, serieB, grown, corA = "#599cff", corB = "#34d399", fitH }: {
  rotulos: string[]; serieA: number[]; serieB: number[]; grown: boolean; corA?: string; corB?: string; fitH?: number | string;
}) {
  const { show, hide } = useTip();
  const n = Math.max(rotulos.length, 1);
  const maxLabelLen = Math.max(1, ...rotulos.map((l) => l.length));
  const W = Math.max(640, n * 130), H = 330, PL = 70, PR = 20, PT = 52;
  const cW = W - PL - PR;
  const slot = cW / n, barW = Math.min(slot * 0.3, 46), gap = 6;
  // rótulos de data na diagonal quando não cabem lado a lado (evita sobreposição)
  const diag = maxLabelLen * 14 * 0.58 > slot;
  const PB = diag ? 72 : 40;
  const cH = H - PT - PB;
  const max = Math.max(1, ...serieA, ...serieB);
  const cx = (i: number) => PL + i * slot + slot / 2;
  const yb = (v: number) => PT + cH * (1 - v / max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={fitH ? "xMidYMid meet" : undefined} style={fitH ? { width: "100%", height: fitH, display: "block" } : { width: "100%", height: "auto", display: "block" }}>
      {[0, 0.5, 1].map((p) => {
        const y = PT + cH * (1 - p);
        return <g key={p}>
          <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
          <text x={PL - 10} y={y + 5} textAnchor="end" fontSize={13} fill="#64748b" fontFamily="monospace">{fmtK(Math.round(max * p))}</text>
        </g>;
      })}
      <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="rgba(255,255,255,0.16)" />
      {rotulos.map((l, i) => {
        const a = serieA[i] || 0, b = serieB[i] || 0;
        const xa = cx(i) - barW - gap / 2, xb = cx(i) + gap / 2;
        const ha = grown ? (a / max) * cH : 0, hb = grown ? (b / max) * cH : 0;
        const pct = a > 0 ? (b - a) / a : null;
        return <g key={i}>
          <rect className="aprez-grow" x={xa} y={PT + cH - ha} width={barW} height={ha} rx={4} fill={corA} />
          <rect className="aprez-grow" x={xb} y={PT + cH - hb} width={barW} height={hb} rx={4} fill={corB} />
          <text x={xa + barW / 2} y={yb(a) - 7} textAnchor="middle" fontSize={12} fontWeight={700} fill="#cbd5e1" opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(a)}</text>
          <text x={xb + barW / 2} y={yb(b) - 7} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff" opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(b)}</text>
          {pct !== null && <text x={cx(i)} y={26} textAnchor="middle" fontSize={13} fontWeight={800} fill={pct >= 0 ? "#34d399" : "#f87171"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .8s" }}>{pct >= 0 ? "▲" : "▼"} {formatPercent(Math.abs(pct))}</text>}
          <text x={cx(i)} y={PT + cH + (diag ? 16 : 24)} textAnchor={diag ? "end" : "middle"} fontSize={diag ? 13 : 14} fill="#94a3b8" fontWeight={600}
            transform={diag ? `rotate(-40 ${cx(i)} ${PT + cH + 16})` : undefined}>{l}</text>
          <rect x={cx(i) - slot / 2} y={PT} width={slot} height={cH} fill="transparent" style={{ cursor: "pointer" }}
            onMouseMove={(e) => show({ titulo: l, linhas: [{ k: "Período A", v: `${formatNumero(a)} pç`, cor: corA }, { k: "Período B", v: `${formatNumero(b)} pç`, cor: corB }, ...(pct !== null ? [{ k: "B vs A", v: `${pct >= 0 ? "▲" : "▼"} ${formatPercent(Math.abs(pct))}`, cor: pct >= 0 ? "#34d399" : "#f87171" }] : [])] }, e.clientX, e.clientY)} onMouseLeave={hide} />
        </g>;
      })}
    </svg>
  );
}

/** Linhas de tooltip com o grupo e o supervisor de um produto. */
function linhasDims(dims: Dimensao[], cod: string): TipLinha[] {
  return dims.map((d) => { const k = d.chave(cod); return { k: d.rot.Singular, v: d.nome(k), cor: d.cor(k) }; });
}

/* ─── Slide: Comparar períodos A vs B (conjuntos de meses, filtrável por grupo e por supervisor) ─── */
function SlideCmpPeriodo({ mesesA, mesesB, dims, filtros, setFiltros }: {
  mesesA: MesInfo[]; mesesB: MesInfo[]; dims: Dimensao[];
  filtros: Record<string, string>; setFiltros: (f: Record<string, string>) => void;
}) {
  const grown = useGrow();

  // Produtos que passam nos filtros; as barras empilham pela 1ª dimensão (grupo, se houver).
  const ativos = dims.filter((d) => filtros[d.id] && filtros[d.id] !== "todos");
  const passa = (cod: string) => ativos.every((d) => d.chave(cod) === filtros[d.id]);
  const dEmp = dims[0];
  const chaveSeg = (cod: string) => (dEmp ? dEmp.chave(cod) : "todos");
  const corSeg = (k: string) => (dEmp ? dEmp.cor(k) : "#599cff");
  const nomeSeg = (k: string) => (dEmp ? dEmp.nome(k) : "Produção");
  const somaPorSeg = (meses: MesInfo[]) => {
    const m = new Map<string, number>();
    for (const mi of meses) for (const it of mi.rel.itens) {
      if (!passa(it.cod)) continue;
      const k = chaveSeg(it.cod);
      m.set(k, (m.get(k) ?? 0) + it.producao);
    }
    return m;
  };

  const totGlobal = somaPorSeg([...mesesA, ...mesesB]);
  const chavesGlobais = Array.from(totGlobal.keys()).filter((k) => (totGlobal.get(k) ?? 0) > 0)
    .sort((x, y) => (x === SEM ? 1 : y === SEM ? -1 : (totGlobal.get(y) ?? 0) - (totGlobal.get(x) ?? 0)));

  // agrupamento manual de barras (1M = sem agrupar). O gráfico comporta 24 colunas sem problema.
  const nMax = Math.max(mesesA.length, mesesB.length);
  const opcoesK = [1, 2, 3, 6].filter((o) => o === 1 || nMax >= o * 2);
  const [kManual, setKManual] = useState(1);
  const k = opcoesK.includes(kManual) ? kManual : 1;
  const proxK = () => setKManual(opcoesK[(opcoesK.indexOf(k) + 1) % opcoesK.length]);
  const bucketize = (arr: MesInfo[]) => { const g: MesInfo[][] = []; for (let i = 0; i < arr.length; i += k) g.push(arr.slice(i, i + k)); return g; };
  const rotG = (g: MesInfo[]) => k === 1 ? nomeMesAbrev(g[0].mes) : `${nomeMesAbrev(g[0].mes)}–${nomeMesAbrev(g[g.length - 1].mes)}`;
  const segOf = (blocos: MesInfo[][]) => {
    const somas = blocos.map(somaPorSeg);
    return chavesGlobais.map((c) => ({ key: c, color: corSeg(c), valores: somas.map((m) => m.get(c) ?? 0) }));
  };

  const gA = bucketize(mesesA), gB = bucketize(mesesB);
  const rotA = gA.map(rotG), rotB = gB.map(rotG);
  const segA = segOf(gA), segB = segOf(gB);
  const totMes = (seg: { valores: number[] }[], i: number) => seg.reduce((s, x) => s + (x.valores[i] || 0), 0);
  const totalA = rotA.reduce((s, _, i) => s + totMes(segA, i), 0);
  const totalB = rotB.reduce((s, _, i) => s + totMes(segB, i), 0);
  const maxBar = Math.max(1, ...rotA.map((_, i) => totMes(segA, i)), ...rotB.map((_, i) => totMes(segB, i)));
  const delta = totalA > 0 ? (totalB - totalA) / totalA : 0;
  const supLabel = ativos.length > 0 ? ativos.map((d) => d.nome(filtros[d.id])).join(" · ") : "Todos os produtos";

  // mesmos meses (ex.: T1/25 vs T1/26) → um único gráfico de barras lado a lado
  const numA = mesesA.map((mi) => mi.mes), numB = mesesB.map((mi) => mi.mes);
  const alinhado = numA.length > 0 && numA.length === numB.length && numA.every((m, i) => m === numB[i]);
  const serieMesA = rotA.map((_, i) => totMes(segA, i));
  const serieMesB = rotB.map((_, i) => totMes(segB, i));
  const semDados = mesesA.length === 0 || mesesB.length === 0;
  const lblA = periodoTexto(mesesA), lblB = periodoTexto(mesesB);

  const Header = ({ lado, cor, total, label }: { lado: string; cor: string; total: number; label: string }) => (
    <div className="rounded-2xl border p-5 aprez-in" style={{ background: "var(--aprez-surface)", borderColor: cor + "55" }}>
      <div className="flex items-center gap-2 mb-2">
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: cor }} />
        <span className="text-xs uppercase tracking-widest text-slate-400">Período {lado} · {label}</span>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-4xl md:text-5xl font-black text-white tabular-nums leading-none">{formatNumero(total)}</span>
        <span className="text-slate-500 text-sm mb-1">peças</span>
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col">
      <div className="flex flex-wrap items-center gap-3 mb-5 shrink-0">
        {dims.map((d) => (
          <React.Fragment key={d.id}>
            <span className="text-xs uppercase tracking-widest text-slate-500">Filtrar {d.rot.singular}</span>
            <select value={filtros[d.id] ?? "todos"} onChange={(e) => setFiltros({ ...filtros, [d.id]: e.target.value })}
              className="bg-transparent border rounded-lg px-3 py-2 text-sm font-semibold text-white outline-none cursor-pointer"
              style={{ borderColor: "var(--aprez-border)" }}>
              <option value="todos" style={{ background: "#0f1629" }}>{d.rot.todos}</option>
              {Array.from(new Set(Object.values(d.mapa))).map((k) => ({ k, nome: d.nome(k) }))
                .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
                .map(({ k, nome }) => <option key={k} value={k} style={{ background: "#0f1629" }}>{nome}</option>)}
            </select>
          </React.Fragment>
        ))}
        {opcoesK.length > 1 && (
          <button onClick={proxK} title="Agrupar barras por período (clique para alternar)"
            className="aprez-ctrl h-9 px-4 gap-2 !rounded-full text-sm font-bold" style={{ color: "#fff", borderColor: "var(--aprez-accent)" }}>
            <span style={{ color: "var(--aprez-accent)" }}>⤢</span> Agrupar: {k}M
          </button>
        )}
        <span className="text-xs text-slate-500">{supLabel}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 md:gap-5 mb-5 shrink-0">
        <Header lado="A" cor="#599cff" total={totalA} label={lblA} />
        <div className="flex md:flex-col items-center justify-center gap-1 aprez-in-scale" style={{ animationDelay: "0.15s" }}>
          <div className="text-xs uppercase tracking-widest text-slate-400">Variação</div>
          <div className="text-4xl md:text-5xl"><Delta pct={delta} /></div>
          <div className="text-slate-500 text-sm tabular-nums">{totalB - totalA >= 0 ? "+" : ""}{formatNumero(totalB - totalA)}</div>
        </div>
        <Header lado="B" cor="#34d399" total={totalB} label={lblB} />
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        {semDados ? (
          <div className="flex-1 flex items-center justify-center text-slate-500">Sem dados nos períodos para o filtro escolhido.</div>
        ) : alinhado ? (
          <>
            <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale flex-1 min-h-0 flex flex-col" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)" }}>
              <GroupedBars rotulos={rotA} serieA={serieMesA} serieB={serieMesB} grown={grown} fitH="100%" />
            </div>
            <div className="mt-4 flex items-center justify-center gap-7 text-sm aprez-in-fade shrink-0">
              <span className="flex items-center gap-2 text-slate-300"><span className="w-4 h-3 rounded-sm" style={{ background: "#599cff" }} /> {lblA}</span>
              <span className="flex items-center gap-2 text-slate-300"><span className="w-4 h-3 rounded-sm" style={{ background: "#34d399" }} /> {lblB}</span>
              <span className="text-slate-500">▲▼ = diferença período a período</span>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 flex-1 min-h-0">
              <div className="rounded-2xl border p-5 aprez-in flex flex-col min-h-0" style={{ borderColor: "#599cff55", background: "var(--aprez-surface)" }}>
                <div className="text-xs uppercase tracking-widest text-slate-400 mb-2 shrink-0">{lblA}</div>
                <div className="flex-1 min-h-0"><BarrasEmpilhadas rotulos={rotA} segmentos={segA} max={maxBar} grown={grown} fitH="100%" variacao rotuloSeg={nomeSeg} /></div>
              </div>
              <div className="rounded-2xl border p-5 aprez-in flex flex-col min-h-0" style={{ borderColor: "#34d39955", background: "var(--aprez-surface)" }}>
                <div className="text-xs uppercase tracking-widest text-slate-400 mb-2 shrink-0">{lblB}</div>
                <div className="flex-1 min-h-0"><BarrasEmpilhadas rotulos={rotB} segmentos={segB} max={maxBar} grown={grown} fitH="100%" variacao rotuloSeg={nomeSeg} /></div>
              </div>
            </div>
            {dEmp && chavesGlobais.length > 1 && (
              <div className="mt-4 aprez-in-fade shrink-0"><LegendaSup chaves={chavesGlobais} nomeSup={nomeSeg} corSup={corSeg} /></div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ─── Slide: Análise por família (agrupa variações) ─── */
function SlideFamilias({ stats, mesesSel, anosMultiplos, sel, setSel }: {
  stats: Stats; mesesSel: MesInfo[]; anosMultiplos: boolean; sel: string; setSel: (s: string) => void;
}) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const familias = useMemo(() => agruparFamilias(stats.produtos, mesesSel.length), [stats.produtos, mesesSel.length]);
  const skus = stats.produtos.length;

  useEffect(() => {
    if (familias.length > 0 && !familias.some((f) => f.nome === sel)) setSel(familias[0].nome);
  }, [familias, sel, setSel]);

  const maxFam = Math.max(1, ...familias.map((f) => f.total));
  const atual = familias.find((f) => f.nome === sel) ?? familias[0];
  const rotulos = mesesSel.map((m) => `${nomeMesAbrev(m.mes)}${anosMultiplos ? "/" + String(m.ano).slice(-2) : ""}`);

  return (
    <div className="h-full flex flex-col">
      <p className="text-slate-400 mb-4 text-sm shrink-0">
        <strong className="text-slate-200">{familias.length}</strong> famílias agrupadas a partir de <strong className="text-slate-200">{skus}</strong> variações (SKUs) — clique numa família para detalhar.
      </p>

      <div className="grid lg:grid-cols-[1fr_2fr] gap-6 flex-1 min-h-0">
        {/* ranking de TODAS as famílias (clicável, com rolagem local) */}
        <div className="flex flex-col gap-1.5 min-h-0 overflow-y-auto aprez-scroll pr-1">
          {familias.map((f, i) => {
            const ativo = f.nome === atual?.nome;
            return (
              <button key={f.nome} onClick={() => setSel(f.nome)}
                onMouseMove={(e) => show({ titulo: f.nome, linhas: [{ k: "Produção", v: `${formatNumero(f.total)} pç`, cor: "#599cff" }, { k: "Do total", v: formatPercent(f.total / Math.max(stats.totalGeral, 1)) }, { k: "Variações", v: String(f.variacoes.length) }] }, e.clientX, e.clientY)}
                onMouseLeave={hide}
                className="aprez-in w-full text-left rounded-lg border px-3 py-1.5 transition-colors shrink-0"
                style={{ animationDelay: `${0.06 + Math.min(i, 12) * 0.04}s`, background: ativo ? "rgba(89,156,255,0.12)" : "var(--aprez-surface)", borderColor: ativo ? "#599cff" : "var(--aprez-border)" }}>
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <span className="font-bold text-white truncate text-sm">{f.nome}</span>
                  <span className="shrink-0 flex items-baseline gap-2">
                    <span className="text-xs text-slate-500">{f.variacoes.length} var.</span>
                    <span className="tabular-nums font-black text-white text-sm">{formatNumero(f.total)}</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(f.total / maxFam) * 100}%` : "0%", background: ativo ? "linear-gradient(90deg,#599cff,#1f59e0)" : "rgba(148,163,184,0.5)" }} />
                </div>
              </button>
            );
          })}
        </div>

        {/* detalhe da família selecionada (com paginação das variações) */}
        {atual && <DetalheFamilia key={atual.nome} familia={atual} rotulos={rotulos} mostrarChart={mesesSel.length >= 2} totalGeral={stats.totalGeral} />}
      </div>
    </div>
  );
}

function DetalheFamilia({ familia, rotulos, mostrarChart, totalGeral }: {
  familia: Familia; rotulos: string[]; mostrarChart: boolean; totalGeral: number;
}) {
  const grown = useGrow();
  const { show, hide } = useTip();
  const PER = 4;
  const [pag, setPag] = useState(0);
  const ordenadas = useMemo(() => [...familia.variacoes].sort((a, b) => b.total - a.total), [familia]);
  const maxVar = Math.max(1, ...ordenadas.map((v) => v.total));
  const totalPag = Math.ceil(ordenadas.length / PER);
  const pagina = ordenadas.slice(pag * PER, pag * PER + PER);
  const fs = serieStats(familia.porMes);
  const mmUlt = fs.mediaMovel[fs.mediaMovel.length - 1] ?? 0;
  const nM = familia.porMes.length;
  const desvioFam = nM ? Math.sqrt(familia.porMes.reduce((s, v) => s + (v - fs.media) ** 2, 0) / nM) : 0;

  // Agrupa o gráfico quando há muitos meses (≤14 barras) — evita barras espremidas.
  const bk = nM <= 14 ? 1 : Math.ceil(nM / 14);
  const chartVals: number[] = [];
  const chartRot: string[] = [];
  for (let i = 0; i < nM; i += bk) {
    const sliceV = familia.porMes.slice(i, i + bk);
    chartVals.push(sliceV.reduce((a, b) => a + b, 0));
    chartRot.push(bk === 1 ? rotulos[i] : `${rotulos[i]}–${rotulos[Math.min(i + bk - 1, nM - 1)]}`);
  }
  const maxMesFam = Math.max(1, ...chartVals);
  const chartMedia = chartVals.length ? Math.round(chartVals.reduce((a, b) => a + b, 0) / chartVals.length) : 0;

  return (
    <div className="rounded-2xl border p-5 md:p-6 aprez-in-scale flex flex-col h-full min-h-0" style={{ background: "var(--aprez-surface)", borderColor: "#599cff55" }}>
      <div className="flex items-start justify-between gap-3 mb-1 shrink-0">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-widest text-slate-400">Família</div>
          <div className="text-2xl font-black text-white leading-tight truncate">{familia.nome}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-3xl font-black text-white tabular-nums">{formatNumero(familia.total)}</div>
          <div className="text-xs text-slate-500">{ordenadas.length} variações · {formatPercent(familia.total / Math.max(totalGeral, 1))} do total</div>
        </div>
      </div>

      {/* gráfico ocupa 2/3 do espaço útil; variações 1/3 */}
      {mostrarChart && (
        <div className="mt-3 mb-3 flex-[2] min-h-0 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-1 flex-wrap shrink-0">
            <span className="text-xs uppercase tracking-widest text-slate-500">Evolução da família{bk > 1 ? ` · agrupado ${bk}m` : " · variação entre meses"}</span>
            <span className="flex items-center gap-x-4 gap-y-1 text-xs text-slate-400 flex-wrap">
              <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-2.5 rounded-sm" style={{ background: "#599cff" }} /> Produção</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t-[3px] border-slate-200" /> Méd. móvel</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: corCresc(fs.slope) }} /> Tendência</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full border-2 border-emerald-400" /> Projeção</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-2.5 rounded-sm bg-amber-400/20 border border-amber-400/40" /> Média ± σ</span>
            </span>
          </div>
          <div className="flex-1 min-h-0">
            <ComboChart vals={chartVals} rots={chartRot} cor="#599cff" grown={grown} />
          </div>
        </div>
      )}

      <div className={`${mostrarChart ? "flex-[1]" : "flex-1"} min-h-0 flex flex-col`} style={{ minHeight: "9rem" }}>
        <div className="flex items-center justify-between mb-2 shrink-0">
          <span className="text-xs uppercase tracking-widest text-slate-500">Variações por volume</span>
          {totalPag > 1 && (
            <span className="flex items-center gap-1.5">
              <button onClick={() => setPag((p) => Math.max(0, p - 1))} disabled={pag === 0} className="aprez-ctrl w-7 h-7 text-base leading-none">‹</button>
              <span className="text-xs text-slate-400 tabular-nums w-12 text-center">{pag + 1}/{totalPag}</span>
              <button onClick={() => setPag((p) => Math.min(totalPag - 1, p + 1))} disabled={pag === totalPag - 1} className="aprez-ctrl w-7 h-7 text-base leading-none">›</button>
            </span>
          )}
        </div>
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
          {pagina.map((v) => (
            <div key={v.cod} className="flex flex-col justify-center" style={{ cursor: "pointer" }}
              onMouseMove={(e) => show({ titulo: v.produto, linhas: [{ k: "Código", v: v.cod }, { k: "Produção", v: `${formatNumero(v.total)} pç`, cor: "#599cff" }, { k: "Da família", v: formatPercent(v.total / Math.max(familia.total, 1)) }] }, e.clientX, e.clientY)}
              onMouseLeave={hide}>
              <div className="flex items-baseline justify-between text-sm mb-1">
                <span className="text-slate-200 truncate">{v.produto}</span>
                <span className="tabular-nums font-bold text-white shrink-0 ml-2">{formatNumero(v.total)}</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(v.total / maxVar) * 100}%` : "0%", background: "#599cff" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── Slide: Encerramento ─── */
function SlideFim({ stats, mesesSel }: { stats: Stats; mesesSel: MesInfo[] }) {
  return (
    <div className="text-center">
      <div className="bg-white rounded-2xl p-4 inline-block shadow-2xl aprez-in-scale mb-10"><img src="/assets/logo_sr.png" alt="São Romão" className="h-16 w-auto" /></div>
      <div className="text-2xl md:text-3xl text-slate-300 aprez-in" style={{ animationDelay: "0.1s" }}>{periodoTexto(mesesSel)}</div>
      <div className="mt-6 text-6xl md:text-8xl font-black text-white tabular-nums aprez-in" style={{ animationDelay: "0.2s" }}>{formatNumero(stats.totalGeral)}</div>
      <div className="text-slate-400 mt-2 aprez-in" style={{ animationDelay: "0.25s" }}>peças produzidas no período</div>
      <div className="mt-12 text-sm text-slate-500 aprez-in-fade" style={{ animationDelay: "0.4s" }}>Ferramentas São Romão · Emitido em {new Date().toLocaleDateString("pt-BR")}</div>
    </div>
  );
}
