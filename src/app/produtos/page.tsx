"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { PageHeader, EmptyState } from "@/components/ui";
import { formatNumero } from "@/lib/format";

type Filtro = "todos" | "sem" | string; // string = id de supervisor

export default function ProdutosPage() {
  const {
    produtosConhecidos,
    produtosSemSupervisor,
    supervisores,
    mapa,
    setSupervisorDoProduto,
    setSupervisorEmLote,
    carregado,
  } = useStore();

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [supLote, setSupLote] = useState("");
  const [ordenarPor, setOrdenarPor] = useState<"cod" | "produto" | "total">(
    "cod"
  );
  const [direcao, setDirecao] = useState<"asc" | "desc">("asc");

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtosConhecidos.filter((p) => {
      if (termo) {
        const alvo = `${p.cod} ${p.produto}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      if (filtro === "todos") return true;
      if (filtro === "sem") return !mapa[p.cod];
      return mapa[p.cod] === filtro;
    });
  }, [produtosConhecidos, busca, filtro, mapa]);

  const ordenados = useMemo(() => {
    const dir = direcao === "asc" ? 1 : -1;
    return [...filtrados].sort((a, b) => {
      let r = 0;
      if (ordenarPor === "cod")
        r = a.cod.localeCompare(b.cod, "pt-BR", { numeric: true });
      else if (ordenarPor === "produto")
        r = a.produto.localeCompare(b.produto, "pt-BR");
      else r = a.totalAcumulado - b.totalAcumulado;
      return r * dir;
    });
  }, [filtrados, ordenarPor, direcao]);

  function ordenar(campo: "cod" | "produto" | "total") {
    if (ordenarPor === campo) {
      setDirecao((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setOrdenarPor(campo);
      setDirecao("asc");
    }
  }

  function BotaoOrdenar({
    campo,
    rotulo,
    alinhar = "left",
  }: {
    campo: "cod" | "produto" | "total";
    rotulo: string;
    alinhar?: "left" | "right";
  }) {
    const ativo = ordenarPor === campo;
    return (
      <button
        onClick={() => ordenar(campo)}
        className={`inline-flex items-center gap-1 font-semibold uppercase whitespace-nowrap hover:text-slate-700 ${
          alinhar === "right" ? "flex-row-reverse" : ""
        } ${ativo ? "text-brand-600" : "text-slate-500"}`}
        title="Clique para ordenar"
      >
        <span>{rotulo}</span>
        {ativo && (
          <span className="text-xs">{direcao === "asc" ? "▲" : "▼"}</span>
        )}
      </button>
    );
  }

  function toggleSel(cod: string) {
    setSelecionados((prev) => {
      const novo = new Set(prev);
      if (novo.has(cod)) novo.delete(cod);
      else novo.add(cod);
      return novo;
    });
  }

  function toggleTodosVisiveis() {
    const visiveis = ordenados.map((p) => p.cod);
    const todosSelecionados = visiveis.every((c) => selecionados.has(c));
    setSelecionados((prev) => {
      const novo = new Set(prev);
      if (todosSelecionados) visiveis.forEach((c) => novo.delete(c));
      else visiveis.forEach((c) => novo.add(c));
      return novo;
    });
  }

  function aplicarLote() {
    if (selecionados.size === 0) return;
    setSupervisorEmLote(
      Array.from(selecionados),
      supLote === "" ? null : supLote
    );
    setSelecionados(new Set());
  }

  const pendentes = produtosSemSupervisor.length;
  const total = produtosConhecidos.length;

  if (carregado && total === 0) {
    return (
      <div>
        <PageHeader titulo="Produtos" />
        <EmptyState
          icone="📦"
          titulo="Nenhum produto encontrado"
          descricao="Os produtos aparecem aqui automaticamente a partir dos PDFs na pasta de relatórios."
          acao={
            <Link href="/arquivos" className="btn-primary">
              📁 Ver arquivos
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        titulo="Produtos"
        subtitulo="Atribua um supervisor a cada produto. Selecione vários e atribua em lote. Todo produto precisa de um supervisor."
      />

      {/* Banner de pendência (regra: não pode existir item sem supervisor) */}
      {carregado && pendentes > 0 ? (
        <div className="rounded-lg bg-red-50 border border-red-300 p-4 mb-5 flex items-center justify-between gap-4">
          <div className="text-sm text-red-800">
            <span className="font-semibold">
              ⚠️ {pendentes} de {total} produtos sem supervisor.
            </span>{" "}
            Atribua um supervisor a todos para que os relatórios fiquem
            completos.
          </div>
          <button
            className="btn-ghost whitespace-nowrap"
            onClick={() => setFiltro("sem")}
          >
            Ver pendentes
          </button>
        </div>
      ) : carregado && total > 0 ? (
        <div className="rounded-lg bg-green-50 border border-green-300 p-4 mb-5 text-sm text-green-800 font-medium">
          ✅ Todos os {total} produtos têm supervisor atribuído.
        </div>
      ) : null}

      {supervisores.length === 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 mb-5 text-sm text-amber-800">
          Você ainda não cadastrou supervisores.{" "}
          <Link href="/supervisores" className="underline font-medium">
            Cadastrar supervisores
          </Link>{" "}
          primeiro.
        </div>
      )}

      {/* Controles */}
      <div className="card p-3 mb-4 flex flex-col md:flex-row md:items-center gap-3">
        <input
          className="input md:max-w-xs"
          placeholder="🔍 Buscar por código ou nome…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <select
          className="input md:max-w-xs"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
        >
          <option value="todos">Todos ({total})</option>
          <option value="sem">Sem supervisor ({pendentes})</option>
          {supervisores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome} ({Object.values(mapa).filter((x) => x === s.id).length})
            </option>
          ))}
        </select>
        <div className="text-sm text-slate-400 md:ml-auto">
          {filtrados.length} exibido(s)
        </div>
      </div>

      {/* Ação em lote */}
      {selecionados.size > 0 && (
        <div className="rounded-lg bg-brand-50 border border-brand-200 p-3 mb-4 flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-brand-800">
            {selecionados.size} selecionado(s)
          </span>
          <select
            className="input md:max-w-xs"
            value={supLote}
            onChange={(e) => setSupLote(e.target.value)}
          >
            <option value="">— Sem supervisor —</option>
            {supervisores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
          <button className="btn-primary" onClick={aplicarLote}>
            Aplicar aos selecionados
          </button>
          <button
            className="btn-ghost"
            onClick={() => setSelecionados(new Set())}
          >
            Limpar seleção
          </button>
        </div>
      )}

      {/* Tabela */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-slate-500 text-sm uppercase">
              <tr>
                <th className="px-3 py-2.5 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={
                      ordenados.length > 0 &&
                      ordenados.every((p) => selecionados.has(p.cod))
                    }
                    onChange={toggleTodosVisiveis}
                  />
                </th>
                <th className="text-left px-3 py-2.5 w-24">
                  <BotaoOrdenar campo="cod" rotulo="Cód." />
                </th>
                <th className="text-left px-3 py-2.5">
                  <BotaoOrdenar campo="produto" rotulo="Produto" />
                </th>
                <th className="text-right px-3 py-2.5 w-40">
                  <BotaoOrdenar
                    campo="total"
                    rotulo="Total produzido"
                    alinhar="right"
                  />
                </th>
                <th className="text-left px-3 py-2.5 w-56">Supervisor</th>
              </tr>
            </thead>
            <tbody>
              {ordenados.map((p) => {
                const semSup = !mapa[p.cod];
                return (
                  <tr
                    key={p.cod}
                    className={`border-t border-slate-100 ${
                      semSup ? "bg-red-50/60" : ""
                    }`}
                  >
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={selecionados.has(p.cod)}
                        onChange={() => toggleSel(p.cod)}
                      />
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-500">
                      {p.cod}
                    </td>
                    <td className="px-3 py-2">{p.produto}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumero(p.totalAcumulado)}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        className={`input ${
                          semSup ? "border-red-300 bg-white" : ""
                        }`}
                        value={mapa[p.cod] ?? ""}
                        onChange={(e) =>
                          setSupervisorDoProduto(
                            p.cod,
                            e.target.value === "" ? null : e.target.value
                          )
                        }
                      >
                        <option value="">⚠️ Sem supervisor</option>
                        {supervisores.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nome}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
              {ordenados.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-8 text-center text-slate-400"
                  >
                    Nenhum produto encontrado com esse filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
