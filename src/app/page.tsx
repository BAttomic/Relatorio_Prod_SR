"use client";

import Link from "next/link";
import { useStore } from "@/components/Store";
import { PageHeader, StatCard, EmptyState, SupervisorBadge } from "@/components/ui";
import { formatNumero } from "@/lib/format";

export default function HomePage() {
  const {
    relatorios,
    produtosConhecidos,
    produtosSemSupervisor,
    supervisores,
    mapa,
    carregado,
  } = useStore();

  const totalProduzido = produtosConhecidos.reduce(
    (s, p) => s + p.totalAcumulado,
    0
  );
  const pendentes = produtosSemSupervisor.length;
  const comProblema = relatorios.filter((r) => !r.conferido).length;

  return (
    <div>
      <PageHeader
        titulo="Início"
        subtitulo="Visão geral da produção."
        acoes={
          <Link href="/arquivos" className="btn-primary">
            📁 Ver arquivos
          </Link>
        }
      />

      {/* Alertas */}
      {carregado && pendentes > 0 && (
        <div className="rounded-lg bg-red-50 border border-red-300 p-4 mb-3 flex items-center justify-between gap-4">
          <div className="text-sm text-red-800">
            <span className="font-semibold">
              ⚠️ {pendentes} produto(s) sem supervisor.
            </span>{" "}
            Atribua um supervisor a todos os produtos.
          </div>
          <Link href="/produtos" className="btn-ghost whitespace-nowrap">
            Resolver
          </Link>
        </div>
      )}
      {carregado && comProblema > 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-300 p-4 mb-3 flex items-center justify-between gap-4">
          <div className="text-sm text-amber-800">
            <span className="font-semibold">
              {comProblema} arquivo(s) com conferência reprovada.
            </span>{" "}
            A leitura pode estar incorreta.
          </div>
          <Link href="/arquivos" className="btn-ghost whitespace-nowrap">
            Revisar
          </Link>
        </div>
      )}

      {/* Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-5">
        <StatCard rotulo="Arquivos lidos" valor={relatorios.length} />
        <StatCard rotulo="Total produzido" valor={totalProduzido} />
        <StatCard rotulo="Produtos" valor={produtosConhecidos.length} />
        <StatCard rotulo="Supervisores" valor={supervisores.length} />
      </div>

      <div>
        {/* Resumo por supervisor */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-800 text-lg">Por supervisor</h2>
            <Link
              href="/relatorios"
              className="text-sm text-brand-600 hover:underline"
            >
              Ver análises →
            </Link>
          </div>
          {carregado && supervisores.length === 0 ? (
            <EmptyState
              icone="👤"
              titulo="Sem supervisores"
              descricao="Cadastre supervisores e atribua os produtos."
              acao={
                <Link href="/supervisores" className="btn-primary">
                  Cadastrar
                </Link>
              }
            />
          ) : (
            <div className="space-y-2">
              {supervisores.map((s) => {
                const total = produtosConhecidos
                  .filter((p) => mapa[p.cod] === s.id)
                  .reduce((acc, p) => acc + p.totalAcumulado, 0);
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between"
                  >
                    <SupervisorBadge supervisor={s} />
                    <span className="text-sm font-semibold tabular-nums text-slate-700">
                      {formatNumero(total)}
                    </span>
                  </div>
                );
              })}
              {pendentes > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <SupervisorBadge supervisor={null} />
                  <span className="text-sm font-semibold tabular-nums text-red-600">
                    {formatNumero(
                      produtosSemSupervisor.reduce(
                        (a, p) => a + p.totalAcumulado,
                        0
                      )
                    )}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
