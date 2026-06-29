"use client";

// ============================================================================
// MODO APRESENTAÇÃO — deck em tela cheia, tema "boardroom" escuro.
// Monta slides a partir dos mesmos dados dos Relatórios e oferece três telas de
// comparação (períodos, produtos e supervisores). Navegação manual (setas/clique)
// + auto-play opcional. Botões na tela e atalhos de teclado.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/Store";
import { formatNumero, formatPercent } from "@/lib/format";
import { nomeMes, nomeMesAbrev, competenciaPorExtenso } from "@/lib/competencia";
import type { RelatorioImportado, Supervisor } from "@/lib/types";

const SEM = "__sem__";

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

/** Produção de um mês, filtrada por supervisor ("todos" = total geral). */
function valorMes(mi: MesInfo, sup: string, mapa: Record<string, string>): number {
  if (sup === "todos") return mi.rel.itens.reduce((s, i) => s + i.producao, 0);
  let s = 0;
  for (const it of mi.rel.itens) if ((mapa[it.cod] ?? SEM) === sup) s += it.producao;
  return s;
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
  const { relatorios, supervisores, mapa, carregado } = useStore();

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

  // Escopo geral do deck (capa/kpis/evolução/ranking/supervisores).
  const [escopo, setEscopo] = useState<"3" | "6" | "12" | "ano" | "todos">("todos");
  const mesesSel = useMemo<MesInfo[]>(() => {
    if (mesesDisponiveis.length === 0) return [];
    if (escopo === "todos") return mesesDisponiveis;
    if (escopo === "ano") {
      const ult = mesesDisponiveis[mesesDisponiveis.length - 1].ano;
      return mesesDisponiveis.filter((m) => m.ano === ult);
    }
    return mesesDisponiveis.slice(-parseInt(escopo));
  }, [mesesDisponiveis, escopo]);

  const stats = useMemo(() => computeStats(mesesSel, mapa), [mesesSel, mapa]);
  const anosMultiplos = useMemo(() => new Set(mesesSel.map((m) => m.ano)).size > 1, [mesesSel]);

  const nomeSup = useCallback((k: string) => k === SEM ? "Sem supervisor" : supervisores.find((s) => s.id === k)?.nome ?? "—", [supervisores]);
  const corSup = useCallback((k: string) => k === SEM ? "#f87171" : supervisores.find((s) => s.id === k)?.cor ?? "#94a3b8", [supervisores]);

  // ── estados das comparações ──
  const [cmpUnidade, setCmpUnidade] = useState<Unidade>("semestre");
  const [cmpSup, setCmpSup] = useState<string>("todos");
  const [cmpA, setCmpA] = useState<string>("");
  const [cmpB, setCmpB] = useState<string>("");
  const [familiaSel, setFamiliaSel] = useState<string>("");

  // ── deck ──
  const slides = useMemo(() => {
    const arr: { id: string; render: () => React.ReactNode }[] = [];
    arr.push({ id: "capa", render: () => <SlideCapa stats={stats} mesesSel={mesesSel} escopo={escopo} setEscopo={setEscopo} totalMeses={mesesDisponiveis.length} /> });
    arr.push({ id: "kpis", render: () => <SlideKPIs stats={stats} /> });
    if (mesesSel.length >= 2) arr.push({ id: "evolucao", render: () => <SlideEvolucao stats={stats} anosMultiplos={anosMultiplos} /> });
    if (mesesSel.length >= 3) arr.push({ id: "diagnostico", render: () => <SlideDiagnostico stats={stats} mesesSel={mesesSel} nomeSup={nomeSup} /> });
    if (stats.produtos.length > 0) arr.push({ id: "ranking", render: () => <SlideRanking stats={stats} nomeSup={nomeSup} corSup={corSup} /> });
    if (stats.produtos.length >= 2) arr.push({ id: "familia", render: () => <SlideFamilias stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} sel={familiaSel} setSel={setFamiliaSel} /> });
    if (stats.chaves.length > 0) arr.push({ id: "supervisores", render: () => <SlideSupervisores stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} nomeSup={nomeSup} corSup={corSup} /> });
    if (mesesDisponiveis.length >= 2) arr.push({ id: "cmp-periodo", render: () => <SlideCmpPeriodo meses={mesesDisponiveis} mapa={mapa} supervisores={supervisores} unidade={cmpUnidade} setUnidade={setCmpUnidade} sup={cmpSup} setSup={setCmpSup} a={cmpA} b={cmpB} setA={setCmpA} setB={setCmpB} nomeSup={nomeSup} corSup={corSup} /> });
    arr.push({ id: "fim", render: () => <SlideFim stats={stats} mesesSel={mesesSel} /> });
    return arr;
  }, [stats, mesesSel, mesesDisponiveis, escopo, anosMultiplos, nomeSup, corSup, mapa, supervisores, cmpUnidade, cmpSup, cmpA, cmpB, familiaSel]);

  const [idx, setIdx] = useState(0);
  const [auto, setAuto] = useState(false);
  const total = slides.length;
  const clampedIdx = Math.min(idx, total - 1);

  const irPara = useCallback((n: number) => setIdx(() => Math.max(0, Math.min(total - 1, n))), [total]);
  const prox = useCallback(() => setIdx((i) => (i + 1 < total ? i + 1 : i)), [total]);
  const ant = useCallback(() => setIdx((i) => (i > 0 ? i - 1 : 0)), []);

  // auto-play
  useEffect(() => {
    if (!auto) return;
    if (clampedIdx >= total - 1) { setAuto(false); return; }
    const t = setTimeout(() => setIdx((i) => Math.min(total - 1, i + 1)), 9000);
    return () => clearTimeout(t);
  }, [auto, clampedIdx, total]);

  const sair = useCallback(() => { router.push("/relatorios"); }, [router]);

  // atalhos de teclado (tela cheia fica por conta do F11 do Windows)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      switch (e.key) {
        case "ArrowRight": case "PageDown": case " ": e.preventDefault(); setAuto(false); prox(); break;
        case "ArrowLeft": case "PageUp": e.preventDefault(); setAuto(false); ant(); break;
        case "Home": setAuto(false); irPara(0); break;
        case "End": setAuto(false); irPara(total - 1); break;
        case "p": case "P": setAuto((a) => !a); break;
        case "Escape": sair(); break;
        default:
          if (/^[1-9]$/.test(e.key)) { setAuto(false); irPara(parseInt(e.key) - 1); }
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
    <div className="aprez-root fixed inset-0 z-[60] flex flex-col select-none" style={{ background: "var(--aprez-bg)", color: "#f8fafc" }}>
      {/* brilho de fundo */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-[44rem] h-[44rem] rounded-full opacity-[0.13] blur-3xl" style={{ background: "radial-gradient(circle, #599cff, transparent 70%)" }} />
        <div className="absolute -bottom-52 -left-40 w-[40rem] h-[40rem] rounded-full opacity-[0.10] blur-3xl" style={{ background: "radial-gradient(circle, #a78bfa, transparent 70%)" }} />
      </div>

      {/* topo: só a marca + uma saída discreta */}
      <header className="relative shrink-0 flex items-center justify-between px-8 pt-5">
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

      {/* conteúdo do slide (clique avança; setas navegam) */}
      <main className="relative flex-1 min-h-0 overflow-hidden px-8 md:px-16 lg:px-24 flex flex-col justify-center"
        onClick={(e) => { if (e.target === e.currentTarget) { setAuto(false); prox(); } }}>
        <div key={clampedIdx} className="w-full max-w-[1500px] mx-auto">
          {slides[clampedIdx]?.render()}
        </div>
      </main>

      {/* rodapé: indicador de páginas + auto-play */}
      <footer className="relative shrink-0 px-8 pb-5 pt-2 flex items-center justify-center gap-5">
        <div className="flex items-center gap-1.5">
          {slides.map((s, i) => (
            <button key={s.id} onClick={() => { setAuto(false); irPara(i); }} title={`Slide ${i + 1}`}
              className="h-2 rounded-full transition-all"
              style={{ width: i === clampedIdx ? 26 : 8, background: i === clampedIdx ? "var(--aprez-accent)" : "rgba(255,255,255,0.22)" }} />
          ))}
        </div>
        <button onClick={() => setAuto((a) => !a)} title="Apresentar automaticamente (P)"
          className="aprez-ctrl h-11 px-5 gap-2 !rounded-full text-sm font-semibold"
          data-on={auto} style={auto ? { background: "var(--aprez-accent)", color: "#fff", borderColor: "var(--aprez-accent)" } : undefined}>
          {auto ? Ico.pause : Ico.play}<span>{auto ? "Pausar" : "Auto-play"}</span>
        </button>
      </footer>
    </div>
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
  return <span className={`tabular-nums font-bold ${pos ? "text-emerald-400" : "text-rose-400"} ${className}`}>{pos ? "▲" : "▼"} {formatPercent(Math.abs(pct))}</span>;
}

/* ─── Slide: Capa ─── */
function SlideCapa({ stats, mesesSel, escopo, setEscopo, totalMeses }: {
  stats: Stats; mesesSel: MesInfo[]; escopo: string; setEscopo: (e: any) => void; totalMeses: number;
}) {
  const opts: { id: string; label: string }[] = [
    { id: "3", label: "3 meses" }, { id: "6", label: "6 meses" }, { id: "12", label: "12 meses" },
    { id: "ano", label: "Este ano" }, { id: "todos", label: "Tudo" },
  ];
  return (
    <div className="text-center md:text-left">
      <Kicker>São Romão · Apresentação executiva</Kicker>
      <h1 className="text-5xl md:text-7xl lg:text-8xl font-black tracking-tighter text-white leading-[0.95] aprez-in" style={{ animationDelay: "0.05s" }}>
        {periodoTexto(mesesSel)}
      </h1>
      <div className="mt-8 md:mt-12 flex flex-col md:flex-row md:items-end gap-8 md:gap-16 aprez-in" style={{ animationDelay: "0.18s" }}>
        <div>
          <div className="text-sm uppercase tracking-widest text-slate-400 mb-1">Produção total</div>
          <div className="text-6xl md:text-8xl font-black text-white tabular-nums leading-none">{formatNumero(stats.totalGeral)}</div>
          <div className="text-slate-400 mt-2">peças no período</div>
        </div>
        {mesesSel.length >= 2 && (
          <div className="md:pb-3">
            <div className="text-sm uppercase tracking-widest text-slate-400 mb-1">Variação no período</div>
            <div className="text-4xl md:text-5xl"><Delta pct={stats.variacaoPeriodo} /></div>
          </div>
        )}
      </div>

      <div className="mt-10 md:mt-14 flex flex-wrap items-center gap-2 justify-center md:justify-start aprez-in" style={{ animationDelay: "0.3s" }}>
        <span className="text-xs uppercase tracking-widest text-slate-500 mr-1">Período em foco:</span>
        {opts.map((o) => (
          <button key={o.id} className="aprez-chip" data-on={escopo === o.id} onClick={() => setEscopo(o.id)}>{o.label}</button>
        ))}
        <span className="text-xs text-slate-500 ml-1">· {mesesSel.length}/{totalMeses} meses</span>
      </div>
    </div>
  );
}

/* ─── Mini sparkline (tendência recente em miniatura) ─── */
function Sparkline({ valores, cor = "#599cff", w = 132, h = 34 }: { valores: number[]; cor?: string; w?: number; h?: number }) {
  const uid = React.useId().replace(/[:]/g, "");
  if (valores.length < 2) return null;
  const max = Math.max(...valores), min = Math.min(...valores), r = (max - min) || 1;
  const pts = valores.map((v, i) => `${(i / (valores.length - 1)) * w},${h - ((v - min) / r) * (h - 6) - 3}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: h }} preserveAspectRatio="none">
      <defs><linearGradient id={`sp${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={cor} stopOpacity={0.35} /><stop offset="100%" stopColor={cor} stopOpacity={0} /></linearGradient></defs>
      <polygon points={`${pts} ${w},${h} 0,${h}`} fill={`url(#sp${uid})`} />
      <polyline points={pts} fill="none" stroke={cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* ─── Card de métrica profissional ─── */
function MetricCard({ rotulo, valor, sub, delta, valorCor, spark, destaque, idx }: {
  rotulo: string; valor: string; sub?: string; delta?: number | null; valorCor?: string;
  spark?: React.ReactNode; destaque?: boolean; idx: number;
}) {
  return (
    <div className="aprez-in rounded-2xl p-5 md:p-6 border flex flex-col justify-between"
      style={{ animationDelay: `${0.08 + idx * 0.05}s`, minHeight: 158, background: destaque ? "linear-gradient(135deg,#1f59e0,#3377f6)" : "var(--aprez-surface)", borderColor: destaque ? "transparent" : "var(--aprez-border)" }}>
      <div className="flex items-start justify-between gap-2">
        <div className={`text-xs uppercase tracking-widest ${destaque ? "text-blue-100" : "text-slate-400"}`}>{rotulo}</div>
        {delta !== undefined && delta !== null && <Delta pct={delta} className="text-sm shrink-0" />}
      </div>
      <div className="mt-2">
        <div className="text-3xl md:text-5xl font-black tabular-nums leading-none" style={{ color: valorCor ?? "#fff" }}>{valor}</div>
        {sub && <div className={`mt-1.5 text-sm ${destaque ? "text-blue-100" : "text-slate-500"}`}>{sub}</div>}
      </div>
      {spark && <div className="mt-3 -mb-1">{spark}</div>}
    </div>
  );
}

function rotuloCV(cv: number) { return cv < 0.1 ? "Muito estável" : cv < 0.2 ? "Estável" : cv < 0.35 ? "Moderada" : "Alta variação"; }
function corCresc(v: number) { return v >= 0 ? "#34d399" : "#f87171"; }
const sinalPct = (v: number) => `${v >= 0 ? "+" : ""}${formatPercent(v)}`;

/* ─── Slide: Indicadores (métricas modernas) ─── */
function SlideKPIs({ stats }: { stats: Stats }) {
  const totais = stats.porMes.map((p) => p.total);
  const mmUlt = stats.mediaMovel[stats.mediaMovel.length - 1] ?? 0;
  const slopeMes = Math.round(stats.slope);

  const cards: React.ReactNode[] = [];
  let i = 0;
  cards.push(<MetricCard key="tot" idx={i++} destaque rotulo="Total produzido" valor={formatNumero(stats.totalGeral)} sub={`peças · ${stats.porMes.length} ${stats.porMes.length === 1 ? "mês" : "meses"}`} spark={<Sparkline valores={totais} cor="#bcd9ff" />} />);
  cards.push(<MetricCard key="med" idx={i++} rotulo="Média mensal" valor={formatNumero(stats.mediaMensal)} sub="peças/mês" />);
  cards.push(<MetricCard key="mm" idx={i++} rotulo="Média móvel 3m" valor={formatNumero(mmUlt)} sub="tendência recente" spark={<Sparkline valores={stats.mediaMovel} cor="#e2e8f0" />} />);
  cards.push(<MetricCard key="proj" idx={i++} rotulo="Projeção próx. mês" valor={formatNumero(stats.forecast)} valorCor="#34d399" sub="regressão linear" />);
  cards.push(<MetricCard key="tend" idx={i++} rotulo="Tendência" valor={`${slopeMes >= 0 ? "+" : ""}${formatNumero(slopeMes)}`} valorCor={corCresc(stats.slope)} sub="peças/mês" />);
  if (stats.momentum !== null) cards.push(<MetricCard key="mom" idx={i++} rotulo="Momentum" valor={sinalPct(stats.momentum)} valorCor={corCresc(stats.momentum)} sub="últ. 3m vs 3m ant." />);
  if (stats.mom !== null) cards.push(<MetricCard key="moM" idx={i++} rotulo="Var. mês (MoM)" valor={sinalPct(stats.mom)} valorCor={corCresc(stats.mom)} sub="vs mês anterior" />);
  if (stats.yoy !== null) cards.push(<MetricCard key="yoy" idx={i++} rotulo="Var. ano (YoY)" valor={sinalPct(stats.yoy)} valorCor={corCresc(stats.yoy)} sub="vs ano anterior" />);
  cards.push(<MetricCard key="cv" idx={i++} rotulo="Consistência" valor={rotuloCV(stats.cv)} valorCor={stats.cv < 0.2 ? "#34d399" : stats.cv < 0.35 ? "#fbbf24" : "#f87171"} sub={`CV ${formatPercent(stats.cv)} · σ ${formatNumero(Math.round(stats.desvio))}`} />);
  cards.push(<MetricCard key="par" idx={i++} rotulo="Concentração (Pareto)" valor={String(stats.paretoCount)} sub={`produto${stats.paretoCount !== 1 ? "s" : ""} = 80% do total`} />);

  return (
    <div>
      <Kicker>Visão geral · indicadores</Kicker>
      <Titulo>Indicadores de desempenho</Titulo>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{cards}</div>
    </div>
  );
}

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
function SlideDiagnostico({ stats, mesesSel, nomeSup }: { stats: Stats; mesesSel: MesInfo[]; nomeSup: (k: string) => string }) {
  const slopeMes = Math.round(stats.slope);
  const melhor = stats.melhorMesIdx >= 0 ? mesesSel[stats.melhorMesIdx] : null;
  const lider = stats.chaves.find((k) => k !== SEM);
  const ins: { cor: string; texto: React.ReactNode }[] = [];

  ins.push({ cor: stats.slope >= 0 ? "verde" : "vermelho", texto: <>Produção em tendência {stats.slope >= 0 ? "de alta" : "de queda"} (<b className="text-white">{slopeMes >= 0 ? "+" : ""}{formatNumero(slopeMes)}</b>/mês). Projeção de <b className="text-white">{formatNumero(stats.forecast)}</b> peças no próximo mês.</> });
  if (stats.momentum !== null) ins.push({ cor: stats.momentum >= 0 ? "verde" : "vermelho", texto: <>Momentum {stats.momentum >= 0 ? "positivo" : "negativo"}: últimos 3 meses <b className="text-white">{sinalPct(stats.momentum)}</b> vs o trimestre anterior.</> });
  if (stats.mom !== null) ins.push({ cor: stats.mom >= 0 ? "verde" : "vermelho", texto: <>No último mês, a produção {stats.mom >= 0 ? "subiu" : "caiu"} <b className="text-white">{formatPercent(Math.abs(stats.mom))}</b> ante o anterior.</> });
  if (stats.yoy !== null) ins.push({ cor: stats.yoy >= 0 ? "verde" : "vermelho", texto: <>Comparação anual (YoY): <b className="text-white">{sinalPct(stats.yoy)}</b> frente ao mesmo mês do ano passado.</> });
  ins.push({ cor: "amarelo", texto: <>Consistência <b className="text-white">{rotuloCV(stats.cv)}</b> — CV de {formatPercent(stats.cv)} (desvio de {formatNumero(Math.round(stats.desvio))} peças/mês).</> });
  ins.push({ cor: "azul", texto: <>Concentração: <b className="text-white">{stats.paretoCount}</b> produto{stats.paretoCount !== 1 ? "s" : ""} respondem por 80% do volume (Pareto).</> });
  if (melhor) ins.push({ cor: "roxo", texto: <>Pico de produção em <b className="text-white">{capitalizar(nomeMes(melhor.mes))}</b>: <b className="text-white">{formatNumero(stats.pico)}</b> peças.</> });
  if (lider) ins.push({ cor: "azul", texto: <><b className="text-white">{nomeSup(lider)}</b> concentra {formatPercent((stats.totalPorSup.get(lider) ?? 0) / Math.max(stats.totalGeral, 1))} da produção.</> });

  const consistencia = Math.max(0, 1 - stats.cv);
  const corCV = stats.cv < 0.2 ? "#34d399" : stats.cv < 0.35 ? "#fbbf24" : "#f87171";

  return (
    <div>
      <Kicker>Leitura analítica</Kicker>
      <Titulo>Diagnóstico do período</Titulo>
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
          {ins.map((x, i) => (
            <div key={i} className="aprez-in rounded-xl border-l-4 pr-4 pl-4 py-3.5 text-[15px] leading-relaxed text-slate-300"
              style={{ animationDelay: `${0.08 + i * 0.06}s`, borderColor: INS_COR[x.cor], background: "var(--aprez-surface)" }}>
              {x.texto}
            </div>
          ))}
        </div>
        <div className="rounded-2xl border p-6 flex flex-col items-center justify-center gap-4 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.2s" }}>
          <Gauge frac={consistencia} cor={corCV} />
          <div className="text-center -mt-1">
            <div className="text-xl font-black" style={{ color: corCV }}>{rotuloCV(stats.cv)}</div>
            <div className="text-xs uppercase tracking-widest text-slate-500 mt-0.5">Consistência · CV {formatPercent(stats.cv)}</div>
          </div>
          <div className="grid grid-cols-2 gap-4 w-full text-center pt-1 border-t" style={{ borderColor: "var(--aprez-border)" }}>
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-400 mb-1">Projeção</div>
              <div className="text-2xl font-black text-emerald-400 tabular-nums">{formatNumero(stats.forecast)}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-400 mb-1">Momentum</div>
              <div className="text-2xl font-black tabular-nums" style={{ color: stats.momentum !== null ? corCresc(stats.momentum) : "#94a3b8" }}>
                {stats.momentum !== null ? sinalPct(stats.momentum) : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Barras empilhadas (composição por supervisor) ─── */
function BarrasEmpilhadas({ rotulos, segmentos, max, grown, height = 220, large = false, media }: {
  rotulos: string[];
  segmentos: { key: string; color: string; valores: number[] }[];
  max: number; grown: boolean; height?: number; large?: boolean; media?: number;
}) {
  const uid = React.useId().replace(/[:]/g, "");
  const n = Math.max(rotulos.length, 1);
  const W = Math.max(large ? 680 : 300, n * (large ? 100 : 82));
  const H = height, PL = large ? 72 : 46, PR = 16, PT = 30, PB = 34;
  const cW = W - PL - PR, cH = H - PT - PB;
  const slot = cW / n, barW = Math.min(slot * 0.62, large ? 74 : 56);
  const cx = (i: number) => PL + i * slot + slot / 2;
  const yTop = (v: number) => PT + cH * (1 - v / max);
  const totais = rotulos.map((_, i) => segmentos.reduce((s, seg) => s + (seg.valores[i] || 0), 0));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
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
            return <rect key={si} x={cx(i) - barW / 2} y={y} width={barW} height={h} fill={seg.color} rx={topo ? 4 : 0} />;
          });
        })}
      </g>
      {media !== undefined && (
        <line x1={PL} y1={yTop(media)} x2={W - PR} y2={yTop(media)} stroke="#fbbf24" strokeWidth={2} strokeDasharray="7,5" opacity={grown ? 0.85 : 0} style={{ transition: "opacity .6s .7s" }} />
      )}
      {totais.map((t, i) => t > 0 ? (
        <text key={i} x={cx(i)} y={yTop(t) - 9} textAnchor="middle" fontSize={large ? 16 : 13} fontWeight={700} fill="#e2e8f0" opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(t)}</text>
      ) : null)}
      {rotulos.map((l, i) => <text key={i} x={cx(i)} y={PT + cH + 23} textAnchor="middle" fontSize={large ? 15 : 13} fill="#94a3b8" fontWeight={600}>{l}</text>)}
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

/* ─── Slide: Evolução (gráfico combinado profissional) ─── */
function SlideEvolucao({ stats, anosMultiplos }: { stats: Stats; anosMultiplos: boolean }) {
  const grown = useGrow();
  const uid = React.useId().replace(/[:]/g, "");
  const totais = stats.porMes.map((p) => p.total);
  const n = totais.length;
  const temForecast = n >= 3;
  const rotulos = stats.porMes.map((pm) => `${nomeMesAbrev(pm.info.mes)}${anosMultiplos ? "/" + String(pm.info.ano).slice(-2) : ""}`);

  const slots = n + (temForecast ? 1 : 0);
  const W = Math.max(900, slots * 96), H = 460, PL = 76, PR = 28, PT = 34, PB = 44;
  const cW = W - PL - PR, cH = H - PT - PB;
  // eixo dinâmico: amplia a escala para diferenças pequenas ficarem visíveis
  const valoresGraf = [...totais, ...stats.mediaMovel, ...(temForecast ? [stats.forecast] : [])];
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
  const maxI = totais.indexOf(stats.pico);

  const bandaTop = cy(stats.mediaMensal + stats.desvio);
  const bandaBot = cy(stats.mediaMensal - stats.desvio);
  const mmPts = stats.mediaMovel.map((v, i) => `${cx(i)},${cy(v)}`).join(" ");
  const xMed = (n - 1) / 2;
  const intercept = stats.mediaMensal - stats.slope * xMed;
  const trendY = (i: number) => cy(intercept + stats.slope * i);
  const trendPts = Array.from({ length: slots }, (_, i) => `${cx(i)},${trendY(i)}`).join(" ");
  const lineLen = 5000;

  return (
    <div>
      <Kicker>Linha do tempo · análise</Kicker>
      <Titulo>Evolução e tendência</Titulo>
      <p className="text-slate-400 -mt-4 mb-4 text-sm">Produção mensal com média móvel de 3 meses, linha de tendência, projeção do próximo mês e banda de controle (média ± desvio).</p>

      <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.1s" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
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

          {/* banda de controle (média ± desvio) */}
          {stats.desvio > 0 && <rect x={PL} y={bandaTop} width={cW} height={Math.max(0, bandaBot - bandaTop)} fill="#fbbf24" opacity={grown ? 0.08 : 0} style={{ transition: "opacity .6s .6s" }} />}

          {/* barras */}
          <g clipPath={`url(#clip${uid})`}>
            {totais.map((v, i) => (
              <rect key={i} x={cx(i) - barW / 2} y={cy(v)} width={barW} height={barH(v)} rx={5} fill={i === maxI ? "#fbbf24" : `url(#bg${uid})`} />
            ))}
            {/* barra-projeção (contorno) */}
            {temForecast && <rect x={cx(n) - barW / 2} y={cy(stats.forecast)} width={barW} height={barH(stats.forecast)} rx={5} fill="#34d399" opacity={0.18} stroke="#34d399" strokeWidth={1.5} strokeDasharray="4,3" />}
          </g>

          {/* média (linha pontilhada) */}
          <line x1={PL} y1={cy(stats.mediaMensal)} x2={W - PR} y2={cy(stats.mediaMensal)} stroke="#fbbf24" strokeWidth={1.5} strokeDasharray="2,4" opacity={grown ? 0.6 : 0} style={{ transition: "opacity .6s .7s" }} />

          {/* tendência */}
          {n >= 2 && <polyline points={trendPts} fill="none" stroke={stats.slope >= 0 ? "#34d399" : "#f87171"} strokeWidth={2.5} strokeDasharray="8,5" strokeLinecap="round" className="aprez-grow" style={{ strokeDasharray: lineLen, strokeDashoffset: grown ? 0 : lineLen }} />}

          {/* média móvel 3m */}
          {n >= 3 && <polyline points={mmPts} fill="none" stroke="#e2e8f0" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" className="aprez-grow" style={{ strokeDasharray: lineLen, strokeDashoffset: grown ? 0 : lineLen }} />}
          {n >= 3 && stats.mediaMovel.map((v, i) => <circle key={i} cx={cx(i)} cy={cy(v)} r={4.5} fill="#070b16" stroke="#e2e8f0" strokeWidth={2.5} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .8s" }} />)}

          {/* projeção: marcador + rótulo */}
          {temForecast && <g opacity={grown ? 1 : 0} style={{ transition: "opacity .5s 1s" }}>
            <circle cx={cx(n)} cy={cy(stats.forecast)} r={6} fill="#070b16" stroke="#34d399" strokeWidth={3} />
            <text x={cx(n)} y={cy(stats.forecast) - 14} textAnchor="middle" fontSize={14} fontWeight={700} fill="#34d399">{fmtK(stats.forecast)}</text>
          </g>}

          {/* rótulos do eixo X + valores das barras */}
          {totais.map((v, i) => <g key={i}>
            <text x={cx(i)} y={cy(v) - 10} textAnchor="middle" fontSize={13} fontWeight={700} fill={i === maxI ? "#fbbf24" : "#94a3b8"} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }}>{fmtK(v)}</text>
            <text x={cx(i)} y={PT + cH + 26} textAnchor="middle" fontSize={14} fill="#94a3b8" fontWeight={600}>{rotulos[i]}</text>
          </g>)}
          {temForecast && <text x={cx(n)} y={PT + cH + 26} textAnchor="middle" fontSize={13} fill="#34d399" fontWeight={700}>proj.</text>}
          <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="rgba(255,255,255,0.16)" />
        </svg>
      </div>

      {/* legenda + leitura */}
      <div className="mt-5 flex flex-wrap items-center gap-x-7 gap-y-2 text-sm aprez-in-fade" style={{ animationDelay: "0.5s" }}>
        <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-4 h-3 rounded-sm" style={{ background: "#599cff" }} /> Produção</span>
        <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-6 border-t-[3px] border-slate-200" /> Média móvel 3m</span>
        <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-6 border-t-2 border-dashed" style={{ borderColor: stats.slope >= 0 ? "#34d399" : "#f87171" }} /> Tendência</span>
        {temForecast && <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-3 h-3 rounded-full border-2 border-emerald-400" /> Projeção: <strong className="text-white">{formatNumero(stats.forecast)}</strong></span>}
        <span className="flex items-center gap-2 text-slate-300"><span className="inline-block w-4 h-3 rounded-sm bg-amber-400/20 border border-amber-400/40" /> Média ± desvio</span>
        {eixoAmpliado && <span className="text-slate-500 italic">· eixo ampliado ({fmtK(domMin)}–{fmtK(Math.round(domMax))}) p/ destacar diferenças</span>}
      </div>
    </div>
  );
}

/* ─── Slide: Ranking de produtos ─── */
function SlideRanking({ stats, nomeSup, corSup }: { stats: Stats; nomeSup: (k: string) => string; corSup: (k: string) => string }) {
  const grown = useGrow();
  const top = stats.produtos.slice(0, 10);
  const maxProd = Math.max(...top.map((p) => p.total), 1);
  return (
    <div>
      <Kicker>Ranking</Kicker>
      <Titulo>Top 10 produtos</Titulo>
      <div className="space-y-2.5">
        {top.map((p, i) => (
          <div key={p.cod} className="aprez-in flex items-center gap-4" style={{ animationDelay: `${0.08 + i * 0.05}s` }}>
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
            <div className="hidden lg:flex items-center gap-1.5 w-44 shrink-0">
              <span className="w-2 h-2 rounded-full" style={{ background: corSup(p.supKey) }} />
              <span className="text-sm text-slate-400 truncate">{nomeSup(p.supKey)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Donut ─── */
function Donut({ chaves, totalPorSup, totalGeral, corSup, size = 240, grown }: {
  chaves: string[]; totalPorSup: Map<string, number>; totalGeral: number; corSup: (k: string) => string; size?: number; grown: boolean;
}) {
  const r = 36, stroke = 15, circum = 2 * Math.PI * r;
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
          transform="rotate(-90 50 50)" className="aprez-grow" strokeLinecap="butt" />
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
  const temEvolucao = mesesSel.length >= 2;
  const labels = mesesSel.map((m) => `${nomeMesAbrev(m.mes)}${anosMultiplos ? "/" + String(m.ano).slice(-2) : ""}`);
  const series = stats.chaves.map((k) => ({ label: nomeSup(k), color: corSup(k), valores: stats.porMes.map((pm) => pm.porSup.get(k) ?? 0) }));

  return (
    <div>
      <Kicker>Supervisores · evolução e participação</Kicker>
      <Titulo>Progressão por supervisor</Titulo>
      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-6 items-start">
        {/* progressão no tempo (comparação) */}
        <div className="rounded-2xl border p-4 md:p-5 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.1s" }}>
          <div className="text-xs uppercase tracking-widest text-slate-400 mb-2">Produção mês a mês</div>
          {temEvolucao
            ? <MultiLinha series={series} labels={labels} />
            : <div className="text-slate-500 text-sm py-10 text-center">Escolha um escopo com 2+ meses na capa para ver a progressão.</div>}
        </div>

        {/* participação (donut + ranking compacto) */}
        <div className="flex flex-col items-center gap-4">
          <Donut chaves={stats.chaves} totalPorSup={stats.totalPorSup} totalGeral={stats.totalGeral} corSup={corSup} size={200} grown={grown} />
          <div className="w-full space-y-2.5">
            {stats.chaves.map((k, i) => {
              const tot = stats.totalPorSup.get(k) ?? 0;
              const pct = stats.totalGeral > 0 ? tot / stats.totalGeral : 0;
              const vals = stats.porMes.map((pm) => pm.porSup.get(k) ?? 0);
              const tend = vals.length >= 2 && vals[0] > 0 ? (vals[vals.length - 1] - vals[0]) / vals[0] : null;
              return (
                <div key={k} className="aprez-in" style={{ animationDelay: `${0.15 + i * 0.06}s` }}>
                  <div className="flex items-baseline justify-between mb-1">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: corSup(k) }} />
                      <span className={`font-bold truncate ${k === SEM ? "text-rose-400" : "text-white"}`}>{nomeSup(k)}</span>
                    </span>
                    <span className="flex items-baseline gap-2 shrink-0">
                      {tend !== null && <Delta pct={tend} className="text-xs" />}
                      <span className="text-slate-400 text-xs tabular-nums">{formatPercent(pct)}</span>
                      <span className="font-black text-white tabular-nums">{formatNumero(tot)}</span>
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
      </div>
    </div>
  );
}

/* ─── Gráfico multi-linha (comparações) ─── */
function MultiLinha({ series, labels }: { series: { label: string; color: string; valores: number[] }[]; labels: string[] }) {
  const grown = useGrow();
  const n = labels.length;
  const allVals = series.flatMap((s) => s.valores);
  const maxVal = Math.max(...allVals, 1);
  const W = 1240, H = 460, PL = 86, PR = 30, PT = 24, PB = 48;
  const cW = W - PL - PR, cH = H - PT - PB;
  const x = (i: number) => n <= 1 ? PL + cW / 2 : PL + (i / (n - 1)) * cW;
  const y = (v: number) => PT + cH * (1 - v / maxVal);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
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
          {s.valores.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={5.5} fill="#070b16" stroke={s.color} strokeWidth={3} opacity={grown ? 1 : 0} style={{ transition: "opacity .5s .6s" }} />)}
        </g>;
      })}
    </svg>
  );
}

/* ─── Barras agrupadas A vs B (mês a mês, lado a lado) ─── */
function GroupedBars({ rotulos, serieA, serieB, grown, corA = "#599cff", corB = "#34d399" }: {
  rotulos: string[]; serieA: number[]; serieB: number[]; grown: boolean; corA?: string; corB?: string;
}) {
  const n = Math.max(rotulos.length, 1);
  const W = Math.max(640, n * 130), H = 330, PL = 70, PR = 20, PT = 52, PB = 40;
  const cW = W - PL - PR, cH = H - PT - PB;
  const max = Math.max(1, ...serieA, ...serieB);
  const slot = cW / n, barW = Math.min(slot * 0.3, 46), gap = 6;
  const cx = (i: number) => PL + i * slot + slot / 2;
  const yb = (v: number) => PT + cH * (1 - v / max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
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
          <text x={cx(i)} y={PT + cH + 24} textAnchor="middle" fontSize={14} fill="#94a3b8" fontWeight={600}>{l}</text>
        </g>;
      })}
    </svg>
  );
}

/* ─── Slide: Comparar períodos (semestre / ano / mês, filtrável por supervisor) ─── */
function SlideCmpPeriodo({ meses, mapa, supervisores, unidade, setUnidade, sup, setSup, a, b, setA, setB, nomeSup, corSup }: {
  meses: MesInfo[]; mapa: Record<string, string>; supervisores: Supervisor[];
  unidade: Unidade; setUnidade: (u: Unidade) => void; sup: string; setSup: (s: string) => void;
  a: string; b: string; setA: (c: string) => void; setB: (c: string) => void;
  nomeSup: (k: string) => string; corSup: (k: string) => string;
}) {
  const grown = useGrow();
  const periodos = useMemo(() => buildPeriodos(meses, unidade), [meses, unidade]);

  // garante A/B válidos para a unidade atual (B = mais recente, A = anterior)
  useEffect(() => {
    const keys = periodos.map((p) => p.key);
    if (keys.length === 0) return;
    if (!keys.includes(b)) setB(keys[keys.length - 1]);
    if (!keys.includes(a)) setA(keys[Math.max(0, keys.length - 2)]);
  }, [periodos, a, b, setA, setB]);

  const pA = periodos.find((p) => p.key === a);
  const pB = periodos.find((p) => p.key === b);

  // ordem global de supervisores (cores/empilhamento consistentes entre A e B)
  const chavesGlobais = useMemo(() => {
    const tot = new Map<string, number>();
    for (const mi of meses) for (const [k, v] of porSupDoRel(mi.rel, mapa)) tot.set(k, (tot.get(k) ?? 0) + v);
    return Array.from(tot.keys()).filter((k) => (tot.get(k) ?? 0) > 0)
      .sort((x, y) => (x === SEM ? 1 : y === SEM ? -1 : (tot.get(y) ?? 0) - (tot.get(x) ?? 0)));
  }, [meses, mapa]);

  // segmentos empilhados de um período (por supervisor, ou um único quando filtrado)
  const segDe = (p?: Periodo) => {
    if (!p) return [] as { key: string; color: string; valores: number[] }[];
    if (sup !== "todos") return [{ key: sup, color: corSup(sup), valores: p.meses.map((mi) => valorMes(mi, sup, mapa)) }];
    return chavesGlobais.map((k) => ({ key: k, color: corSup(k), valores: p.meses.map((mi) => porSupDoRel(mi.rel, mapa).get(k) ?? 0) }));
  };
  const segA = segDe(pA), segB = segDe(pB);
  const rotA = pA ? pA.meses.map((mi) => nomeMesAbrev(mi.mes)) : [];
  const rotB = pB ? pB.meses.map((mi) => nomeMesAbrev(mi.mes)) : [];
  const totMes = (seg: { valores: number[] }[], i: number) => seg.reduce((s, x) => s + (x.valores[i] || 0), 0);
  const totalA = rotA.reduce((s, _, i) => s + totMes(segA, i), 0);
  const totalB = rotB.reduce((s, _, i) => s + totMes(segB, i), 0);
  const maxBar = Math.max(1, ...rotA.map((_, i) => totMes(segA, i)), ...rotB.map((_, i) => totMes(segB, i)));
  const delta = totalA > 0 ? (totalB - totalA) / totalA : 0;
  const supLabel = sup === "todos" ? "Todos os supervisores" : nomeSup(sup);

  // quando os dois períodos cobrem os MESMOS meses (ex.: 1ºsem/25 vs 1ºsem/26),
  // mostramos um único gráfico de barras lado a lado.
  const mesesNumA = pA ? pA.meses.map((mi) => mi.mes) : [];
  const mesesNumB = pB ? pB.meses.map((mi) => mi.mes) : [];
  const alinhado = mesesNumA.length > 0 && mesesNumA.length === mesesNumB.length && mesesNumA.every((m, i) => m === mesesNumB[i]);
  const serieMesA = rotA.map((_, i) => totMes(segA, i));
  const serieMesB = rotB.map((_, i) => totMes(segB, i));
  const semDados = rotA.length === 0 || rotB.length === 0;

  const SelHeader = ({ lado, cor, total, periodo }: { lado: "A" | "B"; cor: string; total: number; periodo?: Periodo }) => (
    <div className="rounded-2xl border p-5 aprez-in" style={{ background: "var(--aprez-surface)", borderColor: cor + "55" }}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs uppercase tracking-widest text-slate-400">Período {lado}</span>
        <select value={lado === "A" ? a : b} onChange={(e) => (lado === "A" ? setA : setB)(e.target.value)}
          className="bg-transparent border rounded-lg px-3 py-1.5 text-sm font-bold outline-none cursor-pointer max-w-[12rem]"
          style={{ borderColor: cor, color: "#fff" }}>
          {periodos.map((p) => <option key={p.key} value={p.key} style={{ background: "#0f1629", color: "#fff" }}>{p.label}</option>)}
        </select>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-4xl md:text-5xl font-black text-white tabular-nums leading-none">{formatNumero(total)}</span>
        <span className="text-slate-500 text-sm mb-1">peças</span>
      </div>
    </div>
  );

  const UNIDADES: [Unidade, string][] = [["mes", "Mês"], ["bimestre", "Bimestre"], ["trimestre", "Trimestre"], ["semestre", "Semestre"], ["ano", "Ano"]];

  return (
    <div>
      <Kicker>Comparativo</Kicker>
      <Titulo>Período vs período</Titulo>

      {/* controles: granularidade (dropdown) + supervisor */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-widest text-slate-500">Agrupar por</span>
          <select value={unidade} onChange={(e) => setUnidade(e.target.value as Unidade)}
            className="bg-transparent border rounded-lg px-3 py-2 text-sm font-semibold text-white outline-none cursor-pointer"
            style={{ borderColor: "var(--aprez-border)" }}>
            {UNIDADES.map(([u, lbl]) => <option key={u} value={u} style={{ background: "#0f1629" }}>{lbl}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-widest text-slate-500">Supervisor</span>
          <select value={sup} onChange={(e) => setSup(e.target.value)}
            className="bg-transparent border rounded-lg px-3 py-2 text-sm font-semibold text-white outline-none cursor-pointer"
            style={{ borderColor: "var(--aprez-border)" }}>
            <option value="todos" style={{ background: "#0f1629" }}>Todos os supervisores</option>
            {supervisores.map((s) => <option key={s.id} value={s.id} style={{ background: "#0f1629" }}>{s.nome}</option>)}
          </select>
        </div>
        <span className="text-xs text-slate-500">{supLabel}</span>
      </div>

      {/* cabeçalho: A / Δ / B */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 md:gap-5 mb-5">
        <SelHeader lado="A" cor="#599cff" total={totalA} periodo={pA} />
        <div className="flex md:flex-col items-center justify-center gap-1 aprez-in-scale" style={{ animationDelay: "0.15s" }}>
          <div className="text-xs uppercase tracking-widest text-slate-400">Variação</div>
          <div className="text-4xl md:text-5xl"><Delta pct={delta} /></div>
          <div className="text-slate-500 text-sm tabular-nums">{totalB - totalA >= 0 ? "+" : ""}{formatNumero(totalB - totalA)}</div>
        </div>
        <SelHeader lado="B" cor="#34d399" total={totalB} periodo={pB} />
      </div>

      {/* gráfico */}
      {semDados ? (
        <div className="text-slate-500 text-center py-10">Sem dados nos períodos para o supervisor escolhido.</div>
      ) : alinhado ? (
        <>
          <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)" }}>
            <GroupedBars rotulos={rotA} serieA={serieMesA} serieB={serieMesB} grown={grown} />
          </div>
          <div className="mt-4 flex items-center justify-center gap-7 text-sm aprez-in-fade">
            <span className="flex items-center gap-2 text-slate-300"><span className="w-4 h-3 rounded-sm" style={{ background: "#599cff" }} /> {pA?.label}</span>
            <span className="flex items-center gap-2 text-slate-300"><span className="w-4 h-3 rounded-sm" style={{ background: "#34d399" }} /> {pB?.label}</span>
            <span className="text-slate-500">▲▼ = diferença mês a mês</span>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border p-5 aprez-in" style={{ borderColor: "#599cff55", background: "var(--aprez-surface)" }}>
              <div className="text-xs uppercase tracking-widest text-slate-400 mb-2">{pA?.label}</div>
              <BarrasEmpilhadas rotulos={rotA} segmentos={segA} max={maxBar} grown={grown} height={210} />
            </div>
            <div className="rounded-2xl border p-5 aprez-in" style={{ borderColor: "#34d39955", background: "var(--aprez-surface)" }}>
              <div className="text-xs uppercase tracking-widest text-slate-400 mb-2">{pB?.label}</div>
              <BarrasEmpilhadas rotulos={rotB} segmentos={segB} max={maxBar} grown={grown} height={210} />
            </div>
          </div>
          {sup === "todos" && chavesGlobais.length > 0 && (
            <div className="mt-4 aprez-in-fade"><LegendaSup chaves={chavesGlobais} nomeSup={nomeSup} corSup={corSup} /></div>
          )}
        </>
      )}
    </div>
  );
}

/* ─── Slide: Análise por família (agrupa variações) ─── */
function SlideFamilias({ stats, mesesSel, anosMultiplos, sel, setSel }: {
  stats: Stats; mesesSel: MesInfo[]; anosMultiplos: boolean; sel: string; setSel: (s: string) => void;
}) {
  const grown = useGrow();
  const familias = useMemo(() => agruparFamilias(stats.produtos, mesesSel.length), [stats.produtos, mesesSel.length]);
  const skus = stats.produtos.length;

  useEffect(() => {
    if (familias.length > 0 && !familias.some((f) => f.nome === sel)) setSel(familias[0].nome);
  }, [familias, sel, setSel]);

  const top = familias.slice(0, 8);
  const maxFam = Math.max(1, ...top.map((f) => f.total));
  const atual = familias.find((f) => f.nome === sel) ?? familias[0];
  const rotulos = mesesSel.map((m) => `${nomeMesAbrev(m.mes)}${anosMultiplos ? "/" + String(m.ano).slice(-2) : ""}`);

  return (
    <div>
      <Kicker>Composição · agrupamento</Kicker>
      <Titulo>Análise por família</Titulo>
      <p className="text-slate-400 -mt-4 mb-5 text-sm">
        <strong className="text-slate-200">{familias.length}</strong> famílias agrupadas a partir de <strong className="text-slate-200">{skus}</strong> variações (SKUs) — clique numa família para detalhar.
      </p>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* ranking de famílias (clicável) */}
        <div className="space-y-2">
          {top.map((f, i) => {
            const ativo = f.nome === atual?.nome;
            return (
              <button key={f.nome} onClick={() => setSel(f.nome)}
                className="aprez-in w-full text-left rounded-xl border px-4 py-3 transition-colors"
                style={{ animationDelay: `${0.06 + i * 0.05}s`, background: ativo ? "rgba(89,156,255,0.12)" : "var(--aprez-surface)", borderColor: ativo ? "#599cff" : "var(--aprez-border)" }}>
                <div className="flex items-baseline justify-between gap-3 mb-1.5">
                  <span className="font-bold text-white truncate">{f.nome}</span>
                  <span className="shrink-0 flex items-baseline gap-2">
                    <span className="text-xs text-slate-500">{f.variacoes.length} var.</span>
                    <span className="tabular-nums font-black text-white">{formatNumero(f.total)}</span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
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
  const PER = 5;
  const [pag, setPag] = useState(0);
  const ordenadas = useMemo(() => [...familia.variacoes].sort((a, b) => b.total - a.total), [familia]);
  const maxVar = Math.max(1, ...ordenadas.map((v) => v.total));
  const maxMesFam = Math.max(1, ...familia.porMes);
  const totalPag = Math.ceil(ordenadas.length / PER);
  const pagina = ordenadas.slice(pag * PER, pag * PER + PER);

  return (
    <div className="rounded-2xl border p-5 md:p-6 aprez-in-scale flex flex-col" style={{ background: "var(--aprez-surface)", borderColor: "#599cff55" }}>
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-widest text-slate-400">Família</div>
          <div className="text-2xl font-black text-white leading-tight truncate">{familia.nome}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-3xl font-black text-white tabular-nums">{formatNumero(familia.total)}</div>
          <div className="text-xs text-slate-500">{ordenadas.length} variações · {formatPercent(familia.total / Math.max(totalGeral, 1))} do total</div>
        </div>
      </div>

      {mostrarChart && (
        <div className="mt-3 mb-4">
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-1">Evolução da família</div>
          <BarrasEmpilhadas rotulos={rotulos} segmentos={[{ key: familia.nome, color: "#599cff", valores: familia.porMes }]} max={maxMesFam} grown={grown} height={150} />
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <span className="text-xs uppercase tracking-widest text-slate-500">Variações por volume</span>
        {totalPag > 1 && (
          <span className="flex items-center gap-1.5">
            <button onClick={() => setPag((p) => Math.max(0, p - 1))} disabled={pag === 0} className="aprez-ctrl w-7 h-7 text-base leading-none">‹</button>
            <span className="text-xs text-slate-400 tabular-nums w-12 text-center">{pag + 1}/{totalPag}</span>
            <button onClick={() => setPag((p) => Math.min(totalPag - 1, p + 1))} disabled={pag === totalPag - 1} className="aprez-ctrl w-7 h-7 text-base leading-none">›</button>
          </span>
        )}
      </div>
      <div className="space-y-2">
        {pagina.map((v) => (
          <div key={v.cod}>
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
