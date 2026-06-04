"use client";

import { useRef, useState } from "react";
import { useStore } from "@/components/Store";
import { PageHeader, StatCard, EmptyState } from "@/components/ui";
import { formatNumero } from "@/lib/format";
import type { RelatorioImportado } from "@/lib/types";

export default function ArquivosPage() {
  const { relatorios, recarregarDados, carregado } = useStore();
  const [atualizando, setAtualizando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msgEnvio, setMsgEnvio] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function atualizar() {
    setAtualizando(true);
    try {
      await recarregarDados();
    } finally {
      setAtualizando(false);
    }
  }

  async function enviarArquivos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setEnviando(true);
    setMsgEnvio(null);
    try {
      const form = new FormData();
      for (const f of Array.from(files)) form.append("arquivos", f);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const json = await res.json();
      const salvos: string[] = json.salvos ?? [];
      const erros: string[] = json.erros ?? [];
      if (salvos.length > 0 && erros.length > 0) {
        setMsgEnvio({
          tipo: "erro",
          texto: `${salvos.length} enviado(s) com sucesso. Não enviado(s):\n${erros.join("\n")}`,
        });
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
      const res = await fetch("/api/upload", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome }),
      });
      const json = await res.json();
      if (!json.ok) {
        alert("Erro ao remover: " + (json.erro ?? ""));
      } else {
        await recarregarDados();
      }
    } catch (e: any) {
      alert("Erro ao remover: " + (e?.message ?? e));
    }
  }

  const totalGeral = relatorios.reduce((s, r) => s + r.totalCalculado, 0);

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf"
        multiple
        className="hidden"
        onChange={(e) => enviarArquivos(e.target.files)}
      />

      <PageHeader
        titulo="Arquivos (fonte de dados)"
        subtitulo="Envie os PDFs de produção. Cada um é conferido pelo total impresso e pelo nome do arquivo."
        acoes={
          <>
            <button
              className="btn-ghost"
              onClick={() => inputRef.current?.click()}
              disabled={enviando}
            >
              📤 {enviando ? "Enviando…" : "Enviar PDF(s)"}
            </button>
            <button
              className="btn-primary"
              onClick={atualizar}
              disabled={atualizando}
            >
              🔄 {atualizando ? "Atualizando…" : "Atualizar"}
            </button>
          </>
        }
      />

      {msgEnvio && (
        <div
          className={`rounded-xl border p-4 mb-5 text-base ${
            msgEnvio.tipo === "ok"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {msgEnvio.tipo === "ok" ? "✅ " : "❌ "}
          {msgEnvio.texto}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <StatCard rotulo="Arquivos" valor={relatorios.length} />
        <StatCard rotulo="Total produzido (geral)" valor={totalGeral} />
        <StatCard
          rotulo="Com problema"
          valor={relatorios.filter((r) => !r.conferido).length}
          cor={
            relatorios.some((r) => !r.conferido) ? "text-red-600" : "text-green-600"
          }
        />
      </div>

      {carregado && relatorios.length === 0 ? (
        <EmptyState
          icone="📁"
          titulo="Nenhum PDF enviado"
          descricao='Use o botão "Enviar PDF(s)" para adicionar relatórios de produção.'
        />
      ) : (
        <div className="space-y-3">
          {relatorios.map((r) => (
            <CardArquivo key={r.id} r={r} onRemover={removerArquivo} />
          ))}
        </div>
      )}
    </div>
  );
}

function CardArquivo({
  r,
  onRemover,
}: {
  r: RelatorioImportado;
  onRemover: (nome: string) => void;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-semibold text-slate-800 truncate">
            📄 {r.nomeArquivo}
          </div>
          <div className="text-sm text-slate-500 mt-0.5">
            {r.periodoDe ? `${r.periodoDe} → ${r.periodoAte}` : "período não lido"}{" "}
            · {r.itens.length} produtos ·{" "}
            <span className="font-medium">{formatNumero(r.totalCalculado)}</span>{" "}
            un
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <Selo
            ok={r.conferido}
            okText="✓ Total confere"
            badText="✗ Total não confere"
          />
          {r.nomeConferido !== undefined && (
            <Selo
              ok={r.nomeConferido}
              okText="✓ Nome confere"
              badText="✗ Nome diverge"
            />
          )}
          <button
            onClick={() => onRemover(r.nomeArquivo)}
            className="text-xs px-2 py-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors mt-1"
            title="Remover arquivo do servidor"
          >
            🗑 remover
          </button>
        </div>
      </div>

      {r.avisos && r.avisos.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 space-y-1">
          {r.avisos.map((a, i) => (
            <div key={i}>• {a}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function Selo({
  ok,
  okText,
  badText,
}: {
  ok: boolean;
  okText: string;
  badText: string;
}) {
  return (
    <span
      className={`text-xs px-2 py-1 rounded-full font-medium whitespace-nowrap ${
        ok ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
      }`}
    >
      {ok ? okText : badText}
    </span>
  );
}
