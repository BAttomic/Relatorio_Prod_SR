"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { EmptyState } from "@/components/ui";
import { formatNumero, formatPercent } from "@/lib/format";
import {
  nomeMes,
  nomeMesAbrev,
  competenciaPorExtenso,
} from "@/lib/competencia";
import type { ItemProducao, RelatorioImportado } from "@/lib/types";

const SEM = "__sem__";

interface MesInfo {
  comp: string; // "MM/AAAA"
  mes: number;
  ano: number;
  rel: RelatorioImportado;
}

function compDe(mes: number, ano: number) {
  return `${String(mes).padStart(2, "0")}/${ano}`;
}

/** Produção por supervisor (chave) de um relatório. */
function porSupDoRel(
  rel: RelatorioImportado,
  mapa: Record<string, string>
): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of rel.itens) {
    const k = mapa[it.cod] ?? SEM;
    m.set(k, (m.get(k) ?? 0) + it.producao);
  }
  return m;
}

export default function RelatoriosPage() {
  const { relatorios, supervisores, mapa, carregado } = useStore();

  // Meses disponíveis (a partir dos PDFs da pasta).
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
  const inicializado = useRef(false);

  // Default: seleciona todos os meses na primeira carga.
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
    const comps = mesesDisponiveis.slice(-n).map((m) => m.comp);
    setSelecionados(new Set(comps));
  }
  function selecionarAno() {
    const ano = anosPresentes[anosPresentes.length - 1];
    setSelecionados(
      new Set(mesesDisponiveis.filter((m) => m.ano === ano).map((m) => m.comp))
    );
  }

  // Meses selecionados, em ordem cronológica.
  const mesesSel = useMemo(
    () => mesesDisponiveis.filter((m) => selecionados.has(m.comp)),
    [mesesDisponiveis, selecionados]
  );

  // ---- Cálculos do relatório -------------------------------------------------
  const calc = useMemo(() => {
    const porMes = mesesSel.map((mi) => ({
      info: mi,
      porSup: porSupDoRel(mi.rel, mapa),
      total: mi.rel.itens.reduce((s, i) => s + i.producao, 0),
    }));

    // Totais por supervisor (chave) no período.
    const totalPorSup = new Map<string, number>();
    for (const pm of porMes) {
      for (const [k, v] of pm.porSup) {
        totalPorSup.set(k, (totalPorSup.get(k) ?? 0) + v);
      }
    }
    const totalGeral = Array.from(totalPorSup.values()).reduce(
      (s, v) => s + v,
      0
    );

    // Ordena chaves: maior total primeiro; "Sem supervisor" por último.
    const chaves = Array.from(totalPorSup.keys()).filter(
      (k) => (totalPorSup.get(k) ?? 0) > 0
    );
    chaves.sort((a, b) => {
      if (a === SEM) return 1;
      if (b === SEM) return -1;
      return (totalPorSup.get(b) ?? 0) - (totalPorSup.get(a) ?? 0);
    });

    // Consolida itens (por cod) para top produtos / CSV.
    const consol = new Map<string, ItemProducao>();
    for (const mi of mesesSel) {
      for (const it of mi.rel.itens) {
        const at = consol.get(it.cod);
        if (at) {
          at.produto = it.produto;
          at.producao += it.producao;
        } else consol.set(it.cod, { ...it });
      }
    }
    const itensConsol = Array.from(consol.values());
    const topProdutos = [...itensConsol]
      .sort((a, b) => b.producao - a.producao)
      .slice(0, 10);

    const totaisMes = porMes.map((pm) => pm.total);
    const melhorMesIdx =
      totaisMes.length > 0
        ? totaisMes.indexOf(Math.max(...totaisMes))
        : -1;

    return {
      porMes,
      totalPorSup,
      totalGeral,
      chaves,
      itensConsol,
      topProdutos,
      melhorMesIdx,
    };
  }, [mesesSel, mapa]);

  const nomeSup = (k: string) =>
    k === SEM ? "Sem supervisor" : supervisores.find((s) => s.id === k)?.nome ?? "—";
  const corSup = (k: string) =>
    k === SEM ? "#ef4444" : supervisores.find((s) => s.id === k)?.cor ?? "#94a3b8";

  function exportarCSV() {
    const linhas = [["Codigo", "Produto", "Producao", "Supervisor"]];
    for (const it of [...calc.itensConsol].sort(
      (a, b) => b.producao - a.producao
    )) {
      const sup = mapa[it.cod]
        ? supervisores.find((s) => s.id === mapa[it.cod])?.nome ?? ""
        : "SEM SUPERVISOR";
      linhas.push([it.cod, it.produto, String(it.producao), sup]);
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
        <h1 className="text-2xl font-bold text-slate-800 mb-4">Relatórios</h1>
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

  // Texto do período coberto.
  const periodoTexto = (() => {
    if (mesesSel.length === 0) return "Nenhum mês selecionado";
    const a = mesesSel[0];
    const b = mesesSel[mesesSel.length - 1];
    if (mesesSel.length === 1) return competenciaPorExtenso(a.mes, a.ano);
    if (a.ano === b.ano) {
      const cap = (m: number) =>
        nomeMes(m).charAt(0).toUpperCase() + nomeMes(m).slice(1);
      return `${cap(a.mes)} a ${cap(b.mes)} de ${a.ano}`;
    }
    return `${competenciaPorExtenso(a.mes, a.ano)} a ${competenciaPorExtenso(
      b.mes,
      b.ano
    )}`;
  })();

  const algumNaoConferido = mesesSel.some((m) => !m.rel.conferido);
  const mediaMensal =
    mesesSel.length > 0 ? Math.round(calc.totalGeral / mesesSel.length) : 0;

  return (
    <div>
      {/* ====== CONTROLES (não imprime) ====== */}
      <div className="no-print">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Relatórios</h1>
            <p className="text-sm text-slate-500 mt-1">
              Escolha os meses e gere um relatório para imprimir ou salvar em PDF.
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
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-700">
              Meses incluídos na conta
            </h2>
            <div className="flex flex-wrap gap-2">
              <BotaoAtalho
                onClick={() => selecionarUltimos(3)}
                disabled={mesesDisponiveis.length === 0}
              >
                Trimestre
              </BotaoAtalho>
              <BotaoAtalho
                onClick={() => selecionarUltimos(6)}
                disabled={mesesDisponiveis.length === 0}
              >
                Semestre
              </BotaoAtalho>
              <BotaoAtalho onClick={selecionarAno}>Ano</BotaoAtalho>
              <BotaoAtalho
                onClick={() =>
                  setSelecionados(
                    new Set(mesesDisponiveis.map((m) => m.comp))
                  )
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
              <div className="text-xs font-medium text-slate-400 mb-1">
                {ano}
              </div>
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
                      className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                        !temDado
                          ? "bg-slate-50 text-slate-300 cursor-not-allowed"
                          : sel
                          ? "bg-brand-600 text-white"
                          : "bg-white border border-slate-300 text-slate-600 hover:border-brand-400"
                      }`}
                      title={
                        temDado
                          ? `${nomeMes(mes)} de ${ano}`
                          : "Sem dados para este mês"
                      }
                    >
                      {nomeMesAbrev(mes)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="text-xs text-slate-400 mt-2">
            {mesesSel.length} mês(es) selecionado(s).
          </div>
        </div>

        {algumNaoConferido && (
          <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 mb-4 text-sm text-amber-800">
            ⚠️ Atenção: um ou mais meses selecionados tiveram problema na leitura
            do arquivo. Confira na tela{" "}
            <Link href="/arquivos" className="underline font-medium">
              Arquivos
            </Link>
            .
          </div>
        )}
      </div>

      {/* ====== RELATÓRIO (imprime) ====== */}
      {mesesSel.length === 0 ? (
        <div className="card p-10 text-center text-slate-400 no-print">
          Selecione ao menos um mês para gerar o relatório.
        </div>
      ) : (
        <div className="print-folha bg-white rounded-xl border border-slate-200 p-6 md:p-8">
          {/* Cabeçalho do relatório */}
          <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4 mb-6 print-avoid">
            <div>
              <div className="text-2xl font-bold text-slate-900">
                Relatório de Produção
              </div>
              <div className="text-slate-600 mt-1">{periodoTexto}</div>
            </div>
            <div className="text-right text-sm text-slate-500">
              <div>Emitido em</div>
              <div className="font-medium text-slate-700">
                {new Date().toLocaleDateString("pt-BR")}
              </div>
            </div>
          </div>

          {/* Resumo */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-7 print-avoid">
            <Resumo rotulo="Total produzido" valor={formatNumero(calc.totalGeral)} />
            <Resumo rotulo="Média por mês" valor={formatNumero(mediaMensal)} />
            <Resumo rotulo="Meses no relatório" valor={String(mesesSel.length)} />
            <Resumo
              rotulo="Melhor mês"
              valor={
                calc.melhorMesIdx >= 0
                  ? nomeMes(mesesSel[calc.melhorMesIdx].mes).replace(
                      /^./,
                      (c) => c.toUpperCase()
                    )
                  : "—"
              }
              sub={
                calc.melhorMesIdx >= 0
                  ? formatNumero(calc.porMes[calc.melhorMesIdx].total) + " un"
                  : undefined
              }
            />
          </div>

          {/* Produção por supervisor */}
          <Secao titulo="Produção por supervisor">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2">Supervisor</th>
                  <th className="py-2 text-right w-32">Total</th>
                  <th className="py-2 text-right w-28">Participação</th>
                  <th className="py-2 w-40"></th>
                </tr>
              </thead>
              <tbody>
                {calc.chaves.map((k) => {
                  const total = calc.totalPorSup.get(k) ?? 0;
                  const pct =
                    calc.totalGeral > 0 ? total / calc.totalGeral : 0;
                  return (
                    <tr key={k} className="border-b border-slate-100">
                      <td className="py-2">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: corSup(k) }}
                          />
                          <span
                            className={
                              k === SEM
                                ? "text-red-600 font-medium"
                                : "text-slate-800"
                            }
                          >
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
                            style={{
                              width: `${pct * 100}%`,
                              backgroundColor: corSup(k),
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr className="font-bold text-slate-900">
                  <td className="py-2">TOTAL</td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(calc.totalGeral)}
                  </td>
                  <td className="py-2 text-right">100%</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </Secao>

          {/* Comparativo por mês (matriz) */}
          {mesesSel.length > 1 && (
            <Secao titulo="Comparativo por mês">
              <div className="overflow-x-auto">
                <table className="w-full text-xs md:text-sm">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-300">
                      <th className="py-2 text-left">Supervisor</th>
                      {mesesSel.map((m) => (
                        <th key={m.comp} className="py-2 text-right px-2">
                          {nomeMesAbrev(m.mes)}
                          {anosPresentes.length > 1 ? `/${String(m.ano).slice(-2)}` : ""}
                        </th>
                      ))}
                      <th className="py-2 text-right px-2 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calc.chaves.map((k) => (
                      <tr key={k} className="border-b border-slate-100">
                        <td className="py-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: corSup(k) }}
                            />
                            <span
                              className={
                                k === SEM ? "text-red-600" : "text-slate-700"
                              }
                            >
                              {nomeSup(k)}
                            </span>
                          </span>
                        </td>
                        {calc.porMes.map((pm) => (
                          <td
                            key={pm.info.comp}
                            className="py-1.5 px-2 text-right tabular-nums text-slate-600"
                          >
                            {formatNumero(pm.porSup.get(k) ?? 0)}
                          </td>
                        ))}
                        <td className="py-1.5 px-2 text-right tabular-nums font-semibold">
                          {formatNumero(calc.totalPorSup.get(k) ?? 0)}
                        </td>
                      </tr>
                    ))}
                    <tr className="font-bold text-slate-900 border-t-2 border-slate-300">
                      <td className="py-2">TOTAL</td>
                      {calc.porMes.map((pm) => (
                        <td
                          key={pm.info.comp}
                          className="py-2 px-2 text-right tabular-nums"
                        >
                          {formatNumero(pm.total)}
                        </td>
                      ))}
                      <td className="py-2 px-2 text-right tabular-nums">
                        {formatNumero(calc.totalGeral)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Secao>
          )}

          {/* Evolução da produção (mês a mês) */}
          {mesesSel.length > 1 && (
            <Secao titulo="Evolução da produção">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2">Mês</th>
                    <th className="py-2 text-right w-32">Produção</th>
                    <th className="py-2 text-right w-36">
                      Variação vs anterior
                    </th>
                    <th className="py-2 w-40"></th>
                  </tr>
                </thead>
                <tbody>
                  {calc.porMes.map((pm, i) => {
                    const ant = i > 0 ? calc.porMes[i - 1].total : null;
                    const maxTotal = Math.max(
                      ...calc.porMes.map((x) => x.total),
                      1
                    );
                    return (
                      <tr key={pm.info.comp} className="border-b border-slate-100">
                        <td className="py-2 text-slate-800">
                          {nomeMes(pm.info.mes).replace(/^./, (c) =>
                            c.toUpperCase()
                          )}
                          {anosPresentes.length > 1 ? ` / ${pm.info.ano}` : ""}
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
                              style={{
                                width: `${(pm.total / maxTotal) * 100}%`,
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Secao>
          )}

          {/* Top produtos */}
          <Secao titulo="Produtos que mais produziram">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 w-8">#</th>
                  <th className="py-2">Produto</th>
                  <th className="py-2">Supervisor</th>
                  <th className="py-2 text-right w-32">Produção</th>
                </tr>
              </thead>
              <tbody>
                {calc.topProdutos.map((it, i) => {
                  const k = mapa[it.cod] ?? SEM;
                  return (
                    <tr key={it.cod} className="border-b border-slate-100">
                      <td className="py-1.5 text-slate-400">{i + 1}</td>
                      <td className="py-1.5 text-slate-800">{it.produto}</td>
                      <td className="py-1.5">
                        <span
                          className={
                            k === SEM ? "text-red-600" : "text-slate-600"
                          }
                        >
                          {nomeSup(k)}
                        </span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums font-semibold">
                        {formatNumero(it.producao)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Secao>

          <div className="text-center text-xs text-slate-400 mt-8 pt-4 border-t border-slate-200">
            Relatório gerado pelo sistema de Relatórios de Produção · {periodoTexto}
          </div>
        </div>
      )}
    </div>
  );
}

function BotaoAtalho({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Resumo({
  rotulo,
  valor,
  sub,
}: {
  rotulo: string;
  valor: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 print-avoid">
      <div className="text-xs uppercase tracking-wide text-slate-400">
        {rotulo}
      </div>
      <div className="text-2xl font-bold text-slate-900 mt-1">{valor}</div>
      {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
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
      <h3 className="font-bold text-slate-800 mb-2 text-lg">{titulo}</h3>
      {children}
    </div>
  );
}

function Variacao({
  atual,
  anterior,
}: {
  atual: number;
  anterior: number | null;
}) {
  if (anterior === null) {
    return <span className="text-slate-400 text-sm">—</span>;
  }
  if (anterior === 0) {
    return (
      <span className="text-slate-500 text-sm">
        {atual > 0 ? "novo" : "—"}
      </span>
    );
  }
  const pct = (atual - anterior) / anterior;
  const pos = pct >= 0;
  return (
    <span
      className={`text-sm font-medium tabular-nums ${
        pos ? "text-green-600" : "text-red-600"
      }`}
    >
      {pos ? "▲" : "▼"} {formatPercent(Math.abs(pct))}
    </span>
  );
}
