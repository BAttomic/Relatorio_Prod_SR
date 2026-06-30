// ============================================================================
// Gerador de DADOS FICTÍCIOS para demonstração / portfólio.
//
// Produz 3 anos (36 meses) de "MAPAS DE PRODUÇÃO" em PDF — exatamente no
// formato que o app lê (título, período "De:/Até:", linhas COD/PRODUTO/PRODUÇÃO
// e "TOTAL PRODUZIDO NO PERÍODO") — além do dados/config.json já com os
// supervisores e o mapa produto→supervisor preenchidos.
//
// O app é uma solução real para a Indústria de Forjados São Romão (Dom
// Silvério/MG). Para publicar como portfólio SEM expor a produção real, este
// gerador NÃO reaproveita nenhum dado real: empresa (nome genérico nos PDFs),
// produtos, códigos, supervisores e quantidades são inventados. A "mesma
// lógica" do negócio é preservada: produtos de indústria agrupados em FAMÍLIAS,
// com números variados e VARIAÇÃO realista (sazonalidade + tendência + ruído).
//
// Sem dependências externas: o PDF é escrito à mão (operadores de texto), o que
// basta para o parser por coordenadas (pdf.js reporta transform[4]=x, [5]=y).
//
// Uso:
//   node scripts/gerar-dados-ficticios.mjs        (npm run gerar-dados)
//   node scripts/verificar-parse.mjs              confere os 36 PDFs gerados
// ============================================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR_RELATORIOS = path.join(RAIZ, "relatorios");
const DIR_CONFIG = path.join(RAIZ, "dados");

// ---------------------------------------------------------------------------
// 1. Parâmetros da simulação
// ---------------------------------------------------------------------------

const EMPRESA = "Industria Metalurgica Vale Forte Ltda";
const ANOS = [2023, 2024, 2025]; // 3 anos completos -> 36 meses
const SEED = 20260630; // semente fixa: rodar de novo gera SEMPRE os mesmos dados

// Fator sazonal por mês (1..12): indústria desacelera nas férias (jan/dez) e
// aquece no miolo do ano. Média ~1,0 para não distorcer o nível geral.
const SAZONALIDADE = [
  0.82, 0.9, 1.06, 1.03, 1.09, 1.11, 1.05, 1.08, 1.04, 1.1, 0.97, 0.79,
];

// ---------------------------------------------------------------------------
// 2. Supervisores (fictícios) — cores reutilizam a paleta padrão do app.
// ---------------------------------------------------------------------------

const SUPERVISORES = [
  { id: "sup-carlos-eduardo", nome: "CARLOS EDUARDO", cor: "#3377f6" },
  { id: "sup-mariana-costa", nome: "MARIANA COSTA", cor: "#16a34a" },
  { id: "sup-roberto-almeida", nome: "ROBERTO ALMEIDA", cor: "#ea580c" },
];

// ---------------------------------------------------------------------------
// 3. Catálogo fictício, agrupado por FAMÍLIA.
//    - codBase: início da faixa de códigos da família (4 dígitos, faixa 5xxx,
//      sem qualquer colisão com os códigos reais 1700–2090).
//    - crescimentoAno: tendência anual composta (>1 cresce, <1 declina).
//    - produtos: [nome, produçãoBaseMensal].
// ---------------------------------------------------------------------------

