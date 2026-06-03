// POST /api/abrir-pasta
// Abre a pasta de relatórios no gerenciador de arquivos do sistema
// (Explorer no Windows). Cria a pasta se ainda não existir.
import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { getRelatoriosDir } from "@/lib/server/relatoriosDir";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const dir = getRelatoriosDir();
  try {
    fs.mkdirSync(dir, { recursive: true });

    if (process.platform === "win32") {
      // explorer costuma retornar código 1 mesmo com sucesso — ignoramos.
      spawn("explorer.exe", [dir], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [dir], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [dir], { detached: true, stdio: "ignore" }).unref();
    }

    return NextResponse.json({ ok: true, dir });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, dir, erro: e?.message ?? String(e) },
      { status: 500 }
    );
  }
}
