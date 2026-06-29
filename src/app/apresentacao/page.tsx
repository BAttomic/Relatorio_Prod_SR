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
const PALETA = ["#599cff", "#34d399", "#fbbf24", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#4ade80", "#e879f9", "#38bdf8"];

type Unidade = "mes" | "semestre" | "ano";
interface Periodo { key: string; label: string; curto: string; meses: MesInfo[]; }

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
  const [produtosCmp, setProdutosCmp] = useState<Set<string>>(new Set());
  const [supsCmp, setSupsCmp] = useState<Set<string>>(new Set());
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
    if (mesesSel.length >= 2) arr.push({ id: "evolucao", render: () => <SlideEvolucao stats={stats} anosMultiplos={anosMultiplos} corSup={corSup} nomeSup={nomeSup} /> });
    if (stats.produtos.length > 0) arr.push({ id: "ranking", render: () => <SlideRanking stats={stats} nomeSup={nomeSup} corSup={corSup} /> });
    if (stats.chaves.length > 0) arr.push({ id: "supervisores", render: () => <SlideSupervisores stats={stats} nomeSup={nomeSup} corSup={corSup} /> });
    if (mesesDisponiveis.length >= 2) arr.push({ id: "cmp-periodo", render: () => <SlideCmpPeriodo meses={mesesDisponiveis} mapa={mapa} supervisores={supervisores} unidade={cmpUnidade} setUnidade={setCmpUnidade} sup={cmpSup} setSup={setCmpSup} a={cmpA} b={cmpB} setA={setCmpA} setB={setCmpB} nomeSup={nomeSup} corSup={corSup} /> });
    if (stats.produtos.length >= 2) arr.push({ id: "cmp-produto", render: () => <SlideCmpProduto stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} sel={produtosCmp} setSel={setProdutosCmp} /> });
    if (stats.chaves.filter((k) => k !== SEM).length >= 2) arr.push({ id: "cmp-sup", render: () => <SlideCmpSupervisor stats={stats} mesesSel={mesesSel} anosMultiplos={anosMultiplos} sel={supsCmp} setSel={setSupsCmp} nomeSup={nomeSup} corSup={corSup} /> });
    arr.push({ id: "fim", render: () => <SlideFim stats={stats} mesesSel={mesesSel} /> });
    return arr;
  }, [stats, mesesSel, mesesDisponiveis, escopo, anosMultiplos, nomeSup, corSup, mapa, supervisores, cmpUnidade, cmpSup, cmpA, cmpB, produtosCmp, supsCmp]);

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

