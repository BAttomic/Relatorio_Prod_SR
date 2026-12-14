"use client";

// ============================================================================
// Store global (React Context).
// - FONTE DE DADOS: pasta de relatórios, lida/parseada pelo servidor (/api/dados).
// - CONFIG (supervisores, grupos e os mapas produto->supervisor e produto->grupo):
//   arquivo dados/config.json via /api/config (GET/POST). Persiste no disco.
// - VER POR: dimensão usada nos Relatórios e na Apresentação (supervisor ou
//   grupo). Preferência do navegador (localStorage).
// ============================================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Grupo,
  MapaFamilias,
  MapaGrupos,
  MapaSupervisores,
  RelatorioImportado,
  Supervisor,
  VerPor,
} from "@/lib/types";
import { CORES_PADRAO, gerarId } from "@/lib/format";
import { ROTULOS, type Rotulos } from "@/lib/verPor";

export interface ProdutoConhecido {
  cod: string;
  produto: string;
  totalAcumulado: number;
}

/** Cadastro + mapa da dimensão escolhida em "Ver por". */
export interface Dimensao {
  lista: Array<Supervisor | Grupo>;
  mapa: Record<string, string>;
  rot: Rotulos;
}

interface Config {
  supervisores: Supervisor[];
  mapa: MapaSupervisores;
  grupos: Grupo[];
  mapaGrupos: MapaGrupos;
}

interface StoreCtx {
  carregado: boolean;
  salvando: boolean;
  erroSalvamento: string | null;
  dir: string;
  pastaExiste: boolean;

  supervisores: Supervisor[];
  mapa: MapaSupervisores;
  grupos: Grupo[];
  mapaGrupos: MapaGrupos;
  /** Mapa COD -> nome da família (cadastro read-only, vindo do config.json). */
  familias: MapaFamilias;
  relatorios: RelatorioImportado[];
  produtosConhecidos: ProdutoConhecido[];
  produtosSemSupervisor: ProdutoConhecido[];
  produtosSemGrupo: ProdutoConhecido[];

  addSupervisor: (nome: string) => void;
  updateSupervisor: (id: string, dados: Partial<Supervisor>) => void;
  removeSupervisor: (id: string) => void;

  setSupervisorDoProduto: (cod: string, supervisorId: string | null) => void;
  setSupervisorEmLote: (cods: string[], supervisorId: string | null) => void;

  addGrupo: (nome: string) => void;
  updateGrupo: (id: string, dados: Partial<Grupo>) => void;
  removeGrupo: (id: string) => void;

  setGrupoDoProduto: (cod: string, grupoId: string | null) => void;
  setGrupoEmLote: (cods: string[], grupoId: string | null) => void;

  verPor: VerPor;
  setVerPor: (v: VerPor) => void;
  dimensao: Dimensao;

  recarregarDados: () => Promise<void>;
  supervisorDoProduto: (cod: string) => Supervisor | null;
}

const Ctx = createContext<StoreCtx | null>(null);

const CHAVE_VER_POR = "sr_ver_por";

function chaveData(periodoDe: string): number {
  const m = periodoDe.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  return parseInt(m[3] + m[2] + m[1], 10);
}

/** Atribui (ou remove, se id = null) vários produtos de uma vez num mapa. */
function atribuir(mapa: Record<string, string>, cods: string[], id: string | null) {
  const next = { ...mapa };
  for (const cod of cods) {
    if (id) next[cod] = id;
    else delete next[cod];
  }
  return next;
}

