# Relatórios de Produção (offline)

App **100% offline** que usa os PDFs de produção de uma pasta como **fonte de
dados**, deixa você definir o **supervisor** de cada produto e gera análises.
Roda localmente, sem internet.

> Descrição técnica completa em **[DESCRICAO.md](./DESCRICAO.md)**.

## Como rodar

```bash
npm install
npm run dev
```

Abra **http://localhost:3000**. (Produção local: `npm run build && npm start`.)

## Onde colocar os PDFs

Na pasta **`relatorios/`** (dentro do projeto). Nome no padrão
**`PRODUÇÃO <mês> <ano>.pdf`** — ex.: `PRODUÇÃO MAI 26.pdf`.

> Adicionou um mês? Solte o PDF na pasta e clique em **Atualizar** na tela
> *Arquivos*. (Dá para apontar outra pasta com a variável `RELATORIOS_DIR`.)

## Como funciona

- **Arquivos** — mostra os PDFs lidos e confere cada um de duas formas:
  - **Total**: soma dos itens × `TOTAL PRODUZIDO NO PERÍODO` impresso no PDF.
  - **Nome**: mês/ano do arquivo × período (2ª linha) do PDF.
- **Supervisores** — cadastre os nomes (CRUD).
- **Produtos** — marque produtos e atribua um supervisor (individual ou em
  lote). O app avisa enquanto houver **produto sem supervisor**.
- **Relatórios** — produção por supervisor, por produto e consolidado de vários
  meses; exporte CSV ou imprima.

## Onde ficam os dados

- PDFs: pasta `relatorios/` (a fonte).
- Supervisores + atribuições: **`dados/config.json`** (no disco). É só copiar
  esse arquivo para fazer backup ou migrar de máquina. Nada fica preso ao
  navegador.

## Verificar a leitura dos PDFs

```bash
npm run verificar
```

Lê todos os PDFs da pasta e confirma que o total calculado bate com o impresso.
