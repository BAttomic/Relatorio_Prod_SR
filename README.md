# Relatórios de Produção — Ferramentas São Romão (offline)

Solução **real** criada para a **Indústria de Forjados São Romão** (*Ferramentas
São Romão* — Dom Silvério/MG), fabricante de ferramentas forjadas. O gerente de
produção precisava **ler os relatórios de produção (PDF)** e **apresentá-los**;
o app faz isso: usa os PDFs de uma pasta como **fonte de dados**, mapeia cada
produto a um **supervisor**, gera as análises e ainda tem um **modo
apresentação**. Tudo **100% offline**, num servidor local, sem internet.

> Para publicar como portfólio, o repositório traz um **conjunto de dados
> fictício** (números e produtos inventados) — nenhum dado real de produção da
> empresa é exposto. Descrição técnica completa em **[DESCRICAO.md](./DESCRICAO.md)**.

## Como abrir

O app roda **100% offline**, num servidor Node local (sem internet). Só precisa
do [Node.js](https://nodejs.org) instalado uma vez na máquina.

```bash
npm install            # só na 1ª vez
npm run build          # só na 1ª vez (ou após atualizar o código)
npm start              # sobe o app; deixe a janela aberta enquanto usa
```

Abra **http://localhost:3000**. Para desligar, feche a janela do terminal
(Ctrl+C).

> **Desenvolvimento:** `npm run dev` (recompila a cada alteração).

## Dados de demonstração (portfólio)

Para mostrar o app publicamente **sem expor a produção real** da São Romão, o
repositório vem com **3 anos de dados fictícios** (36 PDFs, 2023–2025): produtos,
códigos e números **inventados** (e um nome de empresa genérico nos PDFs), porém
com a **mesma lógica** do negócio — produtos de indústria em **famílias**,
números variados e variação realista (sazonalidade mensal + tendência anual):

```bash
npm run gerar-dados   # recria relatorios/*.pdf + dados/config.json (determinístico)
```

> Os números são reproduzíveis (semente fixa): rodar de novo gera exatamente os
> mesmos dados. Veja `scripts/gerar-dados-ficticios.mjs`.

## Onde colocar os PDFs

Na pasta **`relatorios/`** (dentro do projeto). Nome no padrão
**`PRODUÇÃO <mês> <ano>.pdf`** — ex.: `PRODUÇÃO MAI 26.pdf`.

> Na tela **Arquivos** você **envia PDFs** pelo botão *Enviar PDF(s)* (ou solta
> os arquivos direto na pasta `relatorios/` e clica em **Atualizar**). Também dá
> para **baixar** ou **remover** cada PDF pela própria tela, e apontar outra
> pasta com a variável `RELATORIOS_DIR`.

## Como funciona

As telas ficam no **menu lateral** (em ordem alfabética). O menu é fixo e pode
ser **escondido/mostrado** pelo botão no topo — a escolha fica salva.

- **Apresentação** — modo tela cheia (deck) para reuniões.
- **Arquivos** — mostra os PDFs lidos e confere cada um de duas formas:
  - **Total**: soma dos itens × `TOTAL PRODUZIDO NO PERÍODO` impresso no PDF.
  - **Nome**: mês/ano do arquivo × período (2ª linha) do PDF.
- **Produtos** — marque produtos e atribua um supervisor (individual ou em
  lote). O app avisa enquanto houver **produto sem supervisor**.
- **Relatórios** — escolha o período (padrão: **últimos 12 meses**) e veja KPIs,
  **evolução** mensal, **sazonalidade**, **mapa de calor** mês × ano, produção
  **por supervisor** e **por família**, ranking de produtos e variações; exporte
  **CSV** ou **imprima em PDF**.
- **Supervisores** — cadastre os nomes (CRUD).

> A página inicial (`/`) abre direto nos **Relatórios**.

## Onde ficam os dados

- PDFs: pasta `relatorios/` (a fonte).
- Supervisores, atribuições e famílias dos produtos: **`dados/config.json`** (no
  disco). É só copiar esse arquivo para fazer backup ou migrar de máquina. Nada
  fica preso ao navegador.

## Verificar a leitura dos PDFs

```bash
npm run verificar
```

Lê todos os PDFs da pasta e confirma que o total calculado bate com o impresso.
