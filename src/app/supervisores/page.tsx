"use client";

import { useState } from "react";
import { useStore } from "@/components/Store";
import { PageHeader, EmptyState } from "@/components/ui";
import { CORES_PADRAO } from "@/lib/format";

export default function SupervisoresPage() {
  const {
    supervisores,
    addSupervisor,
    updateSupervisor,
    removeSupervisor,
    mapa,
    carregado,
  } = useStore();
  const [nome, setNome] = useState("");

  function adicionar() {
    const n = nome.trim();
    if (!n) return;
    addSupervisor(n);
    setNome("");
  }

  // Quantos produtos cada supervisor cobre.
  function qtdProdutos(id: string) {
    return Object.values(mapa).filter((sid) => sid === id).length;
  }

  return (
    <div>
      <PageHeader
        titulo="Supervisores"
        subtitulo="Cadastre os supervisores. Sem login nem registro — apenas o nome."
      />

      {/* Adicionar */}
      <div className="card p-4 mb-6">
        <label className="label">Novo supervisor</label>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="Nome do supervisor"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && adicionar()}
          />
          <button className="btn-primary whitespace-nowrap" onClick={adicionar}>
            + Adicionar
          </button>
        </div>
      </div>

      {/* Lista */}
      {carregado && supervisores.length === 0 ? (
        <EmptyState
          icone="👤"
          titulo="Nenhum supervisor ainda"
          descricao="Adicione o primeiro supervisor acima para começar a atribuir produtos."
        />
      ) : (
        <div className="space-y-2">
          {supervisores.map((s) => (
            <div
              key={s.id}
              className="card p-3 flex items-center gap-3"
            >
              {/* Cor */}
              <div className="relative">
                <input
                  type="color"
                  value={s.cor}
                  onChange={(e) => updateSupervisor(s.id, { cor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                  title="Cor do supervisor"
                />
              </div>

              {/* Nome editável */}
              <input
                className="input flex-1"
                value={s.nome}
                onChange={(e) => updateSupervisor(s.id, { nome: e.target.value })}
              />

              {/* Paleta rápida */}
              <div className="hidden md:flex items-center gap-1">
                {CORES_PADRAO.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    className="w-5 h-5 rounded-full border border-white ring-1 ring-slate-200"
                    style={{ backgroundColor: c }}
                    onClick={() => updateSupervisor(s.id, { cor: c })}
                    title={c}
                  />
                ))}
              </div>

              <span className="text-xs text-slate-400 w-28 text-right">
                {qtdProdutos(s.id)} produto(s)
              </span>

              <button
                className="btn-danger"
                onClick={() => {
                  if (
                    confirm(
                      `Remover "${s.nome}"? Os produtos atribuídos a ele ficarão sem supervisor.`
                    )
                  )
                    removeSupervisor(s.id);
                }}
              >
                Remover
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
