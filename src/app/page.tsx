"use client";

// Tela Início (`/`): visão geral — KPIs, alertas de pendência/conferência e
// produção por supervisor (incluindo a linha "Sem supervisor").

import Link from "next/link";
import { useStore } from "@/components/Store";
import { StatCard, Alerta } from "@/components/ui";
import { formatNumero } from "@/lib/format";

export default function HomePage() {
  const { relatorios, produtosConhecidos, produtosSemSupervisor, supervisores, mapa, carregado } = useStore();

  const totalProduzido = produtosConhecidos.reduce((s, p) => s + p.totalAcumulado, 0);
  const pendentes   = produtosSemSupervisor.length;
  const comProblema = relatorios.filter((r) => !r.conferido).length;
  const totalSup    = supervisores.length;

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Início</h1>
          <p className="text-sm text-slate-500 mt-0.5">Visão geral da produção.</p>
        </div>
        <Link href="/relatorios"
          className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-slate-900 text-white hover:bg-slate-700 transition-colors shadow-sm">
          Ver relatórios →
        </Link>
      </div>

      {/* Alertas */}
      <div className="space-y-2 mb-5">
        {carregado && pendentes > 0 && (
          <Alerta tipo="erro"
            acao={<Link href="/produtos" className="btn-ghost whitespace-nowrap text-sm">Resolver</Link>}>
            <strong>{pendentes} produto{pendentes > 1 ? "s" : ""} sem supervisor.</strong>{" "}
            Atribua um supervisor a todos os produtos para que os relatórios fiquem completos.
          </Alerta>
        )}
        {carregado && comProblema > 0 && (
          <Alerta tipo="aviso"
            acao={<Link href="/arquivos" className="btn-ghost whitespace-nowrap text-sm">Revisar</Link>}>
            <strong>{comProblema} arquivo{comProblema > 1 ? "s" : ""} com conferência reprovada.</strong>{" "}
            A leitura pode estar incorreta.
          </Alerta>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard rotulo="Total produzido" valor={totalProduzido} destaque />
        <StatCard rotulo="Arquivos lidos"  valor={relatorios.length} />
        <StatCard rotulo="Produtos"        valor={produtosConhecidos.length} />
        <StatCard rotulo="Supervisores"    valor={totalSup} />
      </div>

      {/* Por supervisor */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Por supervisor</h2>
          <Link href="/relatorios" className="text-xs text-brand-600 hover:underline font-medium">
            Ver análise completa →
          </Link>
        </div>

        {carregado && supervisores.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-slate-300 text-3xl mb-2 select-none">◯</div>
            <div className="font-semibold text-slate-600 text-sm">Sem supervisores cadastrados</div>
            <p className="text-xs text-slate-400 mt-1">Cadastre supervisores e atribua os produtos.</p>
            <Link href="/supervisores" className="btn-primary mt-4 text-sm">Cadastrar supervisor</Link>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="px-5 py-2.5 text-left text-xs uppercase tracking-wider text-slate-400 font-semibold">Supervisor</th>
                <th className="px-5 py-2.5 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-40">Total produzido</th>
                <th className="px-5 py-2.5 text-right text-xs uppercase tracking-wider text-slate-400 font-semibold w-32">Produtos</th>
              </tr>
            </thead>
            <tbody>
              {supervisores.map((s) => {
                const total = produtosConhecidos
                  .filter((p) => mapa[p.cod] === s.id)
                  .reduce((acc, p) => acc + p.totalAcumulado, 0);
                const qtd = Object.values(mapa).filter((x) => x === s.id).length;
                return (
                  <tr key={s.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.cor }} />
                        <span className="font-medium text-slate-800">{s.nome}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums font-bold text-slate-900">{formatNumero(total)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-500">{qtd}</td>
                  </tr>
                );
              })}
              {pendentes > 0 && (
                <tr className="border-t-2 border-slate-200 bg-red-50/40">
                  <td className="px-5 py-3">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-400 shrink-0" />
                      <span className="font-medium text-red-700">Sem supervisor</span>
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums font-bold text-red-700">
                    {formatNumero(produtosSemSupervisor.reduce((a, p) => a + p.totalAcumulado, 0))}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums text-red-600">{pendentes}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
