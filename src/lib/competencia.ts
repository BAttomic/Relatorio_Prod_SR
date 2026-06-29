// ============================================================================
// Competência (mês/ano) e conferência do NOME DO ARQUIVO contra o PERÍODO do PDF.
//
// Convenção combinada: o arquivo se chama "PRODUÇÃO <mês> <ano>", ex.:
//   "PRODUÇÃO MAI 26.pdf"  → maio/2026
// O PDF traz, na 2ª linha, o intervalo "De: 01/05/2026 - Até: 31/05/2026".
// Estes dois devem bater. Se não baterem, é sinal de arquivo trocado.
// ============================================================================

export interface Competencia {
  mes: number; // 1..12
  ano: number; // 4 dígitos
}

const MESES: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  MAR: 3,
  ABR: 4,
  MAI: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  SET: 9,
  OUT: 10,
  NOV: 11,
  DEZ: 12,
};

const NOMES_MES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function nomeMes(mes: number): string {
  return NOMES_MES[mes - 1] ?? String(mes);
}

const ABREV_MES = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];

export function nomeMesAbrev(mes: number): string {
  return ABREV_MES[mes - 1] ?? String(mes);
}

/** "Maio de 2026" a partir de mes/ano. */
export function competenciaPorExtenso(mes: number, ano: number): string {
  const nm = nomeMes(mes);
  return `${nm.charAt(0).toUpperCase()}${nm.slice(1)} de ${ano}`;
}

function normalizarAno(a: number): number {
  if (a >= 100) return a; // já em 4 dígitos
  return 2000 + a; // "26" -> 2026
}

/** Extrai mês/ano do nome do arquivo "PRODUÇÃO MAI 26[.pdf]". */
export function competenciaDoNome(nomeArquivo: string): Competencia | null {
  const semExt = nomeArquivo.replace(/\.pdf$/i, "");
  const tokens = semExt
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/);

  let mes: number | null = null;
  let ano: number | null = null;

  for (const t of tokens) {
    // Mês + ano colados, ex.: "JAN24" (arquivo "PRO. JAN24.pdf").
    const colado = t.match(/^([A-Z]{3})(\d{2}|\d{4})$/);
    if (colado && MESES[colado[1]] !== undefined) {
      mes = MESES[colado[1]];
      ano = normalizarAno(parseInt(colado[2], 10));
      continue;
    }
    if (mes === null && MESES[t] !== undefined) {
      mes = MESES[t];
      continue;
    }
    if (/^\d{2}$/.test(t) || /^\d{4}$/.test(t)) {
      // Evita confundir; o ano costuma ser o último número.
      ano = normalizarAno(parseInt(t, 10));
    }
  }

  if (mes === null || ano === null) return null;
  return { mes, ano };
}

/** Extrai mês/ano de uma data "dd/mm/aaaa". */
export function competenciaDoPeriodo(periodoDe: string): Competencia | null {
  const m = periodoDe.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  return { mes: parseInt(m[2], 10), ano: parseInt(m[3], 10) };
}

/**
 * Relatório "consolidado" (anual/multi-mês): o período abrange mais de um mês,
 * ex.: "De: 03/01/2022 - Até: 30/12/2022". Esses mapas somam vários meses (ou o
 * ano inteiro) e NÃO devem ser contabilizados junto dos relatórios mensais.
 * Conservador: só retorna true quando AMBAS as datas são legíveis e divergem em
 * mês ou ano — assim nunca descarta um relatório por falha de leitura.
 */
export function ehPeriodoConsolidado(
  periodoDe: string,
  periodoAte: string
): boolean {
  const de = competenciaDoPeriodo(periodoDe);
  const ate = competenciaDoPeriodo(periodoAte);
  if (!de || !ate) return false;
  return de.mes !== ate.mes || de.ano !== ate.ano;
}

export interface ResultadoConferenciaNome {
  /** Conseguiu comparar? (false quando faltou dado) */
  comparavel: boolean;
  /** Bateu nome × período? */
  ok: boolean;
  doNome: Competencia | null;
  doPeriodo: Competencia | null;
  mensagem: string;
}

export function conferirNomeComPeriodo(
  nomeArquivo: string,
  periodoDe: string
): ResultadoConferenciaNome {
  const doNome = competenciaDoNome(nomeArquivo);
  const doPeriodo = competenciaDoPeriodo(periodoDe);

  if (!doNome) {
    return {
      comparavel: false,
      ok: false,
      doNome,
      doPeriodo,
      mensagem: `Não foi possível identificar mês/ano no nome do arquivo "${nomeArquivo}". Esperado algo como "PRODUÇÃO MAI 26".`,
    };
  }
  if (!doPeriodo) {
    return {
      comparavel: false,
      ok: false,
      doNome,
      doPeriodo,
      mensagem:
        "Não foi possível ler o período (2ª linha) dentro do PDF para conferir com o nome.",
    };
  }

  const ok = doNome.mes === doPeriodo.mes && doNome.ano === doPeriodo.ano;
  const fmt = (c: Competencia) =>
    `${nomeMes(c.mes)}/${c.ano} (${String(c.mes).padStart(2, "0")}/${c.ano})`;

  return {
    comparavel: true,
    ok,
    doNome,
    doPeriodo,
    mensagem: ok
      ? `Nome do arquivo confere com o período do PDF: ${fmt(doNome)}.`
      : `DIVERGÊNCIA: o nome indica ${fmt(doNome)}, mas o período do PDF é ${fmt(
          doPeriodo
        )}. Verifique se o arquivo é o correto.`,
  };
}

/** Rótulo "MM/AAAA" para uma competência. */
export function rotuloCompetencia(c: Competencia | null): string {
  if (!c) return "—";
  return `${String(c.mes).padStart(2, "0")}/${c.ano}`;
}
