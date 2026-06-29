// POST /api/upload  – recebe PDFs via multipart/form-data e salva na pasta
// DELETE /api/upload – remove um PDF da pasta pelo campo "nome"
import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getRelatoriosDir } from "@/lib/server/relatoriosDir";
import { parsePdfNode } from "@/lib/server/parsePdfNode";
import { ehPeriodoConsolidado } from "@/lib/competencia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const dir = getRelatoriosDir();
  fs.mkdirSync(dir, { recursive: true });

  const form = await req.formData();
  const arquivos = form.getAll("arquivos") as File[];

  const salvos: string[] = [];
  const erros: string[] = [];

  for (const arq of arquivos) {
    if (!arq.name.toLowerCase().endsWith(".pdf")) {
      erros.push(`${arq.name}: não é um PDF`);
      continue;
    }
    const nomeSeguro = path.basename(arq.name);
    if (fs.existsSync(path.join(dir, nomeSeguro))) {
      erros.push(`${nomeSeguro}: já existe no servidor (remova antes de substituir)`);
      continue;
    }
    try {
      const bytes = await arq.arrayBuffer();
      const buf = Buffer.from(bytes);
      // Rejeita mapas consolidados (anuais/multi-mês): só relatórios mensais
      // são aceitos. Se o período não for legível, deixa passar — a tela de
      // dados sinaliza o problema.
      try {
        const r = await parsePdfNode(buf);
        if (ehPeriodoConsolidado(r.periodoDe, r.periodoAte)) {
          erros.push(
            `${nomeSeguro}: relatório consolidado (${r.periodoDe} a ${r.periodoAte}) — apenas mapas mensais são aceitos`
          );
          continue;
        }
      } catch {
        // ignora falha de parsing aqui; salva e deixa a conferência adiante
      }
      fs.writeFileSync(path.join(dir, nomeSeguro), buf);
      salvos.push(nomeSeguro);
    } catch (e: any) {
      erros.push(`${arq.name}: ${e?.message ?? String(e)}`);
    }
  }

  return NextResponse.json({ salvos, erros });
}

export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const nome: unknown = body?.nome;

  if (!nome || typeof nome !== "string" || !nome.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ ok: false, erro: "Nome inválido" }, { status: 400 });
  }

  // path.basename evita path traversal (ex: "../../etc/passwd")
  const nomeSeguro = path.basename(nome);
  if (nomeSeguro !== nome) {
    return NextResponse.json({ ok: false, erro: "Nome inválido" }, { status: 400 });
  }

  const destino = path.join(getRelatoriosDir(), nomeSeguro);
  try {
    fs.unlinkSync(destino);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, erro: e?.message ?? String(e) },
      { status: 500 }
    );
  }
}
