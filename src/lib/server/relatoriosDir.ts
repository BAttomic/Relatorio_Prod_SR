// Resolução do diretório onde ficam os PDFs de produção.
//
// Procura, em ordem, e escolhe a primeira pasta que EXISTE e CONTÉM PDFs:
//   1. variável de ambiente RELATORIOS_DIR (se definida)
//   2. ./relatorios            (subpasta do projeto)
//   3. ../relatorios           (pasta irmã do projeto)
// Se nenhuma tiver PDFs, devolve a primeira que existe; se nenhuma existe,
// devolve ./relatorios como caminho padrão.
import fs from "node:fs";
import path from "node:path";

function temPdf(dir: string): boolean {
  try {
    return fs.readdirSync(dir).some((n) => n.toLowerCase().endsWith(".pdf"));
  } catch {
    return false;
  }
}

export function getRelatoriosDir(): string {
  const candidatos = [
    process.env.RELATORIOS_DIR
      ? path.resolve(process.env.RELATORIOS_DIR)
      : null,
    path.resolve(process.cwd(), "relatorios"),
    path.resolve(process.cwd(), "..", "relatorios"),
  ].filter((c): c is string => Boolean(c));

  // 1ª preferência: existe e tem PDFs.
  for (const c of candidatos) {
    if (fs.existsSync(c) && temPdf(c)) return c;
  }
  // 2ª: existe (mesmo vazia).
  for (const c of candidatos) {
    if (fs.existsSync(c)) return c;
  }
  // 3ª: padrão.
  return candidatos[candidatos.length - 1] ?? path.resolve(process.cwd(), "relatorios");
}
