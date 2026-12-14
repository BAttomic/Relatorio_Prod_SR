"use client";

// Tela Produtos (`/produtos`): lista todos os produtos (ordem crescente por
// código) com busca/filtros, atribuição de supervisor e de grupo individual e
// em lote (checkbox), e destaque para os que estão sem supervisor.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { Alerta } from "@/components/ui";
import { formatNumero } from "@/lib/format";

type Filtro = "todos" | "sem" | string;

/** Valor do lote que não mexe naquela atribuição. */
const MANTER = "__manter__";

export default function ProdutosPage() {
  const { produtosConhecidos, produtosSemSupervisor, supervisores, mapa,
          setSupervisorDoProduto, setSupervisorEmLote,
          produtosSemGrupo, grupos, mapaGrupos, setGrupoDoProduto, setGrupoEmLote,
          carregado } = useStore();

  const [busca, setBusca]         = useState("");
  const [filtro, setFiltro]       = useState<Filtro>("todos");
  const [filtroGrupo, setFiltroGrupo] = useState<Filtro>("todos");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [supLote, setSupLote]     = useState(MANTER);
  const [grupoLote, setGrupoLote] = useState(MANTER);
  const [ordenarPor, setOrdenarPor] = useState<"cod" | "produto" | "total">("cod");
  const [direcao, setDirecao]     = useState<"asc" | "desc">("asc");

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtosConhecidos.filter((p) => {
      if (termo && !`${p.cod} ${p.produto}`.toLowerCase().includes(termo)) return false;
      if (filtro === "sem" && mapa[p.cod]) return false;
      if (filtro !== "todos" && filtro !== "sem" && mapa[p.cod] !== filtro) return false;
      if (filtroGrupo === "sem" && mapaGrupos[p.cod]) return false;
      if (filtroGrupo !== "todos" && filtroGrupo !== "sem" && mapaGrupos[p.cod] !== filtroGrupo) return false;
      return true;
    });
  }, [produtosConhecidos, busca, filtro, mapa, filtroGrupo, mapaGrupos]);

  const ordenados = useMemo(() => {
    const dir = direcao === "asc" ? 1 : -1;
    return [...filtrados].sort((a, b) => {
      if (ordenarPor === "cod")    return a.cod.localeCompare(b.cod, "pt-BR", { numeric: true }) * dir;
      if (ordenarPor === "produto") return a.produto.localeCompare(b.produto, "pt-BR") * dir;
      return (a.totalAcumulado - b.totalAcumulado) * dir;
    });
  }, [filtrados, ordenarPor, direcao]);

  function ordenar(campo: "cod" | "produto" | "total") {
    if (ordenarPor === campo) setDirecao((d) => (d === "asc" ? "desc" : "asc"));
    else { setOrdenarPor(campo); setDirecao("asc"); }
  }

  function toggleSel(cod: string) {
    setSelecionados((prev) => { const s = new Set(prev); s.has(cod) ? s.delete(cod) : s.add(cod); return s; });
  }

  function toggleTodosVisiveis() {
    const visiveis = ordenados.map((p) => p.cod);
    const todos = visiveis.every((c) => selecionados.has(c));
    setSelecionados((prev) => {
      const s = new Set(prev);
      if (todos) visiveis.forEach((c) => s.delete(c)); else visiveis.forEach((c) => s.add(c));
      return s;
    });
  }

  function aplicarLote() {
    if (selecionados.size === 0) return;
    if (supLote !== MANTER) setSupervisorEmLote(Array.from(selecionados), supLote === "" ? null : supLote);
    if (grupoLote !== MANTER) setGrupoEmLote(Array.from(selecionados), grupoLote === "" ? null : grupoLote);
    setSelecionados(new Set());
    setSupLote(MANTER);
    setGrupoLote(MANTER);
  }

  const pendentes = produtosSemSupervisor.length;
  const pendentesGrupo = produtosSemGrupo.length;
  const total     = produtosConhecidos.length;

  function ThSort({ campo, rotulo, right = false }: { campo: "cod" | "produto" | "total"; rotulo: string; right?: boolean }) {
    const ativo = ordenarPor === campo;
    return (
      <th className={`py-2 px-3 ${right ? "text-right" : "text-left"}`}>
        <button onClick={() => ordenar(campo)}
          className={`inline-flex items-center gap-1 text-xs uppercase tracking-wider font-semibold whitespace-nowrap transition-colors ${
            ativo ? "text-slate-900" : "text-slate-400 hover:text-slate-700"
          } ${right ? "flex-row-reverse" : ""}`}>
          <span>{rotulo}</span>
          {ativo && <span className="text-[10px]">{direcao === "asc" ? "▲" : "▼"}</span>}
        </button>
      </th>
    );
  }

  if (carregado && total === 0) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-6">Produtos</h1>
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <div className="text-3xl text-slate-200 mb-3 select-none">◯</div>
          <div className="font-semibold text-slate-700">Nenhum produto encontrado</div>
          <p className="text-sm text-slate-400 mt-1">Os produtos aparecem automaticamente a partir dos PDFs enviados.</p>
          <Link href="/arquivos" className="btn-primary mt-5 text-sm">Ir para Arquivos</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Produtos</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Atribua um supervisor e um grupo a cada produto. Selecione vários para atribuir em lote.
          </p>
        </div>
        <div className="text-sm text-slate-500 shrink-0 tabular-nums">
          {total} produto{total !== 1 ? "s" : ""}
          {pendentes > 0 && <span className="ml-1 text-red-600 font-semibold">· {pendentes} pendente{pendentes > 1 ? "s" : ""}</span>}
        </div>
      </div>

      {/* Alertas */}
      <div className="space-y-2 mb-5">
        {carregado && pendentes > 0 && (
          <Alerta tipo="erro"
            acao={<button className="btn-ghost whitespace-nowrap text-sm" onClick={() => setFiltro("sem")}>Ver pendentes</button>}>
            <strong>{pendentes} de {total} produto{pendentes > 1 ? "s" : ""} sem supervisor.</strong>{" "}
            Atribua um supervisor a todos para que os relatórios fiquem completos.
          </Alerta>
        )}
        {carregado && total > 0 && pendentes === 0 && (
          <Alerta tipo="ok">
            Todos os {total} produtos têm supervisor atribuído.
          </Alerta>
        )}
        {supervisores.length === 0 && (
          <Alerta tipo="aviso">
            Você ainda não cadastrou supervisores.{" "}
            <Link href="/supervisores" className="underline font-semibold">Cadastrar supervisores</Link> primeiro.
          </Alerta>
        )}
        {carregado && grupos.length > 0 && pendentesGrupo > 0 && (
          <Alerta tipo="aviso"
            acao={<button className="btn-ghost whitespace-nowrap text-sm" onClick={() => setFiltroGrupo("sem")}>Ver sem grupo</button>}>
            <strong>{pendentesGrupo} de {total} produto{pendentesGrupo > 1 ? "s" : ""} sem grupo.</strong>{" "}
            Eles aparecem como &ldquo;Sem grupo&rdquo; nos relatórios por grupo.
          </Alerta>
        )}
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 mb-3 flex flex-col md:flex-row md:items-center gap-2 shadow-sm">
        <input className="input md:max-w-xs text-sm" placeholder="Buscar por código ou nome…"
          value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select className="input md:max-w-xs text-sm" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="todos">Todos os supervisores</option>
          <option value="sem">Sem supervisor ({pendentes})</option>
          {supervisores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome} ({Object.values(mapa).filter((x) => x === s.id).length})
            </option>
          ))}
        </select>
        <select className="input md:max-w-xs text-sm" value={filtroGrupo} onChange={(e) => setFiltroGrupo(e.target.value)}>
          <option value="todos">Todos os grupos</option>
          <option value="sem">Sem grupo ({pendentesGrupo})</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome} ({Object.values(mapaGrupos).filter((x) => x === g.id).length})
            </option>
          ))}
        </select>
        <div className="text-xs text-slate-400 md:ml-auto font-medium tabular-nums">
          {filtrados.length} exibido{filtrados.length !== 1 ? "s" : ""}
        </div>
      </div>

      {/* Lote */}
      {selecionados.size > 0 && (
        <div className="bg-blue-50 rounded-xl border border-blue-200 p-3 mb-3 flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold text-blue-900">{selecionados.size} selecionado{selecionados.size > 1 ? "s" : ""}</span>
          <select className="input md:max-w-xs text-sm" value={supLote} onChange={(e) => setSupLote(e.target.value)}>
            <option value={MANTER}>Supervisor: manter</option>
            <option value="">— Sem supervisor —</option>
            {supervisores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <select className="input md:max-w-xs text-sm" value={grupoLote} onChange={(e) => setGrupoLote(e.target.value)}>
            <option value={MANTER}>Grupo: manter</option>
            <option value="">— Sem grupo —</option>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </select>
          <button className="btn-primary text-sm disabled:opacity-40 disabled:cursor-not-allowed" onClick={aplicarLote}
            disabled={supLote === MANTER && grupoLote === MANTER}>Aplicar</button>
          <button className="btn-ghost text-sm" onClick={() => setSelecionados(new Set())}>Limpar seleção</button>
        </div>
      )}

      {/* Tabela */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-50/60">
                <th className="py-2 px-3 w-10 text-center">
                  <input type="checkbox"
                    checked={ordenados.length > 0 && ordenados.every((p) => selecionados.has(p.cod))}
                    onChange={toggleTodosVisiveis}
                    className="rounded border-slate-300" />
                </th>
                <ThSort campo="cod"     rotulo="Cód." />
                <ThSort campo="produto" rotulo="Produto" />
                <ThSort campo="total"   rotulo="Total produzido" right />
                <th className="py-2 px-3 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold w-52">Supervisor</th>
                <th className="py-2 px-3 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold w-52">Grupo</th>
              </tr>
            </thead>
            <tbody>
              {ordenados.map((p, idx) => {
                const semSup = !mapa[p.cod];
                return (
                  <tr key={p.cod}
                    className={`border-b border-slate-100 last:border-0 ${semSup ? "bg-red-50/40" : idx % 2 !== 0 ? "bg-slate-50/30" : ""}`}>
                    <td className="py-2 px-3 text-center">
                      <input type="checkbox" checked={selecionados.has(p.cod)} onChange={() => toggleSel(p.cod)}
                        className="rounded border-slate-300" />
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-400 text-xs">{p.cod}</td>
                    <td className="py-2 px-3 font-medium text-slate-800">{p.produto}</td>
                    <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">{formatNumero(p.totalAcumulado)}</td>
                    <td className="py-2 px-3">
                      <select
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-brand-100 ${
                          semSup ? "border-red-300 bg-white text-red-700" : "border-slate-200 bg-white text-slate-700 focus:border-brand-500"
                        }`}
                        value={mapa[p.cod] ?? ""}
                        onChange={(e) => setSupervisorDoProduto(p.cod, e.target.value === "" ? null : e.target.value)}>
                        <option value="">Sem supervisor</option>
                        {supervisores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <select
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        value={mapaGrupos[p.cod] ?? ""}
                        onChange={(e) => setGrupoDoProduto(p.cod, e.target.value === "" ? null : e.target.value)}>
                        <option value="">Sem grupo</option>
                        {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
              {ordenados.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 text-sm">Nenhum produto encontrado com esse filtro.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
