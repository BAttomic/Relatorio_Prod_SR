"use client";

import { formatNumero } from "@/lib/format";
import type { Supervisor } from "@/lib/types";

export function PageHeader({
  titulo,
  subtitulo,
  acoes,
}: {
  titulo: string;
  subtitulo?: string;
  acoes?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-800">{titulo}</h1>
        {subtitulo && (
          <p className="text-base text-slate-500 mt-1">{subtitulo}</p>
        )}
      </div>
      {acoes && <div className="flex items-center gap-2">{acoes}</div>}
    </div>
  );
}

export function StatCard({
  rotulo,
  valor,
  cor = "text-slate-800",
  hint,
}: {
  rotulo: string;
  valor: string | number;
  cor?: string;
  hint?: string;
}) {
  return (
    <div className="card p-5">
      <div className="text-sm font-medium uppercase tracking-wide text-slate-400">
        {rotulo}
      </div>
      <div className={`text-3xl font-bold mt-1 ${cor}`}>
        {typeof valor === "number" ? formatNumero(valor) : valor}
      </div>
      {hint && <div className="text-sm text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}

export function SupervisorBadge({
  supervisor,
}: {
  supervisor: Supervisor | null;
}) {
  if (!supervisor) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 text-red-700 text-sm font-medium px-3 py-1">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
        Sem supervisor
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-700 text-sm font-medium px-3 py-1">
      <span
        className="w-2.5 h-2.5 rounded-full"
        style={{ backgroundColor: supervisor.cor }}
      />
      {supervisor.nome}
    </span>
  );
}

export function EmptyState({
  icone = "📭",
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
    <div className="card p-10 text-center">
      <div className="text-5xl mb-3">{icone}</div>
      <div className="text-xl font-semibold text-slate-700">{titulo}</div>
      {descricao && (
        <div className="text-base text-slate-500 mt-1 max-w-md mx-auto">
          {descricao}
        </div>
      )}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}
