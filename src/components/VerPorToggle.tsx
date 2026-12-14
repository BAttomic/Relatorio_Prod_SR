"use client";

// Seletor "Ver por: Supervisor | Grupo" dos Relatórios e da Apresentação.
// A escolha fica no Store (e no navegador), então vale para as duas telas.

import { useStore } from "./Store";
import type { VerPor } from "@/lib/types";

const OPCOES: { id: VerPor; label: string }[] = [
  { id: "supervisor", label: "Supervisor" },
  { id: "grupo", label: "Grupo" },
];

export function VerPorToggle({ escuro = false }: { escuro?: boolean }) {
  const { verPor, setVerPor } = useStore();
  return (
    <div className="inline-flex items-center gap-2">
      <span className={`text-xs uppercase tracking-wider font-semibold ${escuro ? "text-slate-500" : "text-slate-400"}`}>Ver por</span>
      <div className={`inline-flex rounded-lg p-0.5 ${escuro ? "bg-white/5 border border-white/10" : "bg-slate-100 border border-slate-200"}`}>
        {OPCOES.map(({ id, label }) => {
          const ativo = verPor === id;
          return (
            <button key={id} onClick={() => setVerPor(id)} aria-pressed={ativo}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                ativo
                  ? escuro ? "bg-white/15 text-white" : "bg-white text-slate-900 shadow-sm"
                  : escuro ? "text-slate-400 hover:text-white" : "text-slate-500 hover:text-slate-900"
              }`}>
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
