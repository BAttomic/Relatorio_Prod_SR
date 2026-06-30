"use client";

// ============================================================================
// Store global (React Context).
// - FONTE DE DADOS: pasta de relatórios, lida/parseada pelo servidor (/api/dados).
// - CONFIG (supervisores + mapa produto->supervisor): arquivo dados/config.json
//   via /api/config (GET/POST). Persiste no disco, não no navegador.
// ============================================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  MapaFamilias,
  MapaSupervisores,
  RelatorioImportado,
  Supervisor,
} from "@/lib/types";
import { CORES_PADRAO, gerarId } from "@/lib/format";

export interface ProdutoConhecido {
  cod: string;
  produto: string;
  totalAcumulado: number;
}

interface StoreCtx {
  carregado: boolean;
  salvando: boolean;
  erroSalvamento: string | null;
  dir: string;
  pastaExiste: boolean;

  supervisores: Supervisor[];
  mapa: MapaSupervisores;
  /** Mapa COD -> nome da família (cadastro read-only, vindo do config.json). */
  familias: MapaFamilias;
  relatorios: RelatorioImportado[];
  produtosConhecidos: ProdutoConhecido[];
  produtosSemSupervisor: ProdutoConhecido[];

  addSupervisor: (nome: string) => void;
  updateSupervisor: (id: string, dados: Partial<Supervisor>) => void;
  removeSupervisor: (id: string) => void;

  setSupervisorDoProduto: (cod: string, supervisorId: string | null) => void;
  setSupervisorEmLote: (cods: string[], supervisorId: string | null) => void;

  recarregarDados: () => Promise<void>;
  supervisorDoProduto: (cod: string) => Supervisor | null;
}

const Ctx = createContext<StoreCtx | null>(null);

function chaveData(periodoDe: string): number {
  const m = periodoDe.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return parseInt(m[3] + m[2] + m[1], 10);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [carregado, setCarregado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvamento, setErroSalvamento] = useState<string | null>(null);
  const [dir, setDir] = useState("");
  const [pastaExiste, setPastaExiste] = useState(false);

  const [supervisores, setSupervisores] = useState<Supervisor[]>([]);
  const [mapa, setMapa] = useState<MapaSupervisores>({});
  const [familias, setFamilias] = useState<MapaFamilias>({});
  const [relatorios, setRelatorios] = useState<RelatorioImportado[]>([]);

  async function recarregarDados() {
    const dados = await fetch("/api/dados").then((r) => r.json());
    setRelatorios(dados.relatorios ?? []);
    setDir(dados.dir ?? "");
    setPastaExiste(Boolean(dados.existe));
  }

  // Carga inicial: config + dados em paralelo.
  useEffect(() => {
    (async () => {
      try {
        const [cfg, dados] = await Promise.all([
          fetch("/api/config").then((r) => r.json()),
          fetch("/api/dados").then((r) => r.json()),
        ]);
        setSupervisores(cfg.supervisores ?? []);
        setMapa(cfg.mapa ?? {});
        setFamilias(cfg.familias ?? {});
        setRelatorios(dados.relatorios ?? []);
        setDir(dados.dir ?? "");
        setPastaExiste(Boolean(dados.existe));
      } finally {
        setCarregado(true);
      }
    })();
  }, []);

  // Persiste config no arquivo via API.
  const persistir = useCallback(
    async (sup: Supervisor[], mp: MapaSupervisores) => {
      setSalvando(true);
      setErroSalvamento(null);
      try {
        const res = await fetch("/api/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ supervisores: sup, mapa: mp }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.erro ?? "Erro desconhecido");
      } catch (e: any) {
        setErroSalvamento(e?.message ?? String(e));
      } finally {
        setSalvando(false);
      }
    },
    []
  );

  const addSupervisor = useCallback(
    (nome: string) => {
      const novo: Supervisor = {
        id: gerarId(),
        nome: nome.trim() || "Sem nome",
        cor: CORES_PADRAO[supervisores.length % CORES_PADRAO.length],
      };
      const next = [...supervisores, novo];
      setSupervisores(next);
      persistir(next, mapa);
    },
    [supervisores, mapa, persistir]
  );

  const updateSupervisor = useCallback(
    (id: string, dados: Partial<Supervisor>) => {
      const next = supervisores.map((s) =>
        s.id === id ? { ...s, ...dados } : s
      );
      setSupervisores(next);
      persistir(next, mapa);
    },
    [supervisores, mapa, persistir]
  );

  const removeSupervisor = useCallback(
    (id: string) => {
      const next = supervisores.filter((s) => s.id !== id);
      const nextMapa: MapaSupervisores = {};
      for (const [cod, sid] of Object.entries(mapa)) {
        if (sid !== id) nextMapa[cod] = sid;
      }
      setSupervisores(next);
      setMapa(nextMapa);
      persistir(next, nextMapa);
    },
    [supervisores, mapa, persistir]
  );

  const setSupervisorDoProduto = useCallback(
    (cod: string, supervisorId: string | null) => {
      const next = { ...mapa };
      if (supervisorId) next[cod] = supervisorId;
      else delete next[cod];
      setMapa(next);
      persistir(supervisores, next);
    },
    [supervisores, mapa, persistir]
  );

  const setSupervisorEmLote = useCallback(
    (cods: string[], supervisorId: string | null) => {
      const next = { ...mapa };
      for (const cod of cods) {
        if (supervisorId) next[cod] = supervisorId;
        else delete next[cod];
      }
      setMapa(next);
      persistir(supervisores, next);
    },
    [supervisores, mapa, persistir]
  );

  const produtosConhecidos = useMemo<ProdutoConhecido[]>(() => {
    const m = new Map<string, ProdutoConhecido>();
    const ordenados = [...relatorios].sort(
      (a, b) => chaveData(a.periodoDe) - chaveData(b.periodoDe)
    );
    for (const rel of ordenados) {
      for (const it of rel.itens) {
        const atual = m.get(it.cod);
        if (atual) {
          atual.produto = it.produto;
          atual.totalAcumulado += it.producao;
        } else {
          m.set(it.cod, {
            cod: it.cod,
            produto: it.produto,
            totalAcumulado: it.producao,
          });
        }
      }
    }
    // Ordem crescente por código (numérica).
    return Array.from(m.values()).sort((a, b) =>
      a.cod.localeCompare(b.cod, "pt-BR", { numeric: true })
    );
  }, [relatorios]);

  const produtosSemSupervisor = useMemo(
    () => produtosConhecidos.filter((p) => !mapa[p.cod]),
    [produtosConhecidos, mapa]
  );

  const supervisorDoProduto = useCallback(
    (cod: string): Supervisor | null => {
      const id = mapa[cod];
      if (!id) return null;
      return supervisores.find((s) => s.id === id) ?? null;
    },
    [mapa, supervisores]
  );

  const value: StoreCtx = {
    carregado,
    salvando,
    erroSalvamento,
    dir,
    pastaExiste,
    supervisores,
    mapa,
    familias,
    relatorios,
    produtosConhecidos,
    produtosSemSupervisor,
    addSupervisor,
    updateSupervisor,
    removeSupervisor,
    setSupervisorDoProduto,
    setSupervisorEmLote,
    recarregarDados,
    supervisorDoProduto,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore deve ser usado dentro de <StoreProvider>");
  return ctx;
}
