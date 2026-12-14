// ============================================================================
// Tipos centrais do app.
// ============================================================================

/** Uma linha de produto lida do PDF de produção. */
export interface ItemProducao {
  /** Código do produto (ex.: "1781"). Chave estável usada nos mapeamentos. */
  cod: string;
  /** Nome do produto exatamente como aparece no PDF. */
  produto: string;
  /** Quantidade produzida no período (inteiro). */
  producao: number;
}

/** Resultado da leitura de um PDF de produção. */
export interface RelatorioImportado {
  /** Identificador único (gerado no import). */
  id: string;
  /** Nome do arquivo original. */
  nomeArquivo: string;
  /** Título do relatório (ex.: "MAPA DE PRODUÇÃO POR DATA"). */
  titulo: string;
  /** Início do período, formato dd/mm/aaaa (texto exato do PDF). */
  periodoDe: string;
  /** Fim do período, formato dd/mm/aaaa (texto exato do PDF). */
  periodoAte: string;
  /** Itens lidos. */
  itens: ItemProducao[];
  /** Total impresso no PDF ("TOTAL PRODUZIDO NO PERÍODO"). */
  totalImpresso: number | null;
  /** Soma calculada a partir dos itens lidos. */
  totalCalculado: number;
  /** True somente se totalCalculado === totalImpresso. */
  conferido: boolean;
  /** Competência derivada do período do PDF, "MM/AAAA" (ex.: "05/2026"). */
  competencia?: string;
  /** True se o mês/ano do NOME do arquivo bate com o período do PDF. */
  nomeConferido?: boolean;
  /** Avisos da leitura (conferência reprovada, código duplicado, etc.). */
  avisos?: string[];
  /** Momento (ISO) — data de modificação do arquivo na pasta. */
  importadoEm: string;
}

/** Supervisor responsável por um conjunto de produtos. Sem cadastro: só nome. */
export interface Supervisor {
  id: string;
  nome: string;
  /** Cor (hex) usada nos gráficos/badges. */
  cor: string;
}

/** Mapa COD -> id do supervisor. */
export type MapaSupervisores = Record<string, string>;

/** Grupo de produtos criado pelo usuário (ex.: "Torquês"). Só nome + cor, como o supervisor. */
export interface Grupo {
  id: string;
  nome: string;
  /** Cor (hex) usada nos gráficos/badges. */
  cor: string;
}

/** Mapa COD -> id do grupo. Independente do mapa de supervisores. */
export type MapaGrupos = Record<string, string>;

/** Dimensão usada para agrupar os relatórios e a apresentação. */
export type VerPor = "supervisor" | "grupo";

/** Mapa COD -> nome da família/categoria do produto (ex.: "Flanges"). */
export type MapaFamilias = Record<string, string>;

/** Resultado bruto da etapa de parsing (antes de virar RelatorioImportado). */
export interface ResultadoParse {
  titulo: string;
  periodoDe: string;
  periodoAte: string;
  itens: ItemProducao[];
  totalImpresso: number | null;
  totalCalculado: number;
  conferido: boolean;
  /** Avisos não-fatais encontrados durante a leitura. */
  avisos: string[];
}
