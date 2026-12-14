// Dimensões de agrupamento dos produtos nos Relatórios e na Apresentação:
// GRUPO e SUPERVISOR, mostrados lado a lado (cada produto tem um de cada).
// Os dois são substantivos masculinos, então os textos combinam nos dois casos.
import type { Grupo, Supervisor } from "./types";

/** Chave dos produtos sem grupo/supervisor (a mesma usada nas telas). */
const SEM = "__sem__";

export interface Rotulos {
  singular: string;  // "supervisor"
  plural: string;    // "supervisores"
  Singular: string;  // "Supervisor"
  Plural: string;    // "Supervisores"
  sem: string;       // "Sem supervisor"
  todos: string;     // "Todos os supervisores"
}

export type IdDimensao = "grupo" | "supervisor";

export const ROTULOS: Record<IdDimensao, Rotulos> = {
  grupo: {
    singular: "grupo", plural: "grupos",
    Singular: "Grupo", Plural: "Grupos",
    sem: "Sem grupo", todos: "Todos os grupos",
  },
  supervisor: {
    singular: "supervisor", plural: "supervisores",
    Singular: "Supervisor", Plural: "Supervisores",
    sem: "Sem supervisor", todos: "Todos os supervisores",
  },
};

/** Uma dimensão: cadastro (nome/cor) + mapa COD -> id. */
export interface Dimensao {
  id: IdDimensao;
  rot: Rotulos;
  mapa: Record<string, string>;
  /** Chave do produto nesta dimensão (SEM se não tiver). */
  chave: (cod: string) => string;
  nome: (k: string) => string;
  cor: (k: string) => string;
}

export function criarDimensao(
  id: IdDimensao,
  lista: Array<Supervisor | Grupo>,
  mapa: Record<string, string>,
  corSem: string
): Dimensao {
  const rot = ROTULOS[id];
  return {
    id,
    rot,
    mapa,
    chave: (cod) => mapa[cod] ?? SEM,
    nome: (k) => (k === SEM ? rot.sem : lista.find((x) => x.id === k)?.nome?.trim() ?? "—"),
    cor: (k) => (k === SEM ? corSem : lista.find((x) => x.id === k)?.cor ?? "#94a3b8"),
  };
}
