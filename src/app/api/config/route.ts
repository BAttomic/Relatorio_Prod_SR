// GET  /api/config  -> lê ./dados/config.json (supervisores + mapa)
// POST /api/config  -> grava ./dados/config.json
import { NextResponse } from "next/server";
import { lerConfig, gravarConfig, type ConfigApp } from "@/lib/server/configFile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(lerConfig());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ConfigApp;
    gravarConfig({
      supervisores: body.supervisores ?? [],
      mapa: body.mapa ?? {},
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, erro: e?.message ?? String(e) },
      { status: 400 }
    );
  }
}
