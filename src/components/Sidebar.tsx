"use client";

// Navegação lateral fixa (oculta na impressão). Destaca a rota ativa e mostra,
// em badge/rodapé, a contagem de produtos sem supervisor e o estado de gravação.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "./Store";
import { SaoRomaoLogo } from "./SaoRomaoLogo";

const IcoHome    = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>;
const IcoFolder  = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
const IcoBox     = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>;
const IcoUser    = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
const IcoChart   = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>;
const IcoPlay    = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><polygon points="10 8 15 10.5 10 13" fill="currentColor" stroke="none"/></svg>;
const IcoWarn    = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>;

const NAV = [
  { href: "/",            label: "Início",         Icon: IcoHome   },
  { href: "/arquivos",    label: "Arquivos",        Icon: IcoFolder },
  { href: "/produtos",    label: "Produtos",        Icon: IcoBox    },
  { href: "/supervisores",label: "Supervisores",    Icon: IcoUser   },
  { href: "/relatorios",  label: "Relatórios",      Icon: IcoChart  },
  { href: "/apresentacao",label: "Apresentação",    Icon: IcoPlay   },
];

export function Sidebar() {
  const pathname = usePathname();
  const { produtosSemSupervisor, carregado, salvando, erroSalvamento } = useStore();
  const pendentes = produtosSemSupervisor.length;

  return (
    <aside className="no-print w-64 shrink-0 border-r border-slate-200 bg-white min-h-screen flex flex-col">
      <div className="px-5 py-5 border-b border-slate-100">
        <SaoRomaoLogo className="w-full max-w-[190px] mx-auto" />
        <div className="text-center text-xs text-slate-400 mt-2 font-medium uppercase tracking-wider">
          Relatórios de Produção
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-0.5">
        {NAV.map(({ href, label, Icon }) => {
          const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link key={href} href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                ativo
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}>
              <Icon />
              <span className="flex-1">{label}</span>
              {href === "/produtos" && carregado && pendentes > 0 && (
                <span className="rounded-full bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 min-w-[20px] text-center">
                  {pendentes}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {carregado && pendentes > 0 && (
        <div className="mx-3 mb-3 rounded-lg border-l-4 border-red-400 bg-red-50 pl-3 pr-3 py-2.5 text-xs text-red-800">
          <div className="flex items-center gap-1.5 font-semibold mb-0.5">
            <IcoWarn /> {pendentes} produto{pendentes > 1 ? "s" : ""} sem supervisor
          </div>
          <Link href="/produtos" className="underline font-medium">Atribuir agora →</Link>
        </div>
      )}

      {erroSalvamento && (
        <div className="mx-3 mb-2 rounded-lg border-l-4 border-red-400 bg-red-50 pl-3 pr-3 py-2 text-xs text-red-800">
          <div className="font-semibold mb-0.5">Falha ao salvar</div>
          <div className="break-all">{erroSalvamento}</div>
        </div>
      )}

      <div className="p-3 text-[11px] text-slate-400 border-t border-slate-100 flex items-center justify-between">
        <span>Ferramentas São Romão</span>
        {salvando && <span className="text-brand-500 font-medium">salvando…</span>}
      </div>
    </aside>
  );
}