/* ─── Slide: Evolução (empilhada por supervisor) ─── */
function SlideEvolucao({ stats, anosMultiplos, corSup, nomeSup }: {
  stats: Stats; anosMultiplos: boolean; corSup: (k: string) => string; nomeSup: (k: string) => string;
}) {
  const grown = useGrow();
  const n = stats.porMes.length;
  const rotulos = stats.porMes.map((pm) => `${nomeMesAbrev(pm.info.mes)}${anosMultiplos ? "/" + String(pm.info.ano).slice(-2) : ""}`);
  const segmentos = stats.chaves.map((k) => ({ key: k, color: corSup(k), valores: stats.porMes.map((pm) => pm.porSup.get(k) ?? 0) }));
  const max = Math.max(1, ...stats.porMes.map((pm) => pm.total));

  return (
    <div>
      <Kicker>Linha do tempo</Kicker>
      <Titulo>Evolução da produção</Titulo>
      <p className="text-slate-400 -mt-4 mb-4 text-sm">Cada barra é o total do mês, empilhado pela contribuição de cada supervisor.</p>
      <div className="rounded-2xl border p-4 md:p-6 aprez-in-scale" style={{ background: "var(--aprez-surface)", borderColor: "var(--aprez-border)", animationDelay: "0.1s" }}>
        <BarrasEmpilhadas rotulos={rotulos} segmentos={segmentos} max={max} grown={grown} height={420} large media={stats.mediaMensal} />
      </div>
      <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 aprez-in-fade" style={{ animationDelay: "0.5s" }}>
        <LegendaSup chaves={stats.chaves} nomeSup={nomeSup} corSup={corSup} totalPorSup={stats.totalPorSup} />
        <div className="flex flex-wrap gap-x-8 gap-y-1 text-base text-slate-300 shrink-0">
          <span className="flex items-center gap-2"><span className="inline-block w-6 border-t-2 border-dashed border-amber-400" /> Média: <strong className="text-white">{formatNumero(stats.mediaMensal)}</strong>/mês</span>
          {n >= 3 && <span>Tendência: <strong className={stats.slope >= 0 ? "text-emerald-400" : "text-rose-400"}>{stats.slope >= 0 ? "↗ crescente" : "↘ decrescente"}</strong></span>}
          <span>Variação: <Delta pct={stats.variacaoPeriodo} /></span>
        </div>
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

  const Painel = ({ titulo, cor, lado, rotulos, seg, total }: {
    titulo: string; cor: string; lado: "A" | "B"; rotulos: string[]; seg: { key: string; color: string; valores: number[] }[]; total: number;
  }) => (
    <div className="rounded-2xl border p-5 md:p-6 aprez-in" style={{ background: "var(--aprez-surface)", borderColor: cor + "55" }}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-xs uppercase tracking-widest text-slate-400">{titulo}</span>
        <select value={lado === "A" ? a : b} onChange={(e) => (lado === "A" ? setA : setB)(e.target.value)}
          className="bg-transparent border rounded-lg px-3 py-1.5 text-base font-bold outline-none cursor-pointer max-w-[14rem]"
          style={{ borderColor: cor, color: "#fff" }}>
          {periodos.map((p) => <option key={p.key} value={p.key} style={{ background: "#0f1629", color: "#fff" }}>{p.label}</option>)}
        </select>
      </div>
      <div className="flex items-end gap-2 mb-1">
        <span className="text-4xl md:text-5xl font-black text-white tabular-nums leading-none">{formatNumero(total)}</span>
        <span className="text-slate-500 text-sm mb-1">peças no período</span>
      </div>
      {rotulos.length > 0
        ? <BarrasEmpilhadas rotulos={rotulos} segmentos={seg} max={maxBar} grown={grown} height={220} />
        : <div className="text-slate-500 text-sm py-8 text-center">Sem dados neste período para o supervisor escolhido.</div>}
    </div>
  );

  return (
    <div>
      <Kicker>Comparativo</Kicker>
      <Titulo>Período vs período</Titulo>

      {/* controles: granularidade + supervisor */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: "var(--aprez-border)" }}>
          {([["mes", "Mês"], ["semestre", "Semestre"], ["ano", "Ano"]] as [Unidade, string][]).map(([u, lbl]) => (
            <button key={u} onClick={() => setUnidade(u)}
              className="px-4 py-2 text-sm font-semibold transition-colors"
              style={unidade === u ? { background: "var(--aprez-accent)", color: "#fff" } : { color: "#94a3b8" }}>{lbl}</button>
          ))}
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
        <span className="text-xs text-slate-500">Valores mensais agrupados · total do período · {supLabel}</span>
      </div>

      {/* painéis A / Δ / B */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-stretch gap-5 md:gap-6">
        <Painel titulo="Período A" cor="#599cff" lado="A" rotulos={rotA} seg={segA} total={totalA} />
        <div className="flex md:flex-col items-center justify-center gap-2 aprez-in-scale" style={{ animationDelay: "0.15s" }}>
          <div className="text-xs uppercase tracking-widest text-slate-400">Variação</div>
          <div className="text-4xl md:text-5xl"><Delta pct={delta} /></div>
          <div className="text-slate-500 text-sm tabular-nums">{totalB - totalA >= 0 ? "+" : ""}{formatNumero(totalB - totalA)}</div>
        </div>
        <Painel titulo="Período B" cor="#34d399" lado="B" rotulos={rotB} seg={segB} total={totalB} />
      </div>

      {/* legenda de supervisores (só quando empilhado por todos) */}
      {sup === "todos" && chavesGlobais.length > 0 && (
        <div className="mt-5 aprez-in-fade" style={{ animationDelay: "0.4s" }}>
          <LegendaSup chaves={chavesGlobais} nomeSup={nomeSup} corSup={corSup} />
        </div>
      )}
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
