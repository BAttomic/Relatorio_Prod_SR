// Rótulos da dimensão usada nos relatórios ("Ver por: Supervisor | Grupo").
// Os dois são substantivos masculinos, então os textos combinam nos dois casos.
import type { VerPor } from "./types";

export interface Rotulos {
  singular: string;  // "supervisor"
  plural: string;    // "supervisores"
  Singular: string;  // "Supervisor"
  Plural: string;    // "Supervisores"
  sem: string;       // "Sem supervisor"
  todos: string;     // "Todos os supervisores"
}

export const ROTULOS: Record<VerPor, Rotulos> = {
  supervisor: {
    singular: "supervisor", plural: "supervisores",
    Singular: "Supervisor", Plural: "Supervisores",
    sem: "Sem supervisor", todos: "Todos os supervisores",
  },
  grupo: {
    singular: "grupo", plural: "grupos",
    Singular: "Grupo", Plural: "Grupos",
    sem: "Sem grupo", todos: "Todos os grupos",
  },
};
