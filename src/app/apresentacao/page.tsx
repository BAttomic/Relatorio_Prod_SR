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
import type { RelatorioImportado } from "@/lib/types";

const SEM = "__sem__";
const PALETA = ["#599cff", "#34d399", "#fbbf24", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#4ade80", "#e879f9", "#38bdf8"];

interface MesInfo { comp: string; mes: number; ano: number; rel: RelatorioImportado; }
interface LinhaProduto { cod: string; produto: string; supKey: string; porMes: number[]; total: number; }
interface PorMes { info: MesInfo; porSup: Map<string, number>; total: number; }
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
  let acum = 0, paretoCount = 0;
  for (const p of produtos) { acum += p.total; paretoCount++; if (totalGeral > 0 && acum / totalGeral >= 0.8) break; }
  return { porMes, totalGeral, mediaMensal, melhorMesIdx, totalPorSup, chaves, produtos, slope, variacaoPeriodo, paretoCount };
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
  prev: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>,
  next: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>,
  play: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4" /></svg>,
  pause: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>,
  full: <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" /></svg>,
  download: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>,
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
  const [periodoA, setPeriodoA] = useState<string>("");
  const [periodoB, setPeriodoB] = useState<string>("");
  const [produtosCmp, setProdutosCmp] = useState<Set<string>>(new Set());
  const [supsCmp, setSupsCmp] = useState<Set<string>>(new Set());
  const initRef = useRef(false);
  useEffect(() => {
    if (initRef.current || mesesDisponiveis.length === 0) return;
    initRef.current = true;
    const n = mesesDisponiveis.length;
    setPeriodoB(mesesDisponiveis[n - 1].comp);
    setPeriodoA(mesesDisponiveis[Math.max(0, n - 2)].comp);
  }, [mesesDisponiveis]);
  useEffect(() => {
    // sincroniza seleção de produtos/sup com o escopo atual
    setProdutosCmp(new Set(stats.produtos.slice(0, 3).map((p) => p.cod)));
    setSupsCmp(new Set(stats.chaves.filter((k) => k !== SEM).slice(0, 5)));
  }, [stats.produtos, stats.chaves]);

  // ── deck ──
  const slides = useMemo(() => {
    const arr: { id: string; render: () => React.ReactNode }[] = [];
    arr.push({ id: "capa", render: () => <SlideCapa stats={stats} mesesSel={mesesSel} escopo={escopo} setEscopo={setEscopo} totalMeses={mesesDisponiveis.length} /> });
    arr.push({ id: "kpis", render: () => <SlideKPIs stats={stats} mesesSel={mesesSel} nomeSup={nomeSup} /> });
    if (mesesSel.length >= 2) arr.push({ id: "evolucao", render: () => <SlideEvolucao stats={stats} anosMultiplos={anosMultiplos} /> });
    if (stats.produtos.length > 0) arr.push({ id: "ranking", render: () => <SlideRanking stats={stats} nomeSup={nomeSup} corSup={corSup} /> });
    if (stats.chaves.length > 0) arr.push({ id: "supervisores", render: () => <SlideSupervisores stats={stats} nomeSup={nomeSup} corSup={corSup} /> });
    if (mesesDisponiveis.length >= 2) arr.push({ id: "cmp-periodo", render: () => <SlideCmpPeriodo meses={mesesDisponiveis} mapa={mapa} a={periodoA} b={periodoB} setA={setPeriodoA} setB={setPeriodoB} nomeSup={nomeSup} corSup={corSup} /> });
    if (stats.produtos.length >= 2) arr.push({ id: "cmp-produto", render: () => <SlideCmpProduto stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} sel={produtosCmp} setSel={setProdutosCmp} /> });
    if (stats.chaves.filter((k) => k !== SEM).length >= 2) arr.push({ id: "cmp-sup", render: () => <SlideCmpSupervisor stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} sel={supsCmp} setSel={setSupsCmp} nomeSup={nomeSup} corSup={corSup} /> });
    arr.push({ id: "fim", render: () => <SlideFim stats={stats} mesesSel={mesesSel} /> });
    return arr;
  }, [stats, mesesSel, mesesDisponiveis, escopo, anosMultiplos, nomeSup, corSup, mapa, periodoA, periodoB, produtosCmp, supsCmp]);

  const [idx, setIdx] = useState(0);
  const [auto, setAuto] = useState(false);
  const [isFull, setIsFull] = useState(false);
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

  const sair = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    router.push("/relatorios");
  }, [router]);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }, []);

  // "Baixar PDF" → reaproveita o relatório completo (A4) e dispara o Exportar PDF.
  const baixarPDF = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    router.push("/relatorios?print=1");
  }, [router]);

  useEffect(() => {
    const onFs = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      switch (e.key) {
        case "ArrowRight": case "PageDown": case " ": e.preventDefault(); setAuto(false); prox(); break;
        case "ArrowLeft": case "PageUp": e.preventDefault(); setAuto(false); ant(); break;
        case "Home": setAuto(false); irPara(0); break;
        case "End": setAuto(false); irPara(total - 1); break;
        case "f": case "F": toggleFull(); break;
        case "p": case "P": setAuto((a) => !a); break;
        case "b": case "B": baixarPDF(); break;
        case "Escape":
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          else sair();
          break;
        default:
          if (/^[1-9]$/.test(e.key)) { setAuto(false); irPara(parseInt(e.key) - 1); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prox, ant, irPara, total, toggleFull, sair, baixarPDF]);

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

      {/* topo */}
      <header className="relative shrink-0 flex items-center justify-between px-8 pt-5">
        <div className="flex items-center gap-3">
          <div className="bg-white rounded-md p-1.5 shadow-lg">
            <img src="/assets/logo_sr.png" alt="São Romão" className="h-6 w-auto" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">Relatório de Produção</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-slate-500 font-medium">{clampedIdx + 1} / {total}</span>
          <button onClick={baixarPDF} title="Baixar PDF do relatório completo (B)" className="aprez-ctrl h-9 px-3.5 gap-2 !rounded-full text-sm font-semibold">{Ico.download}<span className="hidden sm:inline">Baixar PDF</span></button>
          <button onClick={toggleFull} title="Tela cheia (F)" className="aprez-ctrl w-9 h-9">{Ico.full}</button>
          <button onClick={sair} title="Sair (Esc)" className="aprez-ctrl w-9 h-9">{Ico.close}</button>
        </div>
      </header>

      {/* conteúdo do slide */}
      <main className="relative flex-1 min-h-0 overflow-hidden px-8 md:px-16 lg:px-24 flex flex-col justify-center"
        onClick={(e) => { if (e.target === e.currentTarget) { setAuto(false); prox(); } }}>
        <div key={clampedIdx} className="w-full max-w-[1500px] mx-auto">
          {slides[clampedIdx]?.render()}
        </div>
      </main>

      {/* rodapé / controles */}
      <footer className="relative shrink-0 px-8 pb-5 pt-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button onClick={() => { setAuto(false); ant(); }} disabled={clampedIdx === 0} title="Anterior (←)" className="aprez-ctrl w-11 h-11">{Ico.prev}</button>
          <button onClick={() => { setAuto(false); prox(); }} disabled={clampedIdx === total - 1} title="Próximo (→)" className="aprez-ctrl w-11 h-11">{Ico.next}</button>
          <button onClick={() => setAuto((a) => !a)} title="Auto-play (P)" className="aprez-ctrl w-11 h-11" data-on={auto} style={auto ? { background: "var(--aprez-accent)", color: "#fff", borderColor: "var(--aprez-accent)" } : undefined}>
            {auto ? Ico.pause : Ico.play}
          </button>
        </div>

        {/* dots */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {slides.map((s, i) => (
            <button key={s.id} onClick={() => { setAuto(false); irPara(i); }} title={s.id}
              className="h-2 rounded-full transition-all"
              style={{ width: i === clampedIdx ? 26 : 8, background: i === clampedIdx ? "var(--aprez-accent)" : "rgba(255,255,255,0.22)" }} />
          ))}
        </div>

        <div className="text-xs text-slate-500 tabular-nums hidden md:block">
          {new Date().toLocaleDateString("pt-BR")}
        </div>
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

      <div className="mt-10 text-sm text-slate-500 aprez-in-fade" style={{ animationDelay: "0.45s" }}>
        Use <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-xs">←</kbd> <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-xs">→</kbd> para navegar · <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-xs">F</kbd> tela cheia · <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-xs">P</kbd> auto-play
      </div>
    </div>
  );
}

/* ─── Slide: KPIs ─── */
function SlideKPIs({ stats, mesesSel, nomeSup }: { stats: Stats; mesesSel: MesInfo[]; nomeSup: (k: string) => string }) {
  const melhor = stats.melhorMesIdx >= 0 ? mesesSel[stats.melhorMesIdx] : null;
  const lider = stats.chaves.find((k) => k !== SEM);
  const cards = [
    { rotulo: "Total produzido", valor: formatNumero(stats.totalGeral), sub: "peças", destaque: true },
    { rotulo: "Média por mês", valor: formatNumero(stats.mediaMensal), sub: "peças/mês" },
    { rotulo: "Produtos ativos", valor: String(stats.produtos.length), sub: "no período" },
    { rotulo: "Supervisores", valor: String(stats.chaves.filter((k) => k !== SEM).length), sub: "com produção" },
    { rotulo: "Melhor mês", valor: melhor ? capitalizar(nomeMes(melhor.mes)) : "—", sub: melhor ? formatNumero(stats.porMes[stats.melhorMesIdx].total) + " peças" : "" },
    { rotulo: "Concentração 80%", valor: String(stats.paretoCount), sub: `produto${stats.paretoCount !== 1 ? "s" : ""} = 80% do total` },
  ];
  return (
    <div>
      <Kicker>Visão geral</Kicker>
      <Titulo>Indicadores-chave</Titulo>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
        {cards.map((c, i) => (
          <div key={c.rotulo} className="aprez-in rounded-2xl p-6 md:p-7 border"
            style={{
              animationDelay: `${0.1 + i * 0.07}s`,
              background: c.destaque ? "linear-gradient(135deg,#1f59e0,#3377f6)" : "var(--aprez-surface)",
              borderColor: c.destaque ? "transparent" : "var(--aprez-border)",
            }}>
            <div className={`text-xs md:text-sm uppercase tracking-widest mb-3 ${c.destaque ? "text-blue-100" : "text-slate-400"}`}>{c.rotulo}</div>
            <div className="text-4xl md:text-6xl font-black tabular-nums text-white leading-none">{c.valor}</div>
            {c.sub && <div className={`mt-2 text-sm ${c.destaque ? "text-blue-100" : "text-slate-500"}`}>{c.sub}</div>}
          </div>
        ))}
      </div>
      {lider && (
        <div className="mt-6 text-slate-400 text-lg aprez-in-fade" style={{ animationDelay: "0.6s" }}>
          <strong className="text-white">{nomeSup(lider)}</strong> liderou com {formatPercent((stats.totalPorSup.get(lider) ?? 0) / Math.max(stats.totalGeral, 1))} da produção.
        </div>
      )}
    </div>
  );
}

/* ─── Slide: Evolução ─── */
function SlideEvolucao({ stats, anosMultiplos }: { stats: Stats; anosMultiplos: boolean }) {
  const grown = useGrow();
  const vals = stats.porMes.map((p) => p.total);
  const n = vals.length;
  const maxVal = Math.max(...vals, 1);
  const W = 1280, H = 540, PL = 90, PR = 30, PT = 30, PB = 56;
  const cW = W - PL - PR, cH = H - PT - PB;
  const slotW = cW / n, barW = Math.min(slotW * 0.56, 90);
  const cx = (i: number) => PL + i * slotW + slotW / 2;
  const cyTop = (v: number) => PT + cH * (1 - v / maxVal);
  const maxI = vals.indexOf(maxVal);
  const mediaY = cyTop(stats.mediaMensal);

  return (
    <div>
      <Kicker>Linha do tempo</Kicker>
      <Titulo>Evolução da produção</Titulo>
      <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.1s" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
          {[0, 0.25, 0.5, 0.75, 1].map((p) => {
            const y = PT + cH * (1 - p);
            return <g key={p}>
              <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
              <text x={PL - 12} y={y + 5} textAnchor="end" fontSize={15} fill="#64748b" fontFamily="monospace">{fmtK(Math.round(maxVal * p))}</text>
            </g>;
          })}
          {vals.map((v, i) => {
            const bhFull = Math.max(3, (v / maxVal) * cH);
            const bh = grown ? bhFull : 0;
            const bx = cx(i) - barW / 2, by = PT + cH - bh;
            const best = i === maxI;
            return <g key={i}>
              <rect className="aprez-grow" x={bx} y={by} width={barW} height={bh} rx={6} fill={best ? "#fbbf24" : "url(#barGrad)"} />
              <text x={cx(i)} y={by - 12} textAnchor="middle" fontSize={17} fontWeight={700} fill={best ? "#fbbf24" : "#cbd5e1"} opacity={grown ? 1 : 0} style={{ transition: "opacity .6s .5s" }}>{fmtK(v)}</text>
              <text x={cx(i)} y={PT + cH + 28} textAnchor="middle" fontSize={16} fill="#94a3b8" fontWeight={600}>
                {nomeMesAbrev(stats.porMes[i].info.mes)}{anosMultiplos ? `/${String(stats.porMes[i].info.ano).slice(-2)}` : ""}
              </text>
            </g>;
          })}
          <line x1={PL} y1={mediaY} x2={W - PR} y2={mediaY} stroke="#fbbf24" strokeWidth={2} strokeDasharray="7,5" opacity={grown ? 0.8 : 0} style={{ transition: "opacity .6s .7s" }} />
          <defs>
            <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#599cff" /><stop offset="100%" stopColor="#1f59e0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div className="mt-5 flex flex-wrap gap-x-10 gap-y-2 text-base text-slate-300 aprez-in-fade" style={{ animationDelay: "0.5s" }}>
        <span className="flex items-center gap-2"><span className="inline-block w-6 border-t-2 border-dashed border-amber-400" /> Média: <strong className="text-white">{formatNumero(stats.mediaMensal)}</strong>/mês</span>
        {n >= 3 && <span className="flex items-center gap-2">Tendência: <strong className={stats.slope >= 0 ? "text-emerald-400" : "text-rose-400"}>{stats.slope >= 0 ? "crescente" : "decrescente"} ({stats.slope >= 0 ? "+" : ""}{formatNumero(Math.round(stats.slope))}/mês)</strong></span>}
        <span>Variação total: <Delta pct={stats.variacaoPeriodo} /></span>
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

/* ─── Slide: Supervisores ─── */
function SlideSupervisores({ stats, nomeSup, corSup }: { stats: Stats; nomeSup: (k: string) => string; corSup: (k: string) => string }) {
  const grown = useGrow();
  return (
    <div>
      <Kicker>Distribuição</Kicker>
      <Titulo>Produção por supervisor</Titulo>
      <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">
        <div className="aprez-in-scale" style={{ animationDelay: "0.1s" }}>
          <Donut chaves={stats.chaves} totalPorSup={stats.totalPorSup} totalGeral={stats.totalGeral} corSup={corSup} size={280} grown={grown} />
        </div>
        <div className="flex-1 w-full space-y-3">
          {stats.chaves.map((k, i) => {
            const tot = stats.totalPorSup.get(k) ?? 0;
            const pct = stats.totalGeral > 0 ? tot / stats.totalGeral : 0;
            return (
              <div key={k} className="aprez-in" style={{ animationDelay: `${0.15 + i * 0.07}s` }}>
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full" style={{ background: corSup(k) }} />
                    <span className={`font-bold text-lg ${k === SEM ? "text-rose-400" : "text-white"}`}>{nomeSup(k)}</span>
                  </span>
                  <span className="flex items-baseline gap-3">
                    <span className="text-slate-400 text-sm tabular-nums">{formatPercent(pct)}</span>
                    <span className="font-black text-white text-xl tabular-nums">{formatNumero(tot)}</span>
                  </span>
                </div>
                <div className="h-3 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${pct * 100}%` : "0%", background: corSup(k) }} />
                </div>
              </div>
            );
          })}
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

/* ─── Slide: Comparar produtos ─── */
function SlideCmpProduto({ stats, mesesSel, anosMultiplos, sel, setSel }: {
  stats: Stats; mesesSel: MesInfo[]; anosMultiplos: boolean; sel: Set<string>; setSel: (s: Set<string>) => void;
}) {
  const opcoes = stats.produtos.slice(0, 14);
  const labels = mesesSel.map((m) => `${nomeMesAbrev(m.mes)}${anosMultiplos ? "/" + String(m.ano).slice(-2) : ""}`);
  const escolhidos = stats.produtos.filter((p) => sel.has(p.cod));
  const series = escolhidos.map((p, i) => ({ label: p.produto, color: PALETA[i % PALETA.length], valores: p.porMes }));
  const toggle = (cod: string) => {
    const n = new Set(sel);
    if (n.has(cod)) n.delete(cod); else if (n.size < 6) n.add(cod);
    setSel(n);
  };
  return (
    <div>
      <Kicker>Comparativo</Kicker>
      <Titulo>Produto vs produto</Titulo>
      <div className="flex flex-wrap gap-2 mb-5">
        {opcoes.map((p) => {
          const on = sel.has(p.cod);
          const cor = on ? PALETA[escolhidos.findIndex((e) => e.cod === p.cod) % PALETA.length] : undefined;
          return <button key={p.cod} className="aprez-chip" data-on={on} onClick={() => toggle(p.cod)}
            style={on ? { background: cor, borderColor: cor, color: "#06121f" } : undefined}>{p.produto}</button>;
        })}
      </div>
      {mesesSel.length < 2 ? (
        <div className="text-slate-400 text-lg">Selecione um escopo com 2+ meses na capa para ver a evolução comparada.</div>
      ) : escolhidos.length === 0 ? (
        <div className="text-slate-400 text-lg">Escolha ao menos um produto acima.</div>
      ) : (
        <>
          <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)" }}>
            <MultiLinha key={escolhidos.map((e) => e.cod).join()} series={series} labels={labels} />
          </div>
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
            {escolhidos.map((p, i) => (
              <span key={p.cod} className="flex items-center gap-2.5 text-base">
                <span className="w-4 h-4 rounded" style={{ background: PALETA[i % PALETA.length] }} />
                <span className="text-white font-semibold">{p.produto}</span>
                <span className="text-slate-400 tabular-nums">{formatNumero(p.total)} total</span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ─── Slide: Comparar supervisores ─── */
function SlideCmpSupervisor({ stats, mesesSel, anosMultiplos, sel, setSel, nomeSup, corSup }: {
  stats: Stats; mesesSel: MesInfo[]; anosMultiplos: boolean; sel: Set<string>; setSel: (s: Set<string>) => void;
  nomeSup: (k: string) => string; corSup: (k: string) => string;
}) {
  const opcoes = stats.chaves.filter((k) => k !== SEM);
  const labels = mesesSel.map((m) => `${nomeMesAbrev(m.mes)}${anosMultiplos ? "/" + String(m.ano).slice(-2) : ""}`);
  const escolhidos = opcoes.filter((k) => sel.has(k));
  const series = escolhidos.map((k) => ({ label: nomeSup(k), color: corSup(k), valores: stats.porMes.map((pm) => pm.porSup.get(k) ?? 0) }));
  const toggle = (k: string) => { const n = new Set(sel); if (n.has(k)) n.delete(k); else n.add(k); setSel(n); };
  return (
    <div>
      <Kicker>Comparativo</Kicker>
      <Titulo>Supervisor vs supervisor</Titulo>
      <div className="flex flex-wrap gap-2 mb-5">
        {opcoes.map((k) => (
          <button key={k} className="aprez-chip" data-on={sel.has(k)} onClick={() => toggle(k)}
            style={sel.has(k) ? { background: corSup(k), borderColor: corSup(k), color: "#06121f" } : undefined}>{nomeSup(k)}</button>
        ))}
      </div>
      {mesesSel.length < 2 ? (
        <div className="text-slate-400 text-lg">Selecione um escopo com 2+ meses na capa para ver a evolução comparada.</div>
      ) : escolhidos.length === 0 ? (
        <div className="text-slate-400 text-lg">Escolha ao menos um supervisor acima.</div>
      ) : (
        <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)" }}>
          <MultiLinha key={escolhidos.join()} series={series} labels={labels} />
        </div>
      )}
    </div>
  );
}

/* ─── Slide: Comparar períodos (mês A vs mês B) ─── */
function SlideCmpPeriodo({ meses, mapa, a, b, setA, setB, nomeSup, corSup }: {
  meses: MesInfo[]; mapa: Record<string, string>; a: string; b: string;
  setA: (c: string) => void; setB: (c: string) => void; nomeSup: (k: string) => string; corSup: (k: string) => string;
}) {
  const grown = useGrow();
  const miA = meses.find((m) => m.comp === a);
  const miB = meses.find((m) => m.comp === b);
  const stA = useMemo(() => miA ? computeStats([miA], mapa) : null, [miA, mapa]);
  const stB = useMemo(() => miB ? computeStats([miB], mapa) : null, [miB, mapa]);

  const rotulo = (mi?: MesInfo) => mi ? `${capitalizar(nomeMes(mi.mes))}/${String(mi.ano).slice(-2)}` : "—";
  const delta = stA && stB && stA.totalGeral > 0 ? (stB.totalGeral - stA.totalGeral) / stA.totalGeral : 0;

  // supervisores presentes em qualquer um dos dois
  const sups = useMemo(() => {
    const set = new Set<string>();
    [stA, stB].forEach((s) => s?.chaves.forEach((k) => set.add(k)));
    return Array.from(set).sort((x, y) => (stB?.totalPorSup.get(y) ?? 0) - (stB?.totalPorSup.get(x) ?? 0));
  }, [stA, stB]);
  const maxSup = Math.max(1, ...sups.map((k) => Math.max(stA?.totalPorSup.get(k) ?? 0, stB?.totalPorSup.get(k) ?? 0)));

  // maiores variações de produto
  const movers = useMemo(() => {
    if (!stA || !stB) return [] as { produto: string; va: number; vb: number; d: number }[];
    const mapaA = new Map(stA.produtos.map((p) => [p.cod, p]));
    const mapaB = new Map(stB.produtos.map((p) => [p.cod, p]));
    const cods = new Set([...mapaA.keys(), ...mapaB.keys()]);
    const arr = Array.from(cods).map((cod) => {
      const va = mapaA.get(cod)?.total ?? 0, vb = mapaB.get(cod)?.total ?? 0;
      return { produto: (mapaB.get(cod) ?? mapaA.get(cod))!.produto, va, vb, d: vb - va };
    });
    return arr.sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 5);
  }, [stA, stB]);

  const Sel = ({ valor, set, cor }: { valor: string; set: (c: string) => void; cor: string }) => (
    <select value={valor} onChange={(e) => set(e.target.value)}
      className="bg-transparent border rounded-lg px-3 py-1.5 text-lg font-bold outline-none cursor-pointer"
      style={{ borderColor: cor, color: "#fff" }}>
      {meses.map((m) => <option key={m.comp} value={m.comp} style={{ background: "#0f1629", color: "#fff" }}>{capitalizar(nomeMes(m.mes))} / {m.ano}</option>)}
    </select>
  );

  return (
    <div>
      <Kicker>Comparativo</Kicker>
      <Titulo>Período vs período</Titulo>

      {/* cabeçalho com os dois totais */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-6 md:gap-8 mb-8">
        <div className="rounded-2xl border p-6 aprez-in" style={{ background: "var(--aprez-surface)", borderColor: "#599cff55" }}>
          <div className="flex items-center justify-between mb-2"><span className="text-xs uppercase tracking-widest text-slate-400">Período A</span><Sel valor={a} set={setA} cor="#599cff" /></div>
          <div className="text-5xl md:text-6xl font-black text-white tabular-nums">{stA ? formatNumero(stA.totalGeral) : "—"}</div>
          <div className="text-slate-500 text-sm mt-1">peças</div>
        </div>
        <div className="text-center aprez-in-scale" style={{ animationDelay: "0.15s" }}>
          <div className="text-xs uppercase tracking-widest text-slate-400 mb-1">Variação</div>
          <div className="text-4xl md:text-5xl"><Delta pct={delta} /></div>
          <div className="text-slate-500 text-sm mt-1 tabular-nums">{stA && stB ? `${stB.totalGeral - stA.totalGeral >= 0 ? "+" : ""}${formatNumero(stB.totalGeral - stA.totalGeral)} peças` : ""}</div>
        </div>
        <div className="rounded-2xl border p-6 aprez-in" style={{ background: "var(--aprez-surface)", borderColor: "#34d39955", animationDelay: "0.1s" }}>
          <div className="flex items-center justify-between mb-2"><span className="text-xs uppercase tracking-widest text-slate-400">Período B</span><Sel valor={b} set={setB} cor="#34d399" /></div>
          <div className="text-5xl md:text-6xl font-black text-white tabular-nums">{stB ? formatNumero(stB.totalGeral) : "—"}</div>
          <div className="text-slate-500 text-sm mt-1">peças</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* por supervisor */}
        <div className="aprez-in" style={{ animationDelay: "0.2s" }}>
          <div className="text-sm uppercase tracking-widest text-slate-400 mb-3">Por supervisor</div>
          <div className="space-y-3">
            {sups.map((k) => {
              const va = stA?.totalPorSup.get(k) ?? 0, vb = stB?.totalPorSup.get(k) ?? 0;
              return (
                <div key={k}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className={`font-semibold ${k === SEM ? "text-rose-400" : "text-white"}`}>{nomeSup(k)}</span>
                    <span className="tabular-nums text-slate-400">{formatNumero(va)} → <strong className="text-white">{formatNumero(vb)}</strong> {va > 0 && <Delta pct={(vb - va) / va} className="ml-1 text-xs" />}</span>
                  </div>
                  <div className="flex gap-1 items-center h-5">
                    <div className="h-2 rounded-full overflow-hidden flex-1 flex justify-end" style={{ background: "rgba(255,255,255,0.05)" }}>
                      <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(va / maxSup) * 100}%` : "0%", background: corSup(k), opacity: 0.45 }} />
                    </div>
                    <div className="h-2 rounded-full overflow-hidden flex-1" style={{ background: "rgba(255,255,255,0.05)" }}>
                      <div className="aprez-grow h-full rounded-full" style={{ width: grown ? `${(vb / maxSup) * 100}%` : "0%", background: corSup(k) }} />
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="text-xs text-slate-500 pt-1">Esquerda = {rotulo(miA)} (claro) · Direita = {rotulo(miB)} (cheio)</div>
          </div>
        </div>

        {/* maiores variações */}
        <div className="aprez-in" style={{ animationDelay: "0.3s" }}>
          <div className="text-sm uppercase tracking-widest text-slate-400 mb-3">Maiores variações de produto</div>
          <div className="space-y-2.5">
            {movers.map((m) => (
              <div key={m.produto} className="flex items-center justify-between rounded-xl border px-4 py-3" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)" }}>
                <span className="font-semibold text-white truncate mr-3">{m.produto}</span>
                <span className="shrink-0 flex items-center gap-3 tabular-nums">
                  <span className="text-slate-500 text-sm">{formatNumero(m.va)} → {formatNumero(m.vb)}</span>
                  <span className={`font-black ${m.d >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{m.d >= 0 ? "+" : ""}{formatNumero(m.d)}</span>
                </span>
              </div>
            ))}
            {movers.length === 0 && <div className="text-slate-500">Sem dados suficientes.</div>}
          </div>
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
