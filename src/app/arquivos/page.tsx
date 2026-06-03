"use client";

import { useState } from "react";
import { useStore } from "@/components/Store";
import { PageHeader, StatCard, EmptyState } from "@/components/ui";
import { formatNumero } from "@/lib/format";
import type { RelatorioImportado } from "@/lib/types";

export default function ArquivosPage() {
  const { relatorios, dir, pastaExiste, recarregarDados, carregado } =
    useStore();
  const [atualizando, setAtualizando] = useState(false);
  const [abrindo, setAbrindo] = useState(false);

  async function atualizar() {
    setAtualizando(true);
    try {
      await recarregarDados();
    } finally {
      setAtualizando(false);
    }
  }

  async function abrirPasta() {
    setAbrindo(true);
    try {
      const res = await fetch("/api/abrir-pasta", { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        alert("Não foi possível abrir a pasta: " + (json.erro ?? ""));
      }
    } catch (e: any) {
      alert("Não foi possível abrir a pasta: " + (e?.message ?? e));
    } finally {
      setAbrindo(false);
    }
  }

  const totalGeral = relatorios.reduce((s, r) => s + r.totalCalculado, 0);

  return (
    <div>
      <PageHeader
        titulo="Arquivos (fonte de dados)"
        subtitulo="Os PDFs desta pasta são lidos automaticamente. Cada leitura é conferida pelo total impresso e pelo nome do arquivo."
        acoes={
          <>
            <button className="btn-ghost" onClick={abrirPasta} disabled={abrindo}>
              📂 {abrindo ? "Abrindo…" : "Abrir pasta"}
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

      {/* Caminho da pasta */}
      <div className="card p-4 mb-5">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-400 mb-1">
          Pasta lida
        </div>
        <div className="font-mono text-sm text-slate-700 break-all">
          {dir || "—"}
        </div>
        {!pastaExiste && carregado && (
          <div className="mt-2 text-sm text-amber-700">
            ⚠️ A pasta não existe. Clique em{" "}
            <button onClick={abrirPasta} className="underline font-medium">
              Abrir pasta
            </button>{" "}
            para criá-la e abri-la, depois coloque os PDFs (
            <span className="font-mono">PRODUÇÃO &lt;mês&gt; &lt;ano&gt;.pdf</span>)
            e clique em Atualizar.
          </div>
        )}
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <StatCard rotulo="Arquivos" valor={relatorios.length} />
        <StatCard rotulo="Total produzido (geral)" valor={totalGeral} />
        <StatCard
          rotulo="Com problema"
          valor={relatorios.filter((r) => !r.conferido).length}
          cor={
            relatorios.some((r) => !r.conferido)
              ? "text-red-600"
              : "text-green-600"
          }
        />
      </div>

      {carregado && relatorios.length === 0 ? (
        <EmptyState
          icone="📁"
          titulo="Nenhum PDF na pasta"
          descricao="Coloque os relatórios na pasta acima e clique em Atualizar."
        />
      ) : (
        <div className="space-y-3">
          {relatorios.map((r) => (
            <CardArquivo key={r.id} r={r} />
          ))}
        </div>
      )}
    </div>
  );
}

function CardArquivo({ r }: { r: RelatorioImportado }) {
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
