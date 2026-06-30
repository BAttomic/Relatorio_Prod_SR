// Persistência das configurações em ARQUIVO local (config.json).
// Guarda supervisores e o mapa produto->supervisor, para não reconfigurar a
// cada vez que abrir e funcionar em qualquer navegador.
//
// Local: ./dados/config.json (ou a pasta indicada por CONFIG_DIR).
import fs from "node:fs";
import path from "node:path";
import type { MapaFamilias, MapaSupervisores, Supervisor } from "@/lib/types";

export interface ConfigApp {
  supervisores: Supervisor[];
  mapa: MapaSupervisores;
  /** Cadastro de famílias por produto (read-only no app; vem do gerador). */
  familias?: MapaFamilias;
}

const PADRAO: ConfigApp = { supervisores: [], mapa: {} };

export function getConfigDir(): string {
  return process.env.CONFIG_DIR
    ? path.resolve(process.env.CONFIG_DIR)
    : path.resolve(process.cwd(), "dados");
}

function getConfigPath(): string {
  return path.join(getConfigDir(), "config.json");
}

export function lerConfig(): ConfigApp {
  try {
    const raw = fs.readFileSync(getConfigPath(), "utf-8");
    const obj = JSON.parse(raw);
    return {
      supervisores: Array.isArray(obj.supervisores) ? obj.supervisores : [],
      mapa: obj.mapa && typeof obj.mapa === "object" ? obj.mapa : {},
      familias:
        obj.familias && typeof obj.familias === "object"
          ? obj.familias
          : undefined,
    };
  } catch {
    return { ...PADRAO };
  }
}

export function gravarConfig(cfg: ConfigApp): void {
  const dir = getConfigDir();
  fs.mkdirSync(dir, { recursive: true });
  // O app só grava supervisores + mapa. As famílias são dado de cadastro
  // (do gerador) e são preservadas do arquivo atual quando não vierem no cfg.
  const familias =
    cfg.familias && typeof cfg.familias === "object"
      ? cfg.familias
      : lerConfig().familias;
  const limpo: ConfigApp = {
    supervisores: Array.isArray(cfg.supervisores) ? cfg.supervisores : [],
    mapa: cfg.mapa && typeof cfg.mapa === "object" ? cfg.mapa : {},
  };
  if (familias && Object.keys(familias).length > 0) limpo.familias = familias;
  fs.writeFileSync(getConfigPath(), JSON.stringify(limpo, null, 2), "utf-8");
}
