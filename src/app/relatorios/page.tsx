"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { EmptyState } from "@/components/ui";
import { formatNumero, formatPercent } from "@/lib/format";
import { nomeMes, nomeMesAbrev, competenciaPorExtenso } from "@/lib/competencia";
import type { RelatorioImportado } from "@/lib/types";

const SEM = "__sem__";
type Aba = "geral" | "supervisores" | "produtos" | "meses";

interface MesInfo {
  comp: string;
  mes: number;
  ano: number;
  rel: RelatorioImportado;
}
interface LinhaProduto {
  cod: string;
  produto: string;
  supKey: string;
  porMes: number[];
  total: number;
}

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

export default function RelatoriosPage() {
  const { relatorios, supervisores, mapa, carregado } = useStore();

  const mesesDisponiveis = useMemo<MesInfo[]>(() => {
    const arr: MesInfo[] = [];
    for (const rel of relatorios) {
      const m = rel.periodoDe.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!m) continue;
      arr.push({
        comp: compDe(parseInt(m[2], 10), parseInt(m[3], 10)),
        mes: parseInt(m[2], 10),
        ano: parseInt(m[3], 10),
        rel,
      });
    }
    arr.sort((a, b) => a.ano - b.ano || a.mes - b.mes);
    return arr;
  }, [relatorios]);

  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [aba, setAba] = useState<Aba>("geral");
  const [buscaProd, setBuscaProd] = useState("");
  const inicializado = useRef(false);

  useEffect(() => {
    if (!inicializado.current && mesesDisponiveis.length > 0) {
      setSelecionados(new Set(mesesDisponiveis.map((m) => m.comp)));
      inicializado.current = true;
    }
  }, [mesesDisponiveis]);

  const anosPresentes = useMemo(
    () => Array.from(new Set(mesesDisponiveis.map((m) => m.ano))).sort(),
    [mesesDisponiveis]
  );

  function toggleMes(comp: string) {
    setSelecionados((prev) => {
      const n = new Set(prev);
      if (n.has(comp)) n.delete(comp);
      else n.add(comp);
      return n;
    });
  }
  function selecionarUltimos(n: number) {
    setSelecionados(new Set(mesesDisponiveis.slice(-n).map((m) => m.comp)));
  }
  function selecionarAno() {
    const ano = anosPresentes[anosPresentes.length - 1];
    setSelecionados(
      new Set(mesesDisponiveis.filter((m) => m.ano === ano).map((m) => m.comp))
    );
  }

  const mesesSel = useMemo(
    () => mesesDisponiveis.filter((m) => selecionados.has(m.comp)),
    [mesesDisponiveis, selecionados]
  );

  const calc = useMemo(() => {
    const porMes = mesesSel.map((mi) => ({
      info: mi,
      porSup: porSupDoRel(mi.rel, mapa),
      total: mi.rel.itens.reduce((s, i) => s + i.producao, 0),
    }));

    const totalPorSup = new Map<string, number>();
    for (const pm of porMes)
      for (const [k, v] of pm.porSup)
        totalPorSup.set(k, (totalPorSup.get(k) ?? 0) + v);
    const totalGeral = Array.from(totalPorSup.values()).reduce((s, v) => s + v, 0);

    const chaves = Array.from(totalPorSup.keys()).filter(
      (k) => (totalPorSup.get(k) ?? 0) > 0
    );
    chaves.sort((a, b) => {
      if (a === SEM) return 1;
      if (b === SEM) return -1;
      return (totalPorSup.get(b) ?? 0) - (totalPorSup.get(a) ?? 0);
    });

    // Matriz produto × mês.
    const prodMap = new Map<string, LinhaProduto>();
    mesesSel.forEach((mi, idx) => {
      for (const it of mi.rel.itens) {
        let e = prodMap.get(it.cod);
        if (!e) {
          e = {
            cod: it.cod,
            produto: it.produto,
            supKey: mapa[it.cod] ?? SEM,
            porMes: Array(mesesSel.length).fill(0),
            total: 0,
          };
          prodMap.set(it.cod, e);
        }
        e.produto = it.produto;
        e.supKey = mapa[it.cod] ?? SEM;
        e.porMes[idx] += it.producao;
        e.total += it.producao;
      }
    });
    const produtos = Array.from(prodMap.values()).sort(
      (a, b) => b.total - a.total
    );

    const topProdutos = produtos.slice(0, 10);
    const totaisMes = porMes.map((pm) => pm.total);
    const melhorMesIdx =
      totaisMes.length > 0 ? totaisMes.indexOf(Math.max(...totaisMes)) : -1;

    return {
      porMes,
      totalPorSup,
      totalGeral,
      chaves,
      produtos,
      topProdutos,
      melhorMesIdx,
    };
  }, [mesesSel, mapa]);

  const nomeSup = (k: string) =>
    k === SEM ? "Sem supervisor" : supervisores.find((s) => s.id === k)?.nome ?? "—";
  const corSup = (k: string) =>
    k === SEM ? "#ef4444" : supervisores.find((s) => s.id === k)?.cor ?? "#94a3b8";

  function exportarCSV() {
    const cab = [
      "Codigo",
      "Produto",
      "Supervisor",
      ...mesesSel.map((m) => `${nomeMesAbrev(m.mes)}/${m.ano}`),
      "Total",
    ];
    const linhas = [cab];
    for (const p of calc.produtos) {
      linhas.push([
        p.cod,
        p.produto,
        nomeSup(p.supKey),
        ...p.porMes.map((v) => String(v)),
        String(p.total),
      ]);
    }
    const csv = linhas
      .map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "relatorio_producao.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (carregado && mesesDisponiveis.length === 0) {
    return (
      <div>
        <h1 className="text-3xl font-bold text-slate-800 mb-4">Relatórios</h1>
        <EmptyState
          icone="📊"
          titulo="Nenhum dado para analisar"
          descricao="Coloque ao menos um PDF de produção na pasta de relatórios."
          acao={
            <Link href="/arquivos" className="btn-primary">
              📁 Ver arquivos
            </Link>
          }
        />
      </div>
    );
  }

  const periodoTexto = (() => {
    if (mesesSel.length === 0) return "Nenhum mês selecionado";
    const a = mesesSel[0];
    const b = mesesSel[mesesSel.length - 1];
    const cap = (m: number) =>
      nomeMes(m).charAt(0).toUpperCase() + nomeMes(m).slice(1);
    if (mesesSel.length === 1) return competenciaPorExtenso(a.mes, a.ano);
    if (a.ano === b.ano) return `${cap(a.mes)} a ${cap(b.mes)} de ${a.ano}`;
    return `${competenciaPorExtenso(a.mes, a.ano)} a ${competenciaPorExtenso(
      b.mes,
      b.ano
    )}`;
  })();

  const algumNaoConferido = mesesSel.some((m) => !m.rel.conferido);
  const mediaMensal =
    mesesSel.length > 0 ? Math.round(calc.totalGeral / mesesSel.length) : 0;
  const mostrarMeses = mesesSel.length > 1;

  const ABAS: { id: Aba; label: string }[] = [
    { id: "geral", label: "Visão geral" },
    { id: "supervisores", label: "Supervisores" },
    { id: "produtos", label: "Produtos" },
    { id: "meses", label: "Mês a mês" },
  ];

  return (
    <div>
      {/* ===== CONTROLES (não imprime) ===== */}
      <div className="no-print">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Relatórios</h1>
            <p className="text-base text-slate-500 mt-1">
              Escolha os meses, veja as análises e exporte em PDF.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-ghost" onClick={exportarCSV}>
              ⬇️ CSV
            </button>
            <button
              className="btn-primary"
              onClick={() => window.print()}
              disabled={mesesSel.length === 0}
            >
              🖨️ Exportar PDF (A4)
            </button>
          </div>
        </div>

        {/* Seletor de meses */}
        <div className="card p-4 mb-4">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="font-semibold text-slate-700 text-lg">
              Meses incluídos na conta
            </h2>
            <div className="flex flex-wrap gap-2">
              <BotaoAtalho onClick={() => selecionarUltimos(3)}>
                Trimestre
              </BotaoAtalho>
              <BotaoAtalho onClick={() => selecionarUltimos(6)}>
                Semestre
              </BotaoAtalho>
              <BotaoAtalho onClick={selecionarAno}>Ano</BotaoAtalho>
              <BotaoAtalho
                onClick={() =>
                  setSelecionados(new Set(mesesDisponiveis.map((m) => m.comp)))
                }
              >
                Tudo
              </BotaoAtalho>
              <BotaoAtalho onClick={() => setSelecionados(new Set())}>
                Limpar
              </BotaoAtalho>
            </div>
          </div>
          {anosPresentes.map((ano) => (
            <div key={ano} className="mb-2 last:mb-0">
              <div className="text-sm font-medium text-slate-400 mb-1">{ano}</div>
              <div className="grid grid-cols-6 md:grid-cols-12 gap-1.5">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((mes) => {
                  const comp = compDe(mes, ano);
                  const temDado = mesesDisponiveis.some((m) => m.comp === comp);
                  const sel = selecionados.has(comp);
                  return (
                    <button
                      key={comp}
                      disabled={!temDado}
                      onClick={() => toggleMes(comp)}
                      className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                        !temDado
                          ? "bg-slate-50 text-slate-300 cursor-not-allowed"
                          : sel
                          ? "bg-brand-600 text-white"
                          : "bg-white border border-slate-300 text-slate-600 hover:border-brand-400"
                      }`}
                      title={temDado ? `${nomeMes(mes)} de ${ano}` : "Sem dados"}
                    >
                      {nomeMesAbrev(mes)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="text-sm text-slate-400 mt-2">
            {mesesSel.length} mês(es) selecionado(s).
          </div>
        </div>

        {algumNaoConferido && (
          <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 mb-4 text-base text-amber-800">
            ⚠️ Atenção: um ou mais meses tiveram problema na leitura. Confira em{" "}
            <Link href="/arquivos" className="underline font-medium">
              Arquivos
            </Link>
            .
          </div>
        )}

        {/* Abas */}
        <div className="flex flex-wrap gap-2 mb-4">
          {ABAS.map((t) => (
            <button
              key={t.id}
              onClick={() => setAba(t.id)}
              className={`rounded-lg px-4 py-2 text-base font-medium transition-colors ${
                aba === t.id
                  ? "bg-brand-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ===== RELATÓRIO (imprime a aba ativa) ===== */}
      {mesesSel.length === 0 ? (
        <div className="card p-10 text-center text-slate-400 no-print">
          Selecione ao menos um mês para gerar o relatório.
        </div>
      ) : (
        <div className="print-folha bg-white rounded-xl border border-slate-200 p-6 md:p-8">
          {/* Cabeçalho */}
          <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4 mb-6 print-avoid">
            <div>
              <div className="text-2xl font-bold text-slate-900">
                Relatório de Produção
              </div>
              <div className="text-slate-600 mt-1">{periodoTexto}</div>
              <div className="text-sm text-slate-500 mt-0.5">
                {ABAS.find((a) => a.id === aba)?.label}
              </div>
            </div>
            <div className="text-right text-sm text-slate-500">
              <div>Emitido em</div>
              <div className="font-medium text-slate-700">
                {new Date().toLocaleDateString("pt-BR")}
              </div>
            </div>
          </div>

          {aba === "geral" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-7 print-avoid">
                <Resumo rotulo="Total produzido" valor={formatNumero(calc.totalGeral)} />
                <Resumo rotulo="Média por mês" valor={formatNumero(mediaMensal)} />
                <Resumo rotulo="Meses" valor={String(mesesSel.length)} />
                <Resumo rotulo="Produtos" valor={String(calc.produtos.length)} />
              </div>

              <Secao titulo="Produção por supervisor">
                <TabelaSupervisor
                  chaves={calc.chaves}
                  totalPorSup={calc.totalPorSup}
                  totalGeral={calc.totalGeral}
                  nomeSup={nomeSup}
                  corSup={corSup}
                />
              </Secao>

              {mostrarMeses && (
                <Secao titulo="Evolução da produção">
                  <TabelaEvolucao porMes={calc.porMes} anosMultiplos={anosPresentes.length > 1} />
                </Secao>
              )}

              <Secao titulo="Produtos que mais produziram">
                <TabelaTopProdutos
                  itens={calc.topProdutos}
                  nomeSup={nomeSup}
                />
              </Secao>
            </>
          )}

          {aba === "supervisores" && (
            <>
              <Secao titulo="Produção por supervisor">
                <TabelaSupervisor
                  chaves={calc.chaves}
                  totalPorSup={calc.totalPorSup}
                  totalGeral={calc.totalGeral}
                  nomeSup={nomeSup}
                  corSup={corSup}
                />
              </Secao>

              {mostrarMeses && (
                <Secao titulo="Supervisor por mês (produção e variação)">
                  <p className="text-sm text-slate-500 -mt-1 mb-2">
                    Cada mês lado a lado e a variação do último mês em relação ao
                    anterior.
                  </p>
                  <MatrizMeses
                    linhasChave={calc.chaves}
                    rotulo={(k) => nomeSup(k)}
                    cor={(k) => corSup(k)}
                    destaqueVermelho={(k) => k === SEM}
                    valor={(k, idx) => calc.porMes[idx].porSup.get(k) ?? 0}
                    totalLinha={(k) => calc.totalPorSup.get(k) ?? 0}
                    mesesSel={mesesSel}
                    porMesTotal={calc.porMes.map((p) => p.total)}
                    totalGeral={calc.totalGeral}
                    anosMultiplos={anosPresentes.length > 1}
                    mostrarVariacao
                  />
                </Secao>
              )}

              {mostrarMeses && (
                <Secao titulo="Evolução de cada supervisor">
                  <EvolucaoSupervisores
                    chaves={calc.chaves}
                    porMes={calc.porMes}
                    nomeSup={nomeSup}
                    corSup={corSup}
                  />
                </Secao>
              )}
            </>
          )}

          {aba === "produtos" && (
            <>
              <div className="no-print mb-3">
                <input
                  className="input md:max-w-sm"
                  placeholder="🔍 Filtrar produto por nome ou código…"
                  value={buscaProd}
                  onChange={(e) => setBuscaProd(e.target.value)}
                />
              </div>
              <Secao titulo={mostrarMeses ? "Produto por mês" : "Produção por produto"}>
                <TabelaProdutos
                  produtos={calc.produtos}
                  busca={buscaProd}
                  mesesSel={mesesSel}
                  mostrarMeses={mostrarMeses}
                  nomeSup={nomeSup}
                  corSup={corSup}
                  anosMultiplos={anosPresentes.length > 1}
                />
              </Secao>

              {mostrarMeses && (
                <Secao titulo="Maiores variações (último mês vs anterior)">
                  <Variacoes produtos={calc.produtos} nomeSup={nomeSup} />
                </Secao>
              )}
            </>
          )}

          {aba === "meses" && (
            <Secao titulo="Resumo de cada mês">
              <ResumoMeses
                porMes={calc.porMes}
                nomeSup={nomeSup}
                anosMultiplos={anosPresentes.length > 1}
              />
            </Secao>
          )}

          <div className="text-center text-xs text-slate-400 mt-8 pt-4 border-t border-slate-200">
            Ferramentas São Romão · Relatório de Produção · {periodoTexto}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================ Sub-componentes ============================ */

function BotaoAtalho({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg px-3 py-1.5 text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
    >
      {children}
    </button>
  );
}

function Resumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 print-avoid">
      <div className="text-sm uppercase tracking-wide text-slate-400">
        {rotulo}
      </div>
      <div className="text-3xl font-bold text-slate-900 mt-1">{valor}</div>
    </div>
  );
}

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-7 print-avoid">
      <h3 className="font-bold text-slate-800 mb-2 text-xl">{titulo}</h3>
      {children}
    </div>
  );
}

function Variacao({ atual, anterior }: { atual: number; anterior: number | null }) {
  if (anterior === null) return <span className="text-slate-400">—</span>;
  if (anterior === 0)
    return <span className="text-slate-500">{atual > 0 ? "novo" : "—"}</span>;
  const pct = (atual - anterior) / anterior;
  const pos = pct >= 0;
  return (
    <span
      className={`font-medium tabular-nums ${
        pos ? "text-green-600" : "text-red-600"
      }`}
    >
      {pos ? "▲" : "▼"} {formatPercent(Math.abs(pct))}
    </span>
  );
}

function TabelaSupervisor({
  chaves,
  totalPorSup,
  totalGeral,
  nomeSup,
  corSup,
}: {
  chaves: string[];
  totalPorSup: Map<string, number>;
  totalGeral: number;
  nomeSup: (k: string) => string;
  corSup: (k: string) => string;
}) {
  return (
    <table className="w-full text-base">
      <thead>
        <tr className="text-left text-slate-500 border-b border-slate-200">
          <th className="py-2">Supervisor</th>
          <th className="py-2 text-right w-32">Total</th>
          <th className="py-2 text-right w-28">Participação</th>
          <th className="py-2 w-48"></th>
        </tr>
      </thead>
      <tbody>
        {chaves.map((k) => {
          const total = totalPorSup.get(k) ?? 0;
          const pct = totalGeral > 0 ? total / totalGeral : 0;
          return (
            <tr key={k} className="border-b border-slate-100">
              <td className="py-2">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: corSup(k) }}
                  />
                  <span className={k === SEM ? "text-red-600 font-medium" : ""}>
                    {nomeSup(k)}
                  </span>
                </span>
              </td>
              <td className="py-2 text-right tabular-nums font-semibold">
                {formatNumero(total)}
              </td>
              <td className="py-2 text-right tabular-nums text-slate-600">
                {formatPercent(pct)}
              </td>
              <td className="py-2">
                <div className="h-3 rounded bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded"
                    style={{ width: `${pct * 100}%`, backgroundColor: corSup(k) }}
                  />
                </div>
              </td>
            </tr>
          );
        })}
        <tr className="font-bold text-slate-900">
          <td className="py-2">TOTAL</td>
          <td className="py-2 text-right tabular-nums">
            {formatNumero(totalGeral)}
          </td>
          <td className="py-2 text-right">100%</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  );
}

function TabelaEvolucao({
  porMes,
  anosMultiplos,
}: {
  porMes: { info: MesInfo; total: number }[];
  anosMultiplos: boolean;
}) {
  const maxTotal = Math.max(...porMes.map((x) => x.total), 1);
  return (
    <table className="w-full text-base">
      <thead>
        <tr className="text-left text-slate-500 border-b border-slate-200">
          <th className="py-2">Mês</th>
          <th className="py-2 text-right w-32">Produção</th>
          <th className="py-2 text-right w-36">Variação</th>
          <th className="py-2 w-48"></th>
        </tr>
      </thead>
      <tbody>
        {porMes.map((pm, i) => {
          const ant = i > 0 ? porMes[i - 1].total : null;
          return (
            <tr key={pm.info.comp} className="border-b border-slate-100">
              <td className="py-2">
                {nomeMes(pm.info.mes).replace(/^./, (c) => c.toUpperCase())}
                {anosMultiplos ? ` / ${pm.info.ano}` : ""}
              </td>
              <td className="py-2 text-right tabular-nums font-semibold">
                {formatNumero(pm.total)}
              </td>
              <td className="py-2 text-right">
                <Variacao atual={pm.total} anterior={ant} />
              </td>
              <td className="py-2">
                <div className="h-3 rounded bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded bg-brand-500"
                    style={{ width: `${(pm.total / maxTotal) * 100}%` }}
                  />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TabelaTopProdutos({
  itens,
  nomeSup,
}: {
  itens: LinhaProduto[];
  nomeSup: (k: string) => string;
}) {
  return (
    <table className="w-full text-base">
      <thead>
        <tr className="text-left text-slate-500 border-b border-slate-200">
          <th className="py-2 w-8">#</th>
          <th className="py-2">Produto</th>
          <th className="py-2">Supervisor</th>
          <th className="py-2 text-right w-32">Produção</th>
        </tr>
      </thead>
      <tbody>
        {itens.map((it, i) => (
          <tr key={it.cod} className="border-b border-slate-100">
            <td className="py-1.5 text-slate-400">{i + 1}</td>
            <td className="py-1.5">{it.produto}</td>
            <td className="py-1.5">
              <span className={it.supKey === SEM ? "text-red-600" : "text-slate-600"}>
                {nomeSup(it.supKey)}
              </span>
            </td>
            <td className="py-1.5 text-right tabular-nums font-semibold">
              {formatNumero(it.total)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MatrizMeses({
  linhasChave,
  rotulo,
  cor,
  destaqueVermelho,
  valor,
  totalLinha,
  mesesSel,
  porMesTotal,
  totalGeral,
  anosMultiplos,
  mostrarVariacao = false,
}: {
  linhasChave: string[];
  rotulo: (k: string) => string;
  cor: (k: string) => string;
  destaqueVermelho: (k: string) => boolean;
  valor: (k: string, idx: number) => number;
  totalLinha: (k: string) => number;
  mesesSel: MesInfo[];
  porMesTotal: number[];
  totalGeral: number;
  anosMultiplos: boolean;
  mostrarVariacao?: boolean;
}) {
  const ult = mesesSel.length - 1;
  const temVar = mostrarVariacao && mesesSel.length >= 2;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm md:text-base">
        <thead>
          <tr className="text-slate-500 border-b border-slate-300">
            <th className="py-2 text-left">Supervisor</th>
            {mesesSel.map((m) => (
              <th key={m.comp} className="py-2 text-right px-2">
                {nomeMesAbrev(m.mes)}
                {anosMultiplos ? `/${String(m.ano).slice(-2)}` : ""}
              </th>
            ))}
            <th className="py-2 text-right px-2 font-semibold">Total</th>
            {temVar && <th className="py-2 text-right px-2">Var.</th>}
          </tr>
        </thead>
        <tbody>
          {linhasChave.map((k) => (
            <tr key={k} className="border-b border-slate-100">
              <td className="py-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: cor(k) }}
                  />
                  <span className={destaqueVermelho(k) ? "text-red-600" : ""}>
                    {rotulo(k)}
                  </span>
                </span>
              </td>
              {mesesSel.map((m, idx) => (
                <td key={m.comp} className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                  {formatNumero(valor(k, idx))}
                </td>
              ))}
              <td className="py-1.5 px-2 text-right tabular-nums font-semibold">
                {formatNumero(totalLinha(k))}
              </td>
              {temVar && (
                <td className="py-1.5 px-2 text-right whitespace-nowrap">
                  <Variacao atual={valor(k, ult)} anterior={valor(k, ult - 1)} />
                </td>
              )}
            </tr>
          ))}
          <tr className="font-bold text-slate-900 border-t-2 border-slate-300">
            <td className="py-2">TOTAL</td>
            {mesesSel.map((m, idx) => (
              <td key={m.comp} className="py-2 px-2 text-right tabular-nums">
                {formatNumero(porMesTotal[idx])}
              </td>
            ))}
            <td className="py-2 px-2 text-right tabular-nums">
              {formatNumero(totalGeral)}
            </td>
            {temVar && (
              <td className="py-2 px-2 text-right whitespace-nowrap">
                <Variacao
                  atual={porMesTotal[ult]}
                  anterior={porMesTotal[ult - 1]}
                />
              </td>
            )}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function TabelaProdutos({
  produtos,
  busca,
  mesesSel,
  mostrarMeses,
  nomeSup,
  corSup,
  anosMultiplos,
}: {
  produtos: LinhaProduto[];
  busca: string;
  mesesSel: MesInfo[];
  mostrarMeses: boolean;
  nomeSup: (k: string) => string;
  corSup: (k: string) => string;
  anosMultiplos: boolean;
}) {
  const termo = busca.trim().toLowerCase();
  const lista = termo
    ? produtos.filter((p) =>
        `${p.cod} ${p.produto}`.toLowerCase().includes(termo)
      )
    : produtos;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm md:text-base">
        <thead>
          <tr className="text-slate-500 border-b border-slate-300 text-left">
            <th className="py-2 w-16">Cód.</th>
            <th className="py-2">Produto</th>
            <th className="py-2">Supervisor</th>
            {mostrarMeses &&
              mesesSel.map((m) => (
                <th key={m.comp} className="py-2 text-right px-2">
                  {nomeMesAbrev(m.mes)}
                  {anosMultiplos ? `/${String(m.ano).slice(-2)}` : ""}
                </th>
              ))}
            <th className="py-2 text-right px-2 font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p) => (
            <tr key={p.cod} className="border-b border-slate-100">
              <td className="py-1.5 font-mono text-slate-400">{p.cod}</td>
              <td className="py-1.5">{p.produto}</td>
              <td className="py-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: corSup(p.supKey) }}
                  />
                  <span className={p.supKey === SEM ? "text-red-600" : "text-slate-600"}>
                    {nomeSup(p.supKey)}
                  </span>
                </span>
              </td>
              {mostrarMeses &&
                p.porMes.map((v, idx) => (
                  <td key={idx} className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                    {formatNumero(v)}
                  </td>
                ))}
              <td className="py-1.5 px-2 text-right tabular-nums font-semibold">
                {formatNumero(p.total)}
              </td>
            </tr>
          ))}
          {lista.length === 0 && (
            <tr>
              <td colSpan={mostrarMeses ? mesesSel.length + 4 : 4} className="py-6 text-center text-slate-400">
                Nenhum produto encontrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Variacoes({
  produtos,
  nomeSup,
}: {
  produtos: LinhaProduto[];
  nomeSup: (k: string) => string;
}) {
  const comDelta = produtos
    .filter((p) => p.porMes.length >= 2)
    .map((p) => {
      const ult = p.porMes[p.porMes.length - 1];
      const ant = p.porMes[p.porMes.length - 2];
      return { ...p, ult, ant, delta: ult - ant };
    });
  const altas = [...comDelta].sort((a, b) => b.delta - a.delta).slice(0, 5);
  const quedas = [...comDelta].sort((a, b) => a.delta - b.delta).slice(0, 5);

  const Bloco = ({
    titulo,
    itens,
    positivo,
  }: {
    titulo: string;
    itens: typeof comDelta;
    positivo: boolean;
  }) => (
    <div className="flex-1">
      <div className="font-semibold text-slate-700 mb-1">{titulo}</div>
      <table className="w-full text-sm">
        <tbody>
          {itens.map((p) => (
            <tr key={p.cod} className="border-b border-slate-100">
              <td className="py-1.5">{p.produto}</td>
              <td
                className={`py-1.5 text-right tabular-nums font-semibold ${
                  positivo ? "text-green-600" : "text-red-600"
                }`}
              >
                {positivo ? "▲ +" : "▼ "}
                {formatNumero(p.delta)}
              </td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td className="py-3 text-slate-400">Sem dados.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="flex flex-col md:flex-row gap-6">
      <Bloco titulo="Maiores altas" itens={altas} positivo />
      <Bloco titulo="Maiores quedas" itens={quedas} positivo={false} />
    </div>
  );
}

function EvolucaoSupervisores({
  chaves,
  porMes,
  nomeSup,
  corSup,
}: {
  chaves: string[];
  porMes: { info: MesInfo; porSup: Map<string, number>; total: number }[];
  nomeSup: (k: string) => string;
  corSup: (k: string) => string;
}) {
  return (
    <div className="space-y-5">
      {chaves.map((k) => {
        const valores = porMes.map((pm) => pm.porSup.get(k) ?? 0);
        const max = Math.max(...valores, 1);
        return (
          <div key={k} className="print-avoid">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: corSup(k) }}
              />
              <span
                className={`font-medium ${
                  k === SEM ? "text-red-600" : "text-slate-700"
                }`}
              >
                {nomeSup(k)}
              </span>
            </div>
            <div className="flex items-end gap-2 h-24">
              {valores.map((v, i) => (
                <div
                  key={i}
                  className="flex-1 flex flex-col justify-end items-center h-full"
                  title={`${nomeMes(porMes[i].info.mes)}: ${formatNumero(v)}`}
                >
                  <div
                    className="w-full rounded-t"
                    style={{
                      height: `${(v / max) * 100}%`,
                      minHeight: "2px",
                      backgroundColor: corSup(k),
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-1">
              {valores.map((v, i) => (
                <div key={i} className="flex-1 text-center">
                  <div className="text-sm tabular-nums text-slate-600">
                    {formatNumero(v)}
                  </div>
                  <div className="text-xs text-slate-400">
                    {nomeMesAbrev(porMes[i].info.mes)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ResumoMeses({
  porMes,
  nomeSup,
  anosMultiplos,
}: {
  porMes: {
    info: MesInfo;
    porSup: Map<string, number>;
    total: number;
  }[];
  nomeSup: (k: string) => string;
  anosMultiplos: boolean;
}) {
  return (
    <table className="w-full text-base">
      <thead>
        <tr className="text-left text-slate-500 border-b border-slate-300">
          <th className="py-2">Mês</th>
          <th className="py-2 text-right w-32">Produção</th>
          <th className="py-2 text-right w-32">Variação</th>
          <th className="py-2">Maior supervisor</th>
          <th className="py-2">Maior produto</th>
        </tr>
      </thead>
      <tbody>
        {porMes.map((pm, i) => {
          const ant = i > 0 ? porMes[i - 1].total : null;
          // maior supervisor do mês
          let topSupK = "";
          let topSupV = -1;
          for (const [k, v] of pm.porSup)
            if (v > topSupV) {
              topSupV = v;
              topSupK = k;
            }
          // maior produto do mês
          let topProd = "";
          let topProdV = -1;
          for (const it of pm.info.rel.itens)
            if (it.producao > topProdV) {
              topProdV = it.producao;
              topProd = it.produto;
            }
          return (
            <tr key={pm.info.comp} className="border-b border-slate-100">
              <td className="py-2 font-medium">
                {nomeMes(pm.info.mes).replace(/^./, (c) => c.toUpperCase())}
                {anosMultiplos ? ` / ${pm.info.ano}` : ""}
              </td>
              <td className="py-2 text-right tabular-nums font-semibold">
                {formatNumero(pm.total)}
              </td>
              <td className="py-2 text-right">
                <Variacao atual={pm.total} anterior={ant} />
              </td>
              <td className="py-2 text-slate-600">
                {topSupV >= 0 ? `${nomeSup(topSupK)} (${formatNumero(topSupV)})` : "—"}
              </td>
              <td className="py-2 text-slate-600">
                {topProdV >= 0 ? `${topProd} (${formatNumero(topProdV)})` : "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
