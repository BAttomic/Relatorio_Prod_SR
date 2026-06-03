// Adaptador de parsing no SERVIDOR (Node), usando o build "legacy" do pdf.js.
// Lê os bytes do PDF, extrai os fragmentos de texto com coordenadas e delega
// a montagem do resultado ao núcleo puro (parseCore).
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { montarResultado, type ItemTexto } from "@/lib/parseCore";
import type { ResultadoParse } from "@/lib/types";

export async function parsePdfNode(
  buffer: Buffer | Uint8Array
): Promise<ResultadoParse> {
  // pdf.js exige um Uint8Array "puro" — Buffer (subclasse) é recusado.
  // Uint8Array.from gera uma cópia limpa, independente do tipo de entrada.
  const data = Uint8Array.from(buffer);
  const doc = await pdfjs.getDocument({
    data,
    // 0 = errors only; silencia avisos de fonte irrelevantes p/ extração de texto.
    verbosity: 0,
  } as any).promise;

  const paginas: ItemTexto[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const itens: ItemTexto[] = content.items
      .map((i: any) => ({
        str: typeof i.str === "string" ? i.str : "",
        x: i.transform?.[4] ?? 0,
        y: i.transform?.[5] ?? 0,
      }))
      .filter((i: ItemTexto) => i.str !== "");
    paginas.push(itens);
  }
  await doc.destroy();
  return montarResultado(paginas);
}
