# DESCRIÇÃO DO PROJETO — Relatórios de Produção (offline)

> Documento de referência para entender o app por inteiro. Se você (humano ou IA)
> precisar retomar o trabalho, comece por aqui.

## 1. Objetivo

Aplicação **100% offline** (sem internet, sem nuvem, sem backend remoto) para:

1. Usar os PDFs de uma **pasta como fonte de dados** (modelo "MAPA DE PRODUÇÃO
   POR DATA" da *Indústria de Forjados São Romão Ltda*).
2. **Ler os PDFs com precisão absoluta**, sem margem de erro (ver §4).
3. **Mapear cada produto a um supervisor** (config salva em arquivo no disco).
4. **Gerar relatórios/análises** sobre os dados (por supervisor, por produto,
   consolidado de vários meses).

Segurança **não** é prioridade (uso local, uma única pessoa).

## 2. Arquitetura (resumo)

- **Fonte de dados = pasta de PDFs.** Ao abrir o app, o **servidor** lê a pasta,
  faz o parsing de cada PDF (Node + pdf.js) e entrega os dados prontos via
  `GET /api/dados`. Botão *Atualizar* relê a pasta. A tela *Arquivos* permite
  **enviar** (`POST /api/upload`), **baixar** (`GET /api/arquivo`) e **remover**
  (`DELETE /api/upload`) PDFs — mas a pasta continua sendo a única "verdade":
  nada é guardado em banco.
- **Configuração = arquivo no disco** (`dados/config.json`): supervisores, o
  mapa produto→supervisor e as famílias. Lido/gravado por `GET/POST /api/config`.
  **Os dados de configuração não usam localStorage** — assim não se perdem ao
  trocar de navegador e não precisa reconfigurar. (O `localStorage` é usado só
  para uma preferência de UI: a sidebar escondida — ver §7.)
- **Sem banco de dados.** Só arquivos locais (PDFs + 1 JSON).

### Stack
- **Next.js 14 (App Router) + React 18 + TypeScript** — roda local via
  `npm run dev` ou `npm run build && npm start` (servidor Node local = offline).
- **Tailwind CSS**.
- **pdfjs-dist** (build *legacy*) rodando **no servidor (Node)**. Declarado em
  `next.config.mjs` como `serverComponentsExternalPackages` para não ser
  empacotado pelo webpack.

## 3. Modelo do PDF (entrada)

- 1ª linha: título `MAPA DE PRODUÇÃO POR DATA`.
- 2ª linha: período `De: 01/05/2026 - Até: 31/05/2026`.
- Tabela `COD | PRODUTO | PRODUÇÃO`:
  - `COD`: 3–5 dígitos (na prática 4, ~1700–2090).
  - `PRODUTO`: nome (pode conter números, ex.: `ALAVANCA REDONDA 1" X 1 50M`).
  - `PRODUÇÃO`: inteiro.
- Rodapé por página (emissão, empresa, "Página x/y") — ignorado.
- Última linha: `TOTAL PRODUZIDO NO PERÍODO  <número>`.

Convenção de nome: **`PRODUÇÃO <mês> <ano>.pdf`** (ex.: `PRODUÇÃO MAI 26.pdf` =
maio/2026). Cada PDF tem **132 produtos**.

## 4. Leitura "sem margem de erro" — como é garantido

Duas conferências automáticas, mostradas por arquivo na tela **Arquivos**:

### 4.1. Checksum do total (prova matemática)
O parser (`src/lib/parseCore.ts`):
1. Recebe cada fragmento de texto **com coordenadas (x, y)** (extraídas no
   servidor por `src/lib/server/parsePdfNode.ts`).
2. Agrupa em **linhas** pela coordenada Y (tolerância 3pt), ordena por X.
3. Em cada linha: 1º token numérico = `COD`, último = `PRODUÇÃO`, meio = `PRODUTO`.
4. **Soma as produções e compara com o `TOTAL PRODUZIDO NO PERÍODO` impresso.**
   Igual → `conferido = true` (selo verde). Diferente → selo vermelho + aviso.

> Validado pelos PDFs da pasta (`npm run verificar`): para cada arquivo,
> calculado == impresso. Os 36 PDFs fictícios de demonstração (2023–2025)
> conferem todos.

### 4.2. Conferência nome × período
Mês/ano do **nome** (`PRODUÇÃO MAI 26`) × **período** da 2ª linha (`01/05/2026`).
Diverge → alerta de "arquivo trocado". Lógica em `src/lib/competencia.ts`.

## 5. Pasta dos PDFs

Resolução em `src/lib/server/relatoriosDir.ts` — usa a 1ª que **existe e tem PDFs**:
1. env `RELATORIOS_DIR` (se definida);
2. `./relatorios` (subpasta do projeto) — **onde os PDFs estão hoje**;
3. `../relatorios` (pasta irmã).

## 6. Regra dos supervisores

- Supervisores são **só nomes** (sem cadastro/login), cada um com uma cor.
  CRUD completo na tela *Supervisores*.
- **Cada produto precisa ter um supervisor.** O app destaca/conta os sem
  atribuição: badge vermelho no menu, banners de alerta, linhas vermelhas e
  filtro "Sem supervisor" na tela *Produtos*, e grupo "Sem supervisor" nos
  *Relatórios*.
- O mapa `COD → supervisorId` vale para todos os meses (produto novo aparece
  pendente; produto já mapeado já vem atribuído mesmo em meses novos).

## 7. Telas

> A raiz (`/`) **redireciona** para os Relatórios (a antiga tela "Início" foi
> removida) — redirect declarado em `next.config.mjs`.
>
> **Navegação** (`Sidebar.tsx`): menu lateral **fixo** (sticky, altura da tela,
> sem scrollbar) com os itens em **ordem alfabética**. Pode ser **escondido/
> mostrado** por um botão; a preferência fica em `localStorage`
> (`sr_sidebar_oculta`) e, quando escondido, a classe `body.sb-oculta` abre
> espaço para o botão flutuante não cobrir o conteúdo.

- **Apresentação (`/apresentacao`)**: modo deck em tela cheia (tema escuro) para
  reuniões, montado a partir dos mesmos dados dos Relatórios.
- **Arquivos (`/arquivos`)**: lista os PDFs da pasta-fonte, com as 2
  conferências por arquivo; botões *Atualizar* (relê a pasta), *Enviar PDF(s)*
  (upload), além de *baixar*/*remover* por arquivo.
- **Produtos (`/produtos`)**: tabela de todos os produtos; **checkbox** +
  atribuição em lote, atribuição individual por linha, busca/filtros; aplica a
  regra "sem supervisor".
- **Supervisores (`/supervisores`)**: CRUD (criar/renomear/recolorir/excluir).
- **Relatórios (`/relatorios`)**: escolhe 1 mês ou vários (padrão: **últimos 12
  meses**); KPIs e destaques; **evolução** (barras + média + tendência);
  **sazonalidade** (média por mês); **mapa de calor** mês × ano; produção
  **por supervisor** (donut + %) e **por família**; top produtos; maiores
  variações; análise por produto; **exportar CSV** e **imprimir** (A4).

## 8. Estrutura de pastas

```
relatorios_pai/
├─ relatorios/                 # FONTE: PDFs (PRODUÇÃO <mês> <ano>.pdf)
├─ dados/config.json           # CONFIG: supervisores + mapa (gerado pelo app)
├─ scripts/
│  ├─ verificar-parse.mjs      # valida o parser contra os PDFs da pasta
│  └─ gerar-dados-ficticios.mjs# gera os 36 PDFs de demonstração + config.json
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx            # layout + StoreProvider + Sidebar
│  │  ├─ (raiz /)              # redireciona p/ /relatorios (next.config.mjs)
│  │  ├─ arquivos/page.tsx
│  │  ├─ produtos/page.tsx
│  │  ├─ supervisores/page.tsx
│  │  ├─ relatorios/page.tsx
│  │  ├─ apresentacao/page.tsx
│  │  └─ api/
│  │     ├─ dados/route.ts     # lê+parseia a pasta (cache por mtime)
│  │     ├─ config/route.ts    # GET/POST do config.json
│  │     ├─ upload/route.ts    # POST envia / DELETE remove um PDF
│  │     └─ arquivo/route.ts   # GET baixa um PDF da pasta
│  ├─ components/
│  │  ├─ Store.tsx             # contexto global (consome as APIs)
│  │  ├─ Sidebar.tsx
│  │  └─ ui.tsx
│  └─ lib/
│     ├─ types.ts
│     ├─ parseCore.ts          # parsing PURO (sem pdf.js) + checksum
│     ├─ competencia.ts        # mês/ano + conferência nome×período
│     ├─ format.ts
│     └─ server/
│        ├─ relatoriosDir.ts   # resolve a pasta dos PDFs
│        ├─ parsePdfNode.ts    # pdf.js (Node) -> parseCore
│        └─ configFile.ts      # ler/gravar dados/config.json
└─ DESCRICAO.md (este arquivo) / README.md
```

## 9. APIs locais

- `GET /api/dados` → `{ dir, existe, relatorios: RelatorioImportado[] }`. Faz o
  parsing de todos os PDFs (cache em memória por caminho+mtime). Cada relatório
  traz itens, totais, `conferido`, `nomeConferido`, `competencia`, `avisos`.
- `GET /api/config` → `{ supervisores, mapa, familias? }` (de `dados/config.json`).
- `POST /api/config` (body `{ supervisores, mapa }`) → grava o arquivo. As
  `familias` são preservadas do arquivo atual (cadastro read-only do gerador).
- `POST /api/upload` (multipart `arquivos`) → salva PDFs na pasta (rejeita mapas
  consolidados/multi-mês). `DELETE /api/upload` (body `{ nome }`) → remove um PDF.
- `GET /api/arquivo?nome=...` → baixa um PDF da pasta (download).

## 10. Modelo de dados

- `Supervisor`: `{ id, nome, cor }`.
- `mapa`: `{ [cod]: supervisorId }`.
- `familias` (opcional): `{ [cod]: nomeFamília }` — cadastro de categoria do
  produto, usado na análise "por família" dos Relatórios.
- `RelatorioImportado` (derivado do PDF): id/nomeArquivo, titulo, periodoDe/Ate,
  itens `{cod, produto, producao}[]`, totalImpresso, totalCalculado, conferido,
  competencia "MM/AAAA", nomeConferido, avisos, importadoEm (mtime do arquivo).

`dados/config.json` (gitignored) é a persistência. Para "backup"/migração, basta
copiar esse arquivo.

## 11. Como rodar

App **100% offline** (servidor Node local, sem internet). Uso típico:
```bash
npm install            # 1ª vez
npm run build          # 1ª vez (ou após mudar o código)
npm start              # sobe em http://localhost:3000; fechar o terminal desliga
```

Desenvolvimento:
```bash
npm install
npm run dev          # http://localhost:3000
# ou produção local:
npm run build && npm start
npm run verificar    # confere a leitura de todos os PDFs da pasta
npm run gerar-dados  # (re)gera os 36 PDFs fictícios + dados/config.json
```

### Dados de demonstração (portfólio)

O app é uma solução real para a **Indústria de Forjados São Romão** (ver §1).
Para publicar como portfólio **sem expor a produção real**, este repositório usa
um conjunto de dados fictício: `scripts/gerar-dados-ficticios.mjs` gera **3 anos
(36 meses, 2023–2025)** de mapas de produção **inventados** (com um nome de
empresa genérico nos PDFs) — **130 produtos** em **10 famílias**, mapeados a
**3 supervisores** — escrevendo os PDFs no mesmo formato que o parser lê e o
`dados/config.json` já preenchido. A geração é **determinística** (PRNG semeado)
e a variação é realista: base por produto × **sazonalidade** mensal ×
**tendência** anual × ruído. Nenhum dado real de produção é usado.

## 12. Decisões e pontos de atenção

- **Consolidação multi-mês**: "Consolidado" soma a produção por produto em todos
  os meses presentes na pasta. Tirar um PDF da pasta + *Atualizar* o remove.
- **pdf.js no servidor**: precisa de `Uint8Array` puro (Buffer é recusado) — por
  isso `parsePdfNode` usa `Uint8Array.from(buffer)`. E `pdfjs-dist` é
  `serverComponentsExternalPackages` para não quebrar no bundling.
- **Acentos no nome**: tratados; no terminal Windows o nome pode "aparecer"
  estranho, mas o conteúdo (UTF-8) está correto.
- **Sem export estático**: as APIs leem o disco; roda com o servidor Node do
  Next (continua offline).

## 13. Histórico de requisitos do usuário

1. App Next.js, 100% offline; ler relatórios PDF (`PRODUÇÃO MAI 26.pdf`).
2. Precisão **absoluta** → checksum do total impresso.
3. Tabela **produto → responsável/supervisor**, salva localmente.
4. Gerar relatórios.
5. "Responsável" → **supervisor** (só nomes, CRUD); **nenhum produto sem
   supervisor** (avisar).
6. PDFs na **pasta** `relatorios/` e nome `PRODUÇÃO <mês> <ano>`; **data do
   período deve conferir** com o nome → conferência implementada.
7. **A pasta é a própria fonte de dados** (parsing no servidor, sem importar);
   "Produtos" vira só uma interface (checkbox + atribuir supervisor + aviso dos
   sem atribuição); **configs salvas em JSON no disco** (`dados/config.json`).
8. **Relatórios** com export **PDF A4** (`window.print` + CSS `@page`), seletor
   de meses (grade 12) com atalhos trimestre/semestre, comparativos
   (matriz por mês, variação), linguagem simples (usuário final ~55 anos).
9. **Produtos em ordem crescente por código**; páginas em **largura total**
   (responsivas só para monitores).
10. *(Removidos depois)* o botão **Abrir pasta** e o atalho **`INICIAR.bat`** —
    o app é iniciado pelos comandos `npm` (ver §11), continuando 100% offline.
```
