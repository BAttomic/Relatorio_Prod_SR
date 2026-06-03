// Verificação de integridade do parser contra os PDFs reais.
// Roda o MESMO algoritmo do app (reconstrução por coordenadas + checksum do
// total impresso) usando o build "legacy" do pdf.js (compatível com Node).
//
// Uso: node scripts/verificar-parse.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function getDir() {
  const cands = [
    process.env.RELATORIOS_DIR,
    path.join(raiz, "relatorios"),
    path.join(raiz, "..", "relatorios"),
  ].filter(Boolean);
  for (const c of cands) {
    try {
      if (fs.readdirSync(c).some((n) => n.toLowerCase().endsWith(".pdf")))
        return c;
    } catch {}
  }
  return cands[0];
}

function agruparEmLinhas(itens) {
  const TOL_Y = 3;
  const linhas = [];
  for (const it of itens) {
    if (it.str.trim() === "") continue;
    const l = linhas.find((l) => Math.abs(l.y - it.y) <= TOL_Y);
    if (l) l.itens.push(it);
    else linhas.push({ y: it.y, itens: [it] });
  }
  linhas.sort((a, b) => b.y - a.y);
  for (const l of linhas) l.itens.sort((a, b) => a.x - b.x);
  return linhas.map((l) => l.itens);
}

const RE_DATA = /\b(\d{2}\/\d{2}\/\d{4})\b/g;

async function ler(caminho) {
  const data = new Uint8Array(fs.readFileSync(caminho));
  const doc = await pdfjs.getDocument({ data }).promise;
  const itens = [];
  let totalImpresso = null;
  let periodoDe = "";
  let periodoAte = "";

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const brutos = content.items
      .map((i) => ({
        str: typeof i.str === "string" ? i.str : "",
        x: i.transform?.[4] ?? 0,
        y: i.transform?.[5] ?? 0,
      }))
      .filter((i) => i.str !== "");
    for (const linhaItens of agruparEmLinhas(brutos)) {
      const texto = linhaItens
        .map((i) => i.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!texto) continue;
      if (/^De:/i.test(texto)) {
        const d = texto.match(RE_DATA);
        if (d && d.length >= 2) {
          periodoDe = d[0];
          periodoAte = d[1];
        }
        continue;
      }
      if (/TOTAL\s+PRODUZIDO/i.test(texto)) {
        const m = texto.match(/(\d[\d.\s]*)\s*$/);
        if (m) totalImpresso = parseInt(m[1].replace(/[.\s]/g, ""), 10);
        continue;
      }
      const tokens = texto.split(" ");
      if (
        /^\d{3,5}$/.test(tokens[0]) &&
        /^\d+$/.test(tokens[tokens.length - 1]) &&
        tokens.length >= 3
      ) {
        itens.push({
          cod: tokens[0],
          produto: tokens.slice(1, -1).join(" "),
          producao: parseInt(tokens[tokens.length - 1], 10),
        });
      }
    }
  }
  const totalCalc = itens.reduce((s, i) => s + i.producao, 0);
  return { itens, totalImpresso, totalCalc, periodoDe, periodoAte };
}

const dir = getDir();
console.log("Pasta:", dir, "\n");
const pdfs = fs
  .readdirSync(dir)
  .filter((n) => n.toLowerCase().endsWith(".pdf"))
  .sort();

let todosOk = true;
for (const nome of pdfs) {
  const r = await ler(path.join(dir, nome));
  const ok = r.totalImpresso !== null && r.totalCalc === r.totalImpresso;
  todosOk = todosOk && ok;
  console.log(
    `${ok ? "✓" : "✗"} ${nome.padEnd(26)} itens=${String(r.itens.length).padStart(
      3
    )}  calc=${String(r.totalCalc).padStart(7)}  pdf=${String(
      r.totalImpresso
    ).padStart(7)}  periodo=${r.periodoDe}→${r.periodoAte}`
  );
}
console.log("\nResultado geral:", todosOk ? "TODOS CONFEREM ✅" : "FALHA ❌");
process.exit(todosOk ? 0 : 1);
