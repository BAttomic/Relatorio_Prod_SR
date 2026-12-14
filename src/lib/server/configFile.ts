// Persistência das configurações em ARQUIVO local (config.json).
// Guarda supervisores e o mapa produto->supervisor, para não reconfigurar a
// cada vez que abrir e funcionar em qualquer navegador.
//
// Local: ./dados/config.json (ou a pasta indicada por CONFIG_DIR).
import fs from "node:fs";
import path from "node:path";
import type { Grupo, MapaFamilias, MapaGrupos, MapaSupervisores, Supervisor } from "@/lib/types";

export interface ConfigApp {
  supervisores: Supervisor[];
  mapa: MapaSupervisores;
  /** Grupos de produtos (independentes dos supervisores). */
  grupos?: Grupo[];
  /** Mapa COD -> id do grupo. */
  mapaGrupos?: MapaGrupos;
  /** Cadastro de famílias por produto (read-only no app; vem do gerador). */
  familias?: MapaFamilias;
}

const PADRAO: ConfigApp = { supervisores: [], mapa: {}, grupos: [], mapaGrupos: {} };

const ehObjeto = (v: unknown): v is Record<string, string> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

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
    const supervisores: Supervisor[] = Array.isArray(obj.supervisores) ? obj.supervisores : [];
    const mapa: MapaSupervisores = ehObjeto(obj.mapa) ? obj.mapa : {};
    // Migração: config de antes dos grupos (sem a chave "grupos") — os supervisores
    // vinham sendo usados como grupos, então os grupos nascem como cópia deles
    // (mesmos ids, nomes, cores e produtos). Vale até a primeira gravação.
    const semGrupos = !Array.isArray(obj.grupos);
    return {
      supervisores,
      mapa,
      grupos: semGrupos ? supervisores.map((s) => ({ ...s })) : obj.grupos,
      mapaGrupos: semGrupos ? { ...mapa } : ehObjeto(obj.mapaGrupos) ? obj.mapaGrupos : {},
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
  // O app grava supervisores, grupos e os dois mapas. O que não vier no cfg é
  // preservado do arquivo atual: as famílias (cadastro do gerador) e, se uma aba
  // antiga do navegador mandar só supervisores + mapa, os grupos.
  const atual = lerConfig();
  const familias =
    cfg.familias && typeof cfg.familias === "object"
      ? cfg.familias
      : atual.familias;
  const limpo: ConfigApp = {
    supervisores: Array.isArray(cfg.supervisores) ? cfg.supervisores : [],
    mapa: ehObjeto(cfg.mapa) ? cfg.mapa : {},
    grupos: Array.isArray(cfg.grupos) ? cfg.grupos : atual.grupos ?? [],
    mapaGrupos: ehObjeto(cfg.mapaGrupos) ? cfg.mapaGrupos : atual.mapaGrupos ?? {},
  };
  if (familias && Object.keys(familias).length > 0) limpo.familias = familias;
  fs.writeFileSync(getConfigPath(), JSON.stringify(limpo, null, 2), "utf-8");
}