const FAMILIAS = [
  {
    nome: "Flanges",
    supervisor: "sup-carlos-eduardo",
    codBase: 5100,
    crescimentoAno: 1.08,
    produtos: [
      ['FLANGE SOBREPOSTA 1/2"', 2600],
      ['FLANGE SOBREPOSTA 3/4"', 2400],
      ['FLANGE SOBREPOSTA 1"', 3100],
      ['FLANGE ROSCADA 1/2"', 1800],
      ['FLANGE ROSCADA 1"', 2050],
      ['FLANGE CEGA 2"', 1400],
      ['FLANGE CEGA 3"', 980],
      ['FLANGE DE PESCOCO 2"', 1650],
      ['FLANGE DE PESCOCO 4"', 1200],
      ['FLANGE SOLDA TOPO 6"', 760],
      ['FLANGE ORIFICIO 2"', 540],
      ['FLANGE COLAR 3"', 880],
      ['FLANGE CARRETEL 4"', 430],
      ['FLANGE DUPLA FACE 5"', 360],
    ],
  },
  {
    nome: "Eixos e Pinos",
    supervisor: "sup-carlos-eduardo",
    codBase: 5200,
    crescimentoAno: 1.06,
    produtos: [
      ["EIXO ARVORE 20MM", 3400],
      ["EIXO ARVORE 30MM", 2900],
      ["EIXO ARVORE 45MM", 1700],
      ["EIXO ESTRIADO 25MM", 1500],
      ["EIXO ESTRIADO 40MM", 1100],
      ["PINO GUIA 8MM", 5200],
      ["PINO GUIA 12MM", 4800],
      ["PINO ELASTICO 6MM", 6100],
      ["PINO CONICO 10MM", 2200],
      ["PINO TRAVA 14MM", 1900],
      ["EIXO PILOTO 18MM", 1300],
      ["EIXO EXCENTRICO 35MM", 720],
      ["PINO CISALHAMENTO 16MM", 980],
      ["EIXO CANELADO 50MM", 460],
    ],
  },
  {
    nome: "Engrenagens",
    supervisor: "sup-carlos-eduardo",
    codBase: 5300,
    crescimentoAno: 1.11,
    produtos: [
      ["ENGRENAGEM CILINDRICA Z20", 2100],
      ["ENGRENAGEM CILINDRICA Z32", 1850],
      ["ENGRENAGEM CILINDRICA Z48", 1400],
      ["ENGRENAGEM CONICA Z16", 1250],
      ["ENGRENAGEM CONICA Z24", 980],
      ["ENGRENAGEM HELICOIDAL Z28", 1600],
      ["ENGRENAGEM HELICOIDAL Z40", 1150],
      ["PINHAO MODULO 2", 2700],
      ["PINHAO MODULO 3", 2300],
      ["COROA DENTADA 60MM", 870],
      ["COROA DENTADA 90MM", 540],
      ["CREMALHEIRA RETA 500MM", 410],
      ["SEM-FIM SIMPLES 1 ENTRADA", 330],
    ],
  },
  {
    nome: "Acoplamentos",
    supervisor: "sup-carlos-eduardo",
    codBase: 5400,
    crescimentoAno: 1.04,
    produtos: [
      ['ACOPLAMENTO ELASTICO 1/2"', 1900],
      ['ACOPLAMENTO ELASTICO 1"', 1500],
      ["ACOPLAMENTO GRADE 25MM", 1100],
      ["ACOPLAMENTO GRADE 40MM", 760],
      ["ACOPLAMENTO FLEXIVEL 20MM", 1350],
      ["ACOPLAMENTO FLEXIVEL 35MM", 890],
      ["LUVA DE ACOPLAMENTO 30MM", 1700],
      ["LUVA DE ACOPLAMENTO 50MM", 980],
      ["CUBO ACOPLADOR 22MM", 1250],
      ["CUBO ACOPLADOR 38MM", 700],
      ["ELEMENTO ELASTOMERO M24", 2400],
      ["ELEMENTO ELASTOMERO M38", 1300],
    ],
  },
  {
    nome: "Buchas e Aneis",
    supervisor: "sup-mariana-costa",
    codBase: 5500,
    crescimentoAno: 1.05,
    produtos: [
      ["BUCHA BRONZE 15X20MM", 4200],
      ["BUCHA BRONZE 20X28MM", 3600],
      ["BUCHA BRONZE 30X40MM", 2400],
      ["BUCHA FERRO 25X35MM", 2100],
      ["BUCHA FERRO 40X55MM", 1300],
      ["BUCHA AUTOLUBRIFICANTE 12MM", 5100],
      ["BUCHA AUTOLUBRIFICANTE 18MM", 4300],
      ['ANEL TRAVA EXTERNO 1/2"', 7200],
      ['ANEL TRAVA INTERNO 1/2"', 6800],
      ["ANEL ELASTICO 25MM", 5600],
      ["ANEL ELASTICO 40MM", 3900],
      ["ANEL ESPACADOR 30MM", 2600],
      ["ANEL DESGASTE 55MM", 880],
      ["ANEL CENTRALIZADOR 70MM", 540],
    ],
  },
  {
    nome: "Suportes e Maos-Francesas",
    supervisor: "sup-mariana-costa",
    codBase: 5600,
    crescimentoAno: 0.98,
    produtos: [
      ["SUPORTE MANCAL P204", 1800],
      ["SUPORTE MANCAL P206", 1500],
      ["SUPORTE MANCAL P208", 1100],
      ["SUPORTE L 50X50MM", 2700],
      ["SUPORTE L 75X75MM", 1900],
      ["MAO-FRANCESA 200MM", 3100],
      ["MAO-FRANCESA 300MM", 2400],
      ["MAO-FRANCESA 400MM", 1500],
      ["SUPORTE U 60MM", 1300],
      ["SUPORTE U 100MM", 820],
      ["BERCO DE APOIO 120MM", 610],
      ["CANTONEIRA REFORCADA 90MM", 1700],
    ],
  },
  {
    nome: "Conexoes Hidraulicas",
    supervisor: "sup-mariana-costa",
    codBase: 5700,
    crescimentoAno: 1.1,
    produtos: [
      ['CONEXAO T 1/4"', 4800],
      ['CONEXAO T 3/8"', 4200],
      ['CONEXAO T 1/2"', 3500],
      ['COTOVELO 90 1/4"', 5200],
      ['COTOVELO 90 1/2"', 4100],
      ['COTOVELO 45 3/8"', 2600],
      ['NIPLE DUPLO 1/4"', 6100],
      ['NIPLE DUPLO 1/2"', 4900],
      ['UNIAO RAPIDA 6MM', 3700],
      ['UNIAO RAPIDA 10MM', 2900],
      ['ADAPTADOR MACHO 1/2"', 3300],
      ['ADAPTADOR FEMEA 1/2"', 3100],
      ['TAMPAO HEXAGONAL 3/4"', 1500],
      ['REDUCAO 1/2X3/8"', 2200],
    ],
  },
  {
    nome: "Polias e Roldanas",
    supervisor: "sup-roberto-almeida",
    codBase: 5800,
    crescimentoAno: 1.03,
    produtos: [
      ["POLIA EM V 1 CANAL 80MM", 2300],
      ["POLIA EM V 2 CANAIS 100MM", 1700],
      ["POLIA EM V 3 CANAIS 125MM", 1100],
      ["POLIA SINCRONIZADORA 22 DENTES", 1400],
      ["POLIA SINCRONIZADORA 30 DENTES", 980],
      ["POLIA LISA 60MM", 1900],
      ["POLIA LISA 90MM", 1300],
      ["ROLDANA SIMPLES 50MM", 3100],
      ["ROLDANA DUPLA 75MM", 1600],
      ["ROLDANA GUIA 40MM", 2400],
      ["VOLANTE MANUAL 120MM", 720],
      ["VOLANTE MANUAL 160MM", 430],
    ],
  },
  {
    nome: "Valvulas e Registros",
    supervisor: "sup-roberto-almeida",
    codBase: 5900,
    crescimentoAno: 1.07,
    produtos: [
      ['VALVULA ESFERA 1/2"', 2800],
      ['VALVULA ESFERA 1"', 2100],
      ['VALVULA RETENCAO 3/4"', 1500],
      ['VALVULA RETENCAO 2"', 870],
      ['VALVULA AGULHA 1/4"', 1900],
      ['VALVULA ALIVIO 1/2"', 1200],
      ['REGISTRO GAVETA 3/4"', 1600],
      ['REGISTRO GAVETA 1.1/2"', 940],
      ['REGISTRO GLOBO 1"', 1100],
      ['VALVULA BORBOLETA 3"', 560],
      ['VALVULA PE 2"', 480],
      ['VALVULA DRENO 1/4"', 2300],
      ['VALVULA REGULADORA 1/2"', 1350],
    ],
  },
  {
    nome: "Fixadores Especiais",
    supervisor: "sup-roberto-almeida",
    codBase: 6000,
    crescimentoAno: 1.02,
    produtos: [
      ["PARAFUSO SEXTAVADO M8X40", 8200],
      ["PARAFUSO SEXTAVADO M10X50", 6900],
      ["PARAFUSO SEXTAVADO M12X60", 5100],
      ["PARAFUSO ALLEN M6X25", 7300],
      ["PARAFUSO ALLEN M8X30", 6100],
      ["PRISIONEIRO M10X80", 3400],
      ["PRISIONEIRO M12X100", 2600],
      ["PORCA SEXTAVADA M10", 9100],
      ["PORCA SEXTAVADA M12", 7600],
      ["PORCA TRAVANTE M8", 5800],
      ["ARRUELA PRESSAO M10", 11200],
      ["GRAMPO U 1/2", 4200],
    ],
  },
];

