"use client";

// Cadastro de "nome + cor" (criar, renomear, trocar cor, excluir), usado pelas
// telas Supervisores e Grupos. Mostra quantos produtos estão em cada item.

import { useState } from "react";
import { CORES_PADRAO } from "@/lib/format";

const IcoPlus   = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
const IcoTrash  = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>;

interface Item { id: string; nome: string; cor: string }

export interface TextosCadastro {
  titulo: string;        // "Supervisores"
  descricao: string;     // subtítulo da página
  novo: string;          // "Novo supervisor"
  placeholder: string;   // "Nome do supervisor…"
  vazioTitulo: string;   // "Nenhum supervisor ainda"
  vazioTexto: string;    // "Adicione o primeiro supervisor acima para começar."
  confirmarRemocao: (nome: string) => string;
}

export function CadastroNomeCor({ textos, itens, mapa, carregado, onAdd, onUpdate, onRemove }: {
  textos: TextosCadastro;
  itens: Item[];
  /** Mapa COD -> id, para contar os produtos de cada item. */
  mapa: Record<string, string>;
  carregado: boolean;
  onAdd: (nome: string) => void;
  onUpdate: (id: string, dados: Partial<Item>) => void;
  onRemove: (id: string) => void;
}) {
  const [nome, setNome] = useState("");

  function adicionar() {
    const n = nome.trim();
    if (!n) return;
    onAdd(n);
    setNome("");
  }

  function qtdProdutos(id: string) {
    return Object.values(mapa).filter((x) => x === id).length;
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{textos.titulo}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{textos.descricao}</p>
        </div>
        <div className="text-sm text-slate-400 tabular-nums shrink-0">{itens.length} cadastrado{itens.length !== 1 ? "s" : ""}</div>
      </div>

      {/* Adicionar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5 shadow-sm">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">{textos.novo}</div>
        <div className="flex gap-2">
          <input
            className="input flex-1 text-sm"
            placeholder={textos.placeholder}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && adicionar()}
          />
          <button onClick={adicionar} disabled={!nome.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-slate-900 text-white hover:bg-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap">
            <IcoPlus /> Adicionar
          </button>
        </div>
      </div>

      {/* Lista */}
      {carregado && itens.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
          <div className="text-3xl text-slate-200 mb-3 select-none">◯</div>
          <div className="font-semibold text-slate-600">{textos.vazioTitulo}</div>
          <p className="text-sm text-slate-400 mt-1">{textos.vazioTexto}</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-slate-100 grid grid-cols-[auto_1fr_auto_auto_auto] gap-4 items-center">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold w-8">Cor</span>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Nome</span>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold hidden md:block">Paleta rápida</span>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold w-24 text-right">Produtos</span>
            <span className="w-16" />
          </div>
          <div className="divide-y divide-slate-100">
            {itens.map((s) => (
              <div key={s.id} className="px-5 py-3 grid grid-cols-[auto_1fr_auto_auto_auto] gap-4 items-center">
                {/* Color picker */}
                <div className="relative w-8 h-8">
                  <input type="color" value={s.cor}
                    onChange={(e) => onUpdate(s.id, { cor: e.target.value })}
                    className="absolute inset-0 w-full h-full rounded-lg cursor-pointer opacity-0 z-10"
                    title="Escolher cor" />
                  <div className="w-8 h-8 rounded-lg border-2 border-white shadow-md ring-1 ring-slate-200 pointer-events-none"
                    style={{ backgroundColor: s.cor }} />
                </div>

                {/* Nome */}
                <input className="input text-sm font-medium" value={s.nome}
                  onChange={(e) => onUpdate(s.id, { nome: e.target.value })} />

                {/* Paleta */}
                <div className="hidden md:flex items-center gap-1.5">
                  {CORES_PADRAO.slice(0, 8).map((c) => (
                    <button key={c}
                      className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${s.cor === c ? "border-slate-900 scale-110" : "border-white"} shadow-sm ring-1 ring-slate-200`}
                      style={{ backgroundColor: c }}
                      onClick={() => onUpdate(s.id, { cor: c })}
                      title={c} />
                  ))}
                </div>

                {/* Qtd */}
                <span className="text-xs text-slate-400 font-medium tabular-nums w-24 text-right">
                  {qtdProdutos(s.id)} produto{qtdProdutos(s.id) !== 1 ? "s" : ""}
                </span>

                {/* Remover */}
                <button
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors w-16 justify-center"
                  onClick={() => {
                    if (confirm(textos.confirmarRemocao(s.nome))) onRemove(s.id);
                  }}>
                  <IcoTrash /> Excluir
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
