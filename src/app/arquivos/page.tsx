"use client";

// Tela Arquivos (`/arquivos`): lista os PDFs da pasta-fonte com as duas
// conferências (total e nome×período), e permite enviar, baixar e remover PDFs.

import { useRef, useState } from "react";
import { useStore } from "@/components/Store";
import { StatCard, Alerta } from "@/components/ui";
import { formatNumero } from "@/lib/format";
import type { RelatorioImportado } from "@/lib/types";

const IcoUpload  = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>;
const IcoRefresh = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>;
const IcoTrash   = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>;
const IcoFile    = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>;
const IcoDownload= () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;

export default function ArquivosPage() {
  const { relatorios, recarregarDados, carregado } = useStore();
  const [atualizando, setAtualizando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msgEnvio, setMsgEnvio] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function atualizar() {
    setAtualizando(true);
    try { await recarregarDados(); } finally { setAtualizando(false); }
  }

  async function enviarArquivos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setEnviando(true);
    setMsgEnvio(null);
    try {
      const form = new FormData();
      for (const f of Array.from(files)) form.append("arquivos", f);
      const res  = await fetch("/api/upload", { method: "POST", body: form });
      const json = await res.json();
      const salvos: string[] = json.salvos ?? [];
      const erros: string[]  = json.erros  ?? [];
      if (salvos.length > 0 && erros.length > 0) {
        setMsgEnvio({ tipo: "erro", texto: `${salvos.length} enviado(s). Não enviado(s): ${erros.join(", ")}` });
      } else if (erros.length > 0) {
        setMsgEnvio({ tipo: "erro", texto: erros.join("\n") });
      } else {
        setMsgEnvio({ tipo: "ok", texto: `${salvos.length} arquivo(s) enviado(s) com sucesso.` });
      }
      await recarregarDados();
    } catch (e: any) {
      setMsgEnvio({ tipo: "erro", texto: e?.message ?? String(e) });
    } finally {
      setEnviando(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removerArquivo(nome: string) {
    if (!confirm(`Remover "${nome}" do servidor?`)) return;
    try {
      const res  = await fetch("/api/upload", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome }) });
      const json = await res.json();
      if (!json.ok) alert("Erro ao remover: " + (json.erro ?? ""));
      else await recarregarDados();
    } catch (e: any) {
      alert("Erro ao remover: " + (e?.message ?? e));
    }
  }

  const totalGeral   = relatorios.reduce((s, r) => s + r.totalCalculado, 0);
  const comProblema  = relatorios.filter((r) => !r.conferido).length;

  return (
    <div>
      <input ref={inputRef} type="file" accept=".pdf" multiple className="hidden"
        onChange={(e) => enviarArquivos(e.target.files)} />

      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Arquivos</h1>
          <p className="text-sm text-slate-500 mt-0.5">Envie os PDFs de produção. Cada um é conferido pelo total impresso e pelo nome do arquivo.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={atualizar} disabled={atualizando}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-50">
            <IcoRefresh /> {atualizando ? "Atualizando…" : "Atualizar"}
          </button>
          <button onClick={() => inputRef.current?.click()} disabled={enviando}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-slate-900 text-white hover:bg-slate-700 transition-colors shadow-sm disabled:opacity-50">
            <IcoUpload /> {enviando ? "Enviando…" : "Enviar PDF(s)"}
          </button>
        </div>
      </div>

      {msgEnvio && (
        <div className="mb-5">
          <Alerta tipo={msgEnvio.tipo === "ok" ? "ok" : "erro"}>
            {msgEnvio.texto}
          </Alerta>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <StatCard rotulo="Total produzido" valor={totalGeral} destaque />
        <StatCard rotulo="Arquivos"        valor={relatorios.length} />
        <StatCard rotulo="Com problema"    valor={comProblema}
          cor={comProblema > 0 ? "text-red-600" : "text-emerald-600"} />
      </div>

      {carregado && relatorios.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
          <div className="text-3xl text-slate-200 mb-3 select-none">◯</div>
          <div className="font-semibold text-slate-600">Nenhum PDF enviado</div>
          <p className="text-sm text-slate-400 mt-1">Use o botão "Enviar PDF(s)" para adicionar relatórios.</p>
          <button onClick={() => inputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium bg-slate-900 text-white hover:bg-slate-700 transition-colors">
            <IcoUpload /> Enviar PDF(s)
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {relatorios.map((r) => (
            <CardArquivo key={r.id} r={r} onRemover={removerArquivo} />
          ))}
        </div>
      )}
    </div>
  );
}

function CardArquivo({ r, onRemover }: { r: RelatorioImportado; onRemover: (nome: string) => void }) {
  const tudo_ok = r.conferido && r.nomeConferido !== false;
  return (
    <div className={`bg-white rounded-xl border shadow-sm overflow-hidden ${tudo_ok ? "border-slate-200" : "border-red-200"}`}>
      <div className="flex items-start justify-between gap-3 px-5 py-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`mt-0.5 rounded-lg p-2 ${tudo_ok ? "bg-slate-100 text-slate-500" : "bg-red-50 text-red-400"}`}>
            <IcoFile />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 truncate text-sm">{r.nomeArquivo}</div>
            <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap gap-x-3">
              {r.periodoDe
                ? <span>{r.periodoDe} → {r.periodoAte}</span>
                : <span className="text-red-500">período não lido</span>}
              <span>{r.itens.length} produtos</span>
              <span className="font-semibold text-slate-600">{formatNumero(r.totalCalculado)} un</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <Selo ok={r.conferido}           okText="Total confere"  badText="Total não confere" />
          {r.nomeConferido !== undefined && (
            <Selo ok={r.nomeConferido}     okText="Nome confere"   badText="Nome diverge" />
          )}
          <div className="flex items-center gap-1 mt-1">
            <a href={`/api/arquivo?nome=${encodeURIComponent(r.nomeArquivo)}`} download={r.nomeArquivo}
              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded text-slate-400 hover:text-brand-600 hover:bg-brand-50 transition-colors"
              title="Baixar PDF original">
              <IcoDownload /> baixar
            </a>
            <button onClick={() => onRemover(r.nomeArquivo)}
              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              title="Remover arquivo">
              <IcoTrash /> remover
            </button>
          </div>
        </div>
      </div>

      {r.avisos && r.avisos.length > 0 && (
        <div className="border-t border-amber-100 bg-amber-50/60 px-5 py-2.5 text-xs text-amber-800 space-y-0.5">
          {r.avisos.map((a, i) => <div key={i}>· {a}</div>)}
        </div>
      )}
    </div>
  );
}

function Selo({ ok, okText, badText }: { ok: boolean; okText: string; badText: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${
      ok ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-red-50 text-red-700 border border-red-200"
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
      {ok ? okText : badText}
    </span>
  );
}