/** Remove de um mapa todas as atribuições a um id. */
function semId(mapa: Record<string, string>, id: string) {
  const next: Record<string, string> = {};
  for (const [cod, x] of Object.entries(mapa)) if (x !== id) next[cod] = x;
  return next;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [carregado, setCarregado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvamento, setErroSalvamento] = useState<string | null>(null);
  const [dir, setDir] = useState("");
  const [pastaExiste, setPastaExiste] = useState(false);

  const [cfg, setCfg] = useState<Config>({ supervisores: [], mapa: {}, grupos: [], mapaGrupos: {} });
  const { supervisores, mapa, grupos, mapaGrupos } = cfg;
  // Última config aplicada: as mudanças partem dela (e não do estado do último
  // render), para que duas mudanças seguidas no mesmo clique não se anulem.
  const cfgRef = useRef(cfg);
  // Fila de gravações: um POST por vez, na ordem das mudanças.
  const filaRef = useRef<Promise<void>>(Promise.resolve());
  const [familias, setFamilias] = useState<MapaFamilias>({});
  const [relatorios, setRelatorios] = useState<RelatorioImportado[]>([]);

  // "Ver por": começa em supervisor (igual no servidor) e ajusta após montar.
  const [verPor, setVerPorState] = useState<VerPor>("supervisor");
  useEffect(() => {
    if (localStorage.getItem(CHAVE_VER_POR) === "grupo") setVerPorState("grupo");
  }, []);
  const setVerPor = useCallback((v: VerPor) => {
    setVerPorState(v);
    localStorage.setItem(CHAVE_VER_POR, v);
  }, []);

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
        const [c, dados] = await Promise.all([
          fetch("/api/config").then((r) => r.json()),
          fetch("/api/dados").then((r) => r.json()),
        ]);
        const inicial: Config = {
          supervisores: c.supervisores ?? [],
          mapa: c.mapa ?? {},
          grupos: c.grupos ?? [],
          mapaGrupos: c.mapaGrupos ?? {},
        };
        cfgRef.current = inicial;
        setCfg(inicial);
        setFamilias(c.familias ?? {});
        setRelatorios(dados.relatorios ?? []);
        setDir(dados.dir ?? "");
        setPastaExiste(Boolean(dados.existe));
      } finally {
        setCarregado(true);
      }
    })();
  }, []);

  // Persiste config no arquivo via API (enfileirado: um POST por vez, em ordem).
  const persistir = useCallback((next: Config) => {
    filaRef.current = filaRef.current.then(async () => {
      setSalvando(true);
      setErroSalvamento(null);
      try {
        const res = await fetch("/api/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.erro ?? "Erro desconhecido");
      } catch (e: any) {
        setErroSalvamento(e?.message ?? String(e));
      } finally {
        setSalvando(false);
      }
    });
  }, []);

  /** Aplica uma mudança na config (estado + arquivo), a partir da última config. */
  const mudar = useCallback(
    (f: (atual: Config) => Partial<Config>) => {
      const next = { ...cfgRef.current, ...f(cfgRef.current) };
      cfgRef.current = next;
      setCfg(next);
      persistir(next);
    },
    [persistir]
  );

  // ── Supervisores ──
  const addSupervisor = useCallback(
    (nome: string) =>
      mudar((c) => ({
        supervisores: [...c.supervisores, {
          id: gerarId(),
          nome: nome.trim() || "Sem nome",
          cor: CORES_PADRAO[c.supervisores.length % CORES_PADRAO.length],
        }],
      })),
    [mudar]
  );

  const updateSupervisor = useCallback(
    (id: string, dados: Partial<Supervisor>) =>
      mudar((c) => ({ supervisores: c.supervisores.map((s) => (s.id === id ? { ...s, ...dados } : s)) })),
    [mudar]
  );

  const removeSupervisor = useCallback(
    (id: string) =>
      mudar((c) => ({ supervisores: c.supervisores.filter((s) => s.id !== id), mapa: semId(c.mapa, id) })),
    [mudar]
  );

  const setSupervisorDoProduto = useCallback(
    (cod: string, supervisorId: string | null) => mudar((c) => ({ mapa: atribuir(c.mapa, [cod], supervisorId) })),
    [mudar]
  );

  const setSupervisorEmLote = useCallback(
    (cods: string[], supervisorId: string | null) => mudar((c) => ({ mapa: atribuir(c.mapa, cods, supervisorId) })),
    [mudar]
  );

  // ── Grupos ──
  const addGrupo = useCallback(
    (nome: string) =>
      mudar((c) => ({
        grupos: [...c.grupos, {
          id: gerarId(),
          nome: nome.trim() || "Sem nome",
          cor: CORES_PADRAO[c.grupos.length % CORES_PADRAO.length],
        }],
      })),
    [mudar]
  );

  const updateGrupo = useCallback(
    (id: string, dados: Partial<Grupo>) =>
      mudar((c) => ({ grupos: c.grupos.map((g) => (g.id === id ? { ...g, ...dados } : g)) })),
    [mudar]
  );

  const removeGrupo = useCallback(
    (id: string) =>
      mudar((c) => ({ grupos: c.grupos.filter((g) => g.id !== id), mapaGrupos: semId(c.mapaGrupos, id) })),
    [mudar]
  );

  const setGrupoDoProduto = useCallback(
    (cod: string, grupoId: string | null) => mudar((c) => ({ mapaGrupos: atribuir(c.mapaGrupos, [cod], grupoId) })),
    [mudar]
  );

  const setGrupoEmLote = useCallback(
    (cods: string[], grupoId: string | null) => mudar((c) => ({ mapaGrupos: atribuir(c.mapaGrupos, cods, grupoId) })),
    [mudar]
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

  const produtosSemGrupo = useMemo(
    () => produtosConhecidos.filter((p) => !mapaGrupos[p.cod]),
    [produtosConhecidos, mapaGrupos]
  );

  const supervisorDoProduto = useCallback(
    (cod: string): Supervisor | null => {
      const id = mapa[cod];
      if (!id) return null;
      return supervisores.find((s) => s.id === id) ?? null;
    },
    [mapa, supervisores]
  );

  const dimensao = useMemo<Dimensao>(
    () =>
      verPor === "grupo"
        ? { lista: grupos, mapa: mapaGrupos, rot: ROTULOS.grupo }
        : { lista: supervisores, mapa, rot: ROTULOS.supervisor },
    [verPor, grupos, mapaGrupos, supervisores, mapa]
  );

  const value: StoreCtx = {
    carregado,
    salvando,
    erroSalvamento,
    dir,
    pastaExiste,
    supervisores,
    mapa,
    grupos,
    mapaGrupos,
    familias,
    relatorios,
    produtosConhecidos,
    produtosSemSupervisor,
    produtosSemGrupo,
    addSupervisor,
    updateSupervisor,
    removeSupervisor,
    setSupervisorDoProduto,
    setSupervisorEmLote,
    addGrupo,
    updateGrupo,
    removeGrupo,
    setGrupoDoProduto,
    setGrupoEmLote,
    verPor,
    setVerPor,
    dimensao,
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