// ---------------------------------------------------------------------------
// 4. Geração de números — PRNG semeado (mulberry32): determinístico e portátil.
// ---------------------------------------------------------------------------

function criarRandom(seed) {
  let estado = seed >>> 0;
  return function random() {
    estado |= 0;
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Produção de UM produto em UM mês:
 *   base × sazonalidade(mês) × tendência(ano) × ruído(±9%).
 * Sempre inteiro e >= 1 (a fábrica não "deixa de existir" um produto).
 */
function producaoDoMes(base, crescimentoAno, mes, indiceAno, random) {
  const tendencia = Math.pow(crescimentoAno, indiceAno); // ano 0,1,2
  const ruido = 0.91 + random() * 0.18; // 0.91 .. 1.09
  const valor = base * SAZONALIDADE[mes - 1] * tendencia * ruido;
  return Math.max(1, Math.round(valor));
}

// ---------------------------------------------------------------------------
// 5. Escritor de PDF mínimo (apenas o necessário: páginas + texto Helvetica).
// ---------------------------------------------------------------------------

/** Escapa os caracteres especiais de uma string literal de PDF: \ ( ). */
function escaparTextoPdf(texto) {
  return texto.replace(/[\\()]/g, (c) => "\\" + c);
}

const A4 = { largura: 595, altura: 842 };

// Layout (em pontos, origem no canto inferior esquerdo).
const X_COD = 45;
const X_PRODUTO = 95;
const X_PRODUCAO = 470;
const Y_TOPO_PAG1 = 752; // 1ª linha de produto na página 1 (abaixo do cabeçalho)
const Y_TOPO_DEMAIS = 800; // 1ª linha de produto nas páginas seguintes
const Y_RODAPE = 40;
const ALTURA_LINHA = 16.5;

/** Um fragmento de texto posicionado vira "x y Td (texto) Tj" dentro de um BT/ET. */
function fragmento(x, y, fonte, tamanho, texto) {
  return `BT /${fonte} ${tamanho} Tf ${x} ${y} Td (${escaparTextoPdf(
    texto
  )}) Tj ET\n`;
}

/**
 * Monta o array de páginas (cada uma = string de operadores) a partir das
 * linhas de produto e dos metadados (período, totais, paginação).
 */
function montarPaginas(meta, linhas) {
  const paginas = [];
  let conteudo = "";
  let y = 0;
  let primeira = true;

  const novaPagina = () => {
    if (conteudo) paginas.push(conteudo);
    conteudo = "";
    y = primeira ? Y_TOPO_PAG1 : Y_TOPO_DEMAIS;
    if (primeira) {
      // Cabeçalho só na 1ª página: empresa, título, período e títulos de coluna.
      conteudo += fragmento(180, 826, "F1", 11, meta.empresa);
      conteudo += fragmento(170, 808, "F2", 13, "MAPA DE PRODUCAO POR DATA");
      conteudo += fragmento(
        180,
        790,
        "F1",
        10,
        `De: ${meta.periodoDe} - Ate: ${meta.periodoAte}`
      );
      conteudo += fragmento(X_COD, 770, "F2", 9, "COD");
      conteudo += fragmento(X_PRODUTO, 770, "F2", 9, "PRODUTO");
      conteudo += fragmento(X_PRODUCAO, 770, "F2", 9, "PRODUCAO");
    }
    primeira = false;
  };

  novaPagina();
  for (const linha of linhas) {
    if (y < 80) novaPagina(); // estourou a página: abre outra
    conteudo += fragmento(X_COD, y, "F1", 9, linha.cod);
    conteudo += fragmento(X_PRODUTO, y, "F1", 9, linha.produto);
    conteudo += fragmento(X_PRODUCAO, y, "F1", 9, String(linha.producao));
    y -= ALTURA_LINHA;
  }

  // Linha do TOTAL logo após o último produto (abre página se não couber).
  if (y < 95) novaPagina();
  conteudo += fragmento(
    X_PRODUTO,
    y - 6,
    "F2",
    10,
    `TOTAL PRODUZIDO NO PERIODO ${meta.total}`
  );

  // Rodapé em todas as páginas.
  paginas.push(conteudo);
  return paginas.map(
    (c, i) =>
      c +
      fragmento(
        X_COD,
        Y_RODAPE,
        "F1",
        8,
        `${meta.empresa} - Emitido em ${meta.emitidoEm} - Pagina ${i + 1}/${
          paginas.length
        }`
      )
  );
}

/** Serializa o documento PDF (1.4) com N páginas de texto e 2 fontes base. */
function gerarPdf(meta, linhas) {
  const paginasOps = montarPaginas(meta, linhas);
  const objetos = []; // objetos[i] = corpo bruto do objeto (i+1)

  // Numeração: 1=Catalog, 2=Pages, 3=Helvetica, 4=Helvetica-Bold,
  // depois pares (Página, Conteúdo) para cada página.
  const idCatalog = 1;
  const idPages = 2;
  const idFonte = 3;
  const idFonteBold = 4;
  const idsPaginas = [];
  const idsConteudos = [];
  let proximoId = 5;
  for (let i = 0; i < paginasOps.length; i++) {
    idsPaginas.push(proximoId++);
    idsConteudos.push(proximoId++);
  }

  objetos[idCatalog - 1] = `<< /Type /Catalog /Pages ${idPages} 0 R >>`;
  objetos[idPages - 1] = `<< /Type /Pages /Kids [${idsPaginas
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${idsPaginas.length} >>`;
  objetos[idFonte - 1] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objetos[idFonteBold - 1] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  paginasOps.forEach((ops, i) => {
    const idPagina = idsPaginas[i];
    const idConteudo = idsConteudos[i];
    objetos[idPagina - 1] =
      `<< /Type /Page /Parent ${idPages} 0 R ` +
      `/MediaBox [0 0 ${A4.largura} ${A4.altura}] ` +
      `/Resources << /Font << /F1 ${idFonte} 0 R /F2 ${idFonteBold} 0 R >> >> ` +
      `/Contents ${idConteudo} 0 R >>`;
    const bytes = Buffer.byteLength(ops, "latin1");
    objetos[idConteudo - 1] = `<< /Length ${bytes} >>\nstream\n${ops}endstream`;
  });

  // Montagem física: cabeçalho + objetos + tabela xref + trailer.
  const partes = [];
  const offsets = [];
  let posicao = 0;
  const push = (txt) => {
    const buf = Buffer.from(txt, "latin1");
    partes.push(buf);
    posicao += buf.length;
  };

  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"); // bytes binários: sinaliza PDF binário
  for (let i = 0; i < objetos.length; i++) {
    offsets[i] = posicao;
    push(`${i + 1} 0 obj\n${objetos[i]}\nendobj\n`);
  }

  const inicioXref = posicao;
  let xref = `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += String(off).padStart(10, "0") + " 00000 n \n";
  }
  push(xref);
  push(
    `trailer\n<< /Size ${objetos.length + 1} /Root ${idCatalog} 0 R >>\n` +
      `startxref\n${inicioXref}\n%%EOF\n`
  );

  return Buffer.concat(partes);
}

// ---------------------------------------------------------------------------
// 6. Orquestração: gera os 36 PDFs e o config.json.
// ---------------------------------------------------------------------------

const ABREV_MES = [
  "JAN", "FEV", "MAR", "ABR", "MAI", "JUN",
  "JUL", "AGO", "SET", "OUT", "NOV", "DEZ",
];
const ULTIMO_DIA = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function ultimoDia(mes, ano) {
  if (mes === 2 && (ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0)))
    return 29;
  return ULTIMO_DIA[mes - 1];
}

function dois(n) {
  return String(n).padStart(2, "0");
}

function main() {
  const random = criarRandom(SEED);

  // Achata o catálogo em uma lista de produtos com código sequencial e o
  // supervisor herdado da família — base para os PDFs e para o config.json.
  const produtos = [];
  for (const fam of FAMILIAS) {
    fam.produtos.forEach(([nome, base], i) => {
      produtos.push({
        cod: String(fam.codBase + i),
        produto: nome,
        base,
        crescimentoAno: fam.crescimentoAno,
        supervisor: fam.supervisor,
        familia: fam.nome,
      });
    });
  }

  // Limpa PDFs antigos da pasta antes de gerar os novos (idempotência).
  fs.mkdirSync(DIR_RELATORIOS, { recursive: true });
  for (const nome of fs.readdirSync(DIR_RELATORIOS)) {
    if (nome.toLowerCase().endsWith(".pdf"))
      fs.unlinkSync(path.join(DIR_RELATORIOS, nome));
  }

  let arquivos = 0;
  ANOS.forEach((ano, indiceAno) => {
    for (let mes = 1; mes <= 12; mes++) {
      const linhas = produtos.map((p) => ({
        cod: p.cod,
        produto: p.produto,
        producao: producaoDoMes(
          p.base,
          p.crescimentoAno,
          mes,
          indiceAno,
          random
        ),
      }));
      const total = linhas.reduce((s, l) => s + l.producao, 0);
      const fim = ultimoDia(mes, ano);
      const meta = {
        empresa: EMPRESA,
        periodoDe: `01/${dois(mes)}/${ano}`,
        periodoAte: `${dois(fim)}/${dois(mes)}/${ano}`,
        emitidoEm: `${dois(fim)}/${dois(mes)}/${ano}`,
        total,
      };
      const pdf = gerarPdf(meta, linhas);
      const nome = `PRODUÇÃO ${ABREV_MES[mes - 1]} ${dois(ano % 100)}.pdf`;
      fs.writeFileSync(path.join(DIR_RELATORIOS, nome), pdf);
      arquivos++;
    }
  });

  // config.json: supervisores + mapa COD→supervisor + famílias COD→nome
  // (todos os produtos mapeados).
  const mapa = {};
  const familias = {};
  for (const p of produtos) {
    mapa[p.cod] = p.supervisor;
    familias[p.cod] = p.familia;
  }
  fs.mkdirSync(DIR_CONFIG, { recursive: true });
  fs.writeFileSync(
    path.join(DIR_CONFIG, "config.json"),
    JSON.stringify({ supervisores: SUPERVISORES, mapa, familias }, null, 2),
    "utf-8"
  );

  console.log(
    `OK: ${arquivos} PDFs gerados em relatorios/ (${ANOS[0]}–${
      ANOS[ANOS.length - 1]
    }), ` + `${produtos.length} produtos em ${FAMILIAS.length} famílias.`
  );
  console.log("config.json escrito com 3 supervisores e o mapa completo.");
  console.log("Confira com: npm run verificar");
}

main();
