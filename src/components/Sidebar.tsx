"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "./Store";

const NAV = [
  { href: "/", label: "Início", icon: "🏠" },
  { href: "/arquivos", label: "Arquivos (fonte)", icon: "📁" },
  { href: "/produtos", label: "Produtos", icon: "📦" },
  { href: "/supervisores", label: "Supervisores", icon: "👤" },
  { href: "/relatorios", label: "Relatórios", icon: "📊" },
];

export function Sidebar() {
  const pathname = usePathname();
  const { produtosSemSupervisor, carregado, salvando } = useStore();
  const pendentes = produtosSemSupervisor.length;

  return (
    <aside className="no-print w-64 shrink-0 border-r border-slate-200 bg-white min-h-screen flex flex-col">
      <div className="px-5 py-5 border-b border-slate-200">
        <div className="text-lg font-bold text-slate-800 leading-tight">
          Relatórios de Produção
        </div>
        <div className="text-xs text-slate-400 mt-0.5">100% offline · local</div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {NAV.map((item) => {
          const ativo =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                ativo
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span className="text-base">{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.href === "/produtos" && carregado && pendentes > 0 && (
                <span className="rounded-full bg-red-100 text-red-700 text-xs font-semibold px-2 py-0.5">
                  {pendentes}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {carregado && pendentes > 0 && (
        <div className="m-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
          <div className="font-semibold mb-0.5">⚠️ Atenção</div>
          {pendentes} produto{pendentes > 1 ? "s" : ""} sem supervisor.{" "}
          <Link href="/produtos" className="underline font-medium">
            Atribuir agora
          </Link>
        </div>
      )}

      <div className="p-3 text-[11px] text-slate-400 border-t border-slate-200 flex items-center justify-between">
        <span>Config salva em disco</span>
        {salvando && <span className="text-brand-500">salvando…</span>}
      </div>
    </aside>
  );
}
