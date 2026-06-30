"use client";

// Componentes de UI reutilizáveis e sem estado (apresentação pura):
// StatCard, EmptyState e Alerta.

import { formatNumero } from "@/lib/format";

export function StatCard({
  rotulo,
  valor,
  cor = "text-slate-900",
  hint,
  destaque = false,
}: {
  rotulo: string;
  valor: string | number;
  cor?: string;
  hint?: string;
  destaque?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 ${destaque ? "border-slate-900 bg-slate-900" : "border-slate-200 bg-white"}`}>
      <div className={`text-xs uppercase tracking-widest font-semibold mb-2 ${destaque ? "text-slate-400" : "text-slate-400"}`}>
        {rotulo}
      </div>
      <div className={`text-3xl font-bold tabular-nums ${destaque ? "text-white" : cor}`}>
        {typeof valor === "number" ? formatNumero(valor) : valor}
      </div>
      {hint && <div className={`text-xs mt-1 ${destaque ? "text-slate-500" : "text-slate-400"}`}>{hint}</div>}
    </div>
  );
}

export function EmptyState({
  icone = "◯",
  titulo,
  descricao,
  acao,
}: {
  icone?: string;
  titulo: string;
  descricao?: string;
  acao?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
      <div className="text-4xl mb-3 select-none text-slate-200">{icone}</div>
      <div className="text-base font-semibold text-slate-700">{titulo}</div>
      {descricao && (
        <div className="text-sm text-slate-400 mt-1 max-w-md mx-auto">{descricao}</div>
      )}
      {acao && <div className="mt-5">{acao}</div>}
    </div>
  );
}

export function Alerta({
  tipo,
  children,
  acao,
}: {
  tipo: "erro" | "aviso" | "ok" | "info";
  children: React.ReactNode;
  acao?: React.ReactNode;
}) {
  const estilos = {
    erro:  "border-red-400   bg-red-50/70   text-red-900",
    aviso: "border-amber-400 bg-amber-50/70 text-amber-900",
    ok:    "border-emerald-400 bg-emerald-50/70 text-emerald-900",
    info:  "border-blue-400  bg-blue-50/70  text-blue-900",
  };
  return (
    <div className={`border-l-4 rounded-r-lg pl-4 pr-4 py-3 text-sm flex items-center justify-between gap-4 ${estilos[tipo]}`}>
      <div>{children}</div>
      {acao && <div className="shrink-0">{acao}</div>}
    </div>
  );
}
