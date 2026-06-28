// GET /api/arquivo?nome=ARQUIVO.pdf
// Serve (para download) um PDF que está na pasta de relatórios.
import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getRelatoriosDir } from "@/lib/server/relatoriosDir";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const nome = req.nextUrl.searchParams.get("nome") ?? "";

  // path.basename evita path traversal (ex.: "../../etc/passwd").
  const nomeSeguro = path.basename(nome);
  if (!nomeSeguro || nomeSeguro !== nome || !nomeSeguro.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ erro: "Nome inválido" }, { status: 400 });
  }

  const destino = path.join(getRelatoriosDir(), nomeSeguro);
  if (!fs.existsSync(destino)) {
    return NextResponse.json({ erro: "Arquivo não encontrado" }, { status: 404 });
  }

  const data = fs.readFileSync(destino);
  return new NextResponse(data, {
    headers: {
      "Content-Type": "application/pdf",
      // filename* (UTF-8) lida bem com acentos no nome (ex.: "PRODUÇÃO MAI 26.pdf").
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nomeSeguro)}`,
      "Content-Length": String(data.length),
      "Cache-Control": "no-store",
    },
  });
}
