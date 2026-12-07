# Registro de tempo

Log de sessoes. Cada entrada usa horario de Brasilia (BRT, UTC-3). Serve para sempre sabermos o que foi feito e onde paramos. Tempo e fator determinante no projeto.

Marcos do projeto:
- Marco zero: 10/06/2026 12:14 BRT (quarta).
- Apresentacao do front ao cliente: 15/06/2026 (segunda).
- Meta de finalizacao (~30 dias apos a apresentacao): por volta de 15/07/2026.
- Teto total (2 meses): ~10/08/2026.

---

## 10/06/2026 12:14 BRT (quarta) -- inicio do projeto, Sprint 0

Responsavel: Fabio (unico dev e lider).

Feito nesta sessao:
- Definido o plano e a stack: monorepo pnpm, frontend Next.js 15 (App Router) + TS + Tailwind, backend Payload CMS (a partir da Sprint 1).
- Criada a base do monorepo (pnpm-workspace, package.json raiz, .gitignore, .env.example, README).
- Atualizada a secao de stack no CLAUDE.md.
- Criado o registro de tempo e os cards da Sprint 0.

Onde paramos / proximo passo:
- Em andamento o scaffold do frontend Next.js e a montagem das telas do wireframe (cards S00-02 em diante).

Pendencias com o responsavel:
- Definir identidade git oficial (nome/email) antes do primeiro commit (CLAUDE.md regra 9). Git ainda nao inicializado.
- Sem push ate autorizacao explicita.

---

## 10/06/2026 12:48 BRT (quarta) -- Sprint 0 concluida (wireframe)

Feito nesta sessao:
- Frontend Next.js 15 + TS + Tailwind montado e rodando. Layout base (header com busca e menu de categorias, footer).
- Telas: Home, Catalogo com filtros e busca, PDP com variacao de cor e adicionar ao orcamento, Carrinho de orcamento com formulario, Tela de confirmacao com WhatsApp, Login e Painel do revendedor (precos, estoque, fechamento, historico, cadastro/entrega, uploads, notas), institucionais (Quem Somos, SAC com seletor de motivo, Contato, Revendedores, Catalogos, Blog lista e post).
- Cards S00-01 a S00-11 marcados como concluidos.
- Banco definido pelo responsavel: Supabase (Postgres) para o MVP. Na Sprint 1, Payload usa o adapter Postgres apontando para o Supabase.
- Verificacao: pnpm install ok (19s); build de producao ok (30 rotas, lint e tipos validos); smoke test HTTP 200 em Home, Catalogo, PDP, Orcamento, Login e Painel do revendedor, SAC e Blog.

Como rodar:
- pnpm nao esta instalado global nesta maquina. Usar via corepack: `corepack pnpm@9.12.0 install` e `corepack pnpm@9.12.0 --filter frontend dev`. Sobe em http://localhost:3000. Alternativa: habilitar o pnpm global com `corepack enable` (requer permissao de admin no Windows).

Onde paramos / proximo passo:
- Sprint 0 pronta para apresentacao de segunda (15/06). Aguardando feedback do cliente para priorizar a Sprint 1 (fundacao do backend Payload + Supabase: modelagem de produtos, categorias, variacoes, banners, blog, revendedores, seed e painel admin).

Pendencias com o responsavel:
- Identidade git oficial (nome/email) antes do primeiro commit. Git ainda nao inicializado, sem push.

---

## 10/06/2026 13:29 BRT (quarta) -- publicacao e deploy via GitHub Actions

Feito nesta sessao:
- Repositorio publicado em https://github.com/CTAdigital12/bbbrindes (branch base master). Sprint 0 mergeada na master via PR #1.
- Configurado deploy do wireframe por GitHub Actions no GitHub Pages.
- Frontend ajustado para export estatico (output: export): catalogo passou a ler a query string no client (useSearchParams + Suspense), basePath /bbbrindes para o Pages, trailingSlash e images.unoptimized.
- Workflow .github/workflows/deploy.yml: build do export e deploy no Pages a cada push na master (e manual via workflow_dispatch).
- Verificacao: build de export ok (30 rotas, Exporting 3/3), basePath /bbbrindes aplicado nos assets.

Onde paramos / proximo passo:
- Abrir PR de chore/deploy-github-pages para master. Apos o merge, o Actions publica.
- URL prevista: https://ctadigital12.github.io/bbbrindes/
- Acao manual no GitHub (uma vez): em Settings > Pages, definir Source = GitHub Actions (o workflow tenta habilitar automaticamente via configure-pages enablement; se a org bloquear, fazer manual).

---

## 10/06/2026 15:23 BRT (quarta) -- troca do deploy para a Vercel

Contexto: o GitHub Pages no plano free exige repo publico, e o repo e privado. Decidido (com o responsavel) publicar na Vercel, que aceita repo privado, da URL gratuita *.vercel.app e ja serve para SSR nas proximas sprints. Time pago da Vercel ja existente.

Feito nesta sessao:
- output: export do Next passou a ser condicional (so com STATIC_EXPORT=true). Build padrao volta a ser Next nativo, servido na raiz (sem basePath). Verificado: build ok, rotas estaticas/SSG.
- Removido o workflow .github/workflows/deploy.yml (deploy do Pages), que ficaria falhando a cada push na master.
- README com o passo a passo do deploy na Vercel (Root Directory = frontend, branch de producao master).

Onde paramos / proximo passo:
- Abrir PR de chore/deploy-vercel para master e mergear.
- Na Vercel: importar CTAdigital12/bbbrindes, Root Directory = frontend, deploy. A URL *.vercel.app vai para o cliente. Dominio proprio (os ja existentes no time) fica opcional para depois.

---

## 10/06/2026 15:40 BRT (quarta) -- rollback para o GitHub Pages

Decisao do responsavel: deixar a Vercel em standby e publicar agora pelo GitHub Pages. O repo foi tornado publico, o que destrava o Pages no plano free.

Feito nesta sessao:
- Restaurado o estado de deploy do Pages a partir do commit 86db521: workflow .github/workflows/deploy.yml (com o fix do pnpm) e frontend/next.config.mjs com output: export e basePath /bbbrindes via env.
- README revertido para o estado pre-Vercel.
- A branch chore/deploy-vercel fica preservada no remoto para retomar a Vercel quando o cliente aprovar (ai entra o dominio proprio e o modo SSR).

Onde paramos / proximo passo:
- Mergear chore/rollback-deploy-pages na master. O push dispara o workflow.
- Com o repo publico, habilitar Pages: Settings > Pages > Source = GitHub Actions (o configure-pages tenta habilitar sozinho; em repo publico costuma funcionar). Se a primeira run falhar so no Pages, re-rodar apos habilitar.
- URL: https://ctadigital12.github.io/bbbrindes/

---

## 10/06/2026 17:12 BRT (quarta) -- integracao com o Trello

Deploy do Pages confirmado no ar (apos liberar Workflow permissions = Read and write e Pages Source = GitHub Actions).

Feito nesta sessao:
- Criado script scripts/trello-sync.mjs (Node, sem dependencias): le os cards das sprints (docs/sprints/**/S*.md), cria listas por status (A Fazer, Em Andamento, Concluido) e cria cada card com descricao e checklist. Idempotente na criacao (nao duplica pelo codigo S00-xx). Por ora e create-only (nao atualiza card existente).
- Script trello:sync no package.json raiz (node --env-file=.env).
- .env local criado (gitignored) para o responsavel preencher TRELLO_API_KEY e TRELLO_TOKEN. .env.example atualizado com a secao Trello e DATABASE_URI ajustado para Supabase/Postgres.
- Parsing dos cards validado contra os arquivos reais (codigo, status, descricao e checklist corretos).
- Board: https://trello.com/b/dAiTB3Ff/bbbrindesproject (TRELLO_BOARD_ID=dAiTB3Ff).

Sobre cadastro de SKUs (discutido): nao sao 1200 cards. SKUs sao dado, importados via script na Sprint 2 a partir de planilha/export ou, em ultimo caso, scrape do site atual. Aguardando o responsavel confirmar a fonte dos dados do catalogo.

Sync executado: 11 cards da Sprint 0 criados no board, na lista Concluido 🎉, com checklist. Ajuste: o match de listas passou a normalizar nome (sem acento/emoji) para usar as listas que ja existem no board (Backlog, Design, A Fazer, Em andamento, Revisao de codigo, Fase de teste, Concluido 🎉) em vez de criar duplicata. Uma lista duplicada criada por engano foi arquivada e os cards movidos para a correta.

Onde paramos / proximo passo:
- Abrir PR de feature/trello-sync para master.
- Decidir a fonte da verdade de status (Trello x arquivos) antes de evoluir o script para update.

---

## 12/06/2026 11:58 BRT (sexta) -- area do lojista no wireframe (S00-12)

Ainda na fase de wireframe (sem apresentar ao cliente). Adicionada a opcao do lojista cadastrar produto.

Feito nesta sessao:
- Area do lojista (mock, sem auth/backend): pagina /gestao com lista de produtos mostrando origem (Importado x Manual) e botao Adicionar produto; pagina /gestao/novo com formulario amigavel (nome, categoria, material, descricao, aplicacoes, variacoes de cor, faixa de preco, personalizavel, imagens placeholder).
- Produtos manuais persistem em localStorage (frontend/src/lib/lojista.ts), aparecem na lista e podem ser removidos. Aviso explicito de que import nao apaga manuais.
- Acesso pelo rodape (link Area do lojista). Card S00-12 criado.
- Build ok (32 rotas, /gestao e /gestao/novo estaticas).

Onde paramos / proximo passo:
- Abrir PR de feature/wireframe-gestao-produtos para master (apos merge, o deploy do Pages atualiza, se a branch do Trello e esta entrarem na master).
- Decisoes de arquitetura do catalogo real (origem unica com marcacao, gestao via Payload, nopCommerce so como fonte de import) seguem pendentes para a Sprint 1/2, fora do escopo do wireframe.

---

## 12/06/2026 16:19 BRT (sexta) -- ajuste de papeis das areas (admin x revendedor)

Pedido do responsavel: deixar claro que a area antes chamada "lojista" e a administracao do site todo (cadastra produtos e SKUs), e que a area do revendedor puxa esses produtos e SKUs da lista geral do site.

Feito nesta sessao:
- Botao da tabela do revendedor renomeado para "Adicionar ao pedido" (era so "Adicionar", ambiguo).
- Area /gestao renomeada para "Administracao do site" / "Produtos e SKUs" (cabecalho, formulario, link do rodape "Admin do site"). Variacoes de cor rotuladas como SKU.
- Painel do revendedor passou a puxar o catalogo unificado: produtos do catalogo geral mais os cadastrados na administracao (marcados como Novo, com preco por faixa). A aba Pedido usa esse catalogo unificado. Isso demonstra o vinculo admin -> lista geral -> revendedor.
- Build ok (32 rotas).

Onde paramos / proximo passo:
- Branch fix/clareza-revendedor-pedido reune o ajuste de rotulo e o ajuste de papeis. Abrir/atualizar o PR para master.
- Seguem pendentes os merges do PR do Trello e a decisao de fonte dos dados do catalogo (Sprint 1/2).

---

## 17/06/2026 14:32 BRT (quarta) -- MARCO: revisao do Plinio (bbbrindes) sobre o wireframe

Marco de referencia. A apresentacao ao cliente ocorreu em 15/06; o Plinio (representante da bbbrindes) revisou e enviou comentarios em 17/06. Removido o selo flutuante de wireframe (PR #10). Adicionada ao CLAUDE.md a regra de registro de tempo (secao "Registro de tempo", itens 24 a 26).

Resumo dos pedidos do Plinio (detalhe completo vai para o plano da v2 do wireframe):
- Home: banners rotativos (3+, tamanhos variados); barra de categorias sem scroll horizontal (estilo iFood, 2 linhas); destaques em 1 linha de 4 + "ver todos", itens randomicos (pool de 12); remover tag "Personalizavel" (todos sao); remover secao "Linhas de produto" (replica categorias) e por no lugar secao sazonal/campanhas (~12 itens, destino de LP); manter beneficios e blog; tirar o destaque grande do revendedor e mandar para o rodape; adicionar Cases/prova social e clipping de imprensa; reforcar institucional (forca do Grupo BB).
- Navegacao: logo clicavel abrindo submenu com a arvore (institucional, quem somos, categorias, resumo da home); acesso ao institucional no topo, nao so no rodape. Rodape com quem somos, blog, catalogos, revendedores, area do revendedor, contato, cases, clipping.
- PDP: adicionar video; trocar cor muda imagem; remover "personalizavel" e provavelmente "aplicacoes"; manter descricao, categoria, cores, quantidade e adicionar ao orcamento.
- Identidade visual: alinhar ao catalogo 2026/27 (Plinio enviara o catalogo final apos revisao interna); a versao visual revisada do site sai depois disso. Por ora, mudancas estruturais com tema neutro.

Onde paramos / proximo passo:
- Entrar em plan mode e detalhar o plano da v2 do wireframe incorporando a revisao.

---

## 17/06/2026 16:17 BRT (quarta) -- Sprint 1 iniciada: cards + grupo Home

Plano da v2 aprovado. Versionamento SemVer adotado (master em 0.1.2; Sprint 1 fecha em 0.2.0). Credencial git resolvida por repositorio (useHttpPath + usuario na URL do remote).

Feito nesta sessao:
- Criados os 14 cards da Sprint 1 (docs/sprints/sprint-01, S01-01 a S01-14, um por topico do Plinio) e sincronizados ao board do Trello (lista A Fazer).
- Grupo Home implementado (cards S01-01, 03, 04, 05, 06, 07): carrossel de banners rotativo (BannerCarousel), destaques em 1 linha randomica de um pool de 12 (DestaquesRandom), remocao da tag e do filtro "Personalizavel" e exibicao de tags reais (Ecologico via tagsDoProduto), secao de campanhas sazonais (~12, com landing /campanha/[slug]) no lugar de "Linhas de produto", diferenciais viraram links, e remocao da faixa grande de revendedor da home.
- Build ok. Tema neutro mantido (identidade visual 2026/27 segue pendente do catalogo, card S01-14 bloqueado).

Onde paramos / proximo passo:
- PR feature/sprint-01-home (inclui os cards da sprint + grupo Home) para master.
- Proximos grupos em sequencia: Navegacao (S01-02, 11, 12), Conteudo (S01-08, 09, 10), PDP (S01-13). Bump para 0.2.0 ao fechar.

---

## 17/06/2026 17:02 BRT (quarta) -- Sprint 1: grupo Navegacao

Feito nesta sessao (cards S01-02, S01-11, S01-12, todos concluidos):
- S01-02 barra de categorias sem scroll: CategoryMenu reescrito como grid estilo iFood (icone placeholder + label), ate 2 linhas no desktop (md:grid-cols-6) e menos colunas no mobile, sem overflow-x.
- S01-11 logo com submenu: novo componente client LogoMenu com dropdown acessivel (aria-expanded/haspopup, fecha no Escape com retorno de foco ao botao e no clique fora). Arvore: pagina inicial, grupo Institucional (quem somos, revendedores, catalogos, blog, contato, sac) e grupo Categorias. Header passou a usar LogoMenu no lugar do link fixo. Institucional agora acessivel no topo, nao so no rodape.
- S01-12 rodape reorganizado: grupos Institucional, Revenda (inclui area do revendedor) e Imprensa (cases, clipping), mantendo contato e versao. Criadas paginas placeholder /cases e /clipping para os links nao quebrarem; o conteudo real fica nos cards S01-08 e S01-09 (grupo Conteudo).

Verificacao:
- Build de export ok (46 rotas, agora com /cases e /clipping; lint e tipos validos; Exporting 3/3).
- Smoke HTTP no dev server: 200 em /, /cases, /clipping, /catalogo, /quem-somos.
- Pendente: validacao visual interativa no browser (abrir o submenu da logo, conferir as 2 linhas das categorias e o rodape) antes do merge.

Ajuste pos-revisao do Fabio (mesma sessao):
- O Fabio apontou que a barra de categorias estilo iFood (S01-02) ficou redundante com a secao "Categorias" do corpo da Home (ambas icone + label, alem do submenu da logo). Decisao: a faixa estilo iFood fica so na Home; a barra global saiu do Header e o CategoryMenu.tsx foi removido. A secao da Home virou o estilo iFood sem moldura. Categorias em outras paginas ficam no submenu da logo (S01-11) e nos filtros do catalogo. Build de export ok apos o ajuste.

Onde paramos / proximo passo:
- Branch feature/sprint-01-navegacao com o grupo Navegacao (commit do grupo + commit do ajuste da Home). PR para master e push aguardam autorizacao do Fabio.
- Proximo grupo: Conteudo (S01-08 cases, S01-09 clipping, S01-10 institucional reforcado), que preenche o conteudo real das paginas placeholder. Depois PDP (S01-13). Fechar a sprint em 0.2.0.

---

## 17/06/2026 19:01 BRT (quarta) -- fechamento do dia: Navegacao mergeada

Grupo Navegacao revisado pelo Fabio no browser e mergeado na master via PR #15 (commits 6736b95 e a0af3f1). O push na master dispara o deploy do Pages.

Resumo do dia (Sprint 1):
- Grupo Home ja estava mergeado (PR #13) no inicio do dia.
- Grupo Navegacao concluido e mergeado: S01-02 categorias estilo iFood sem scroll (consolidada so na Home apos a revisao, barra global do Header removida e CategoryMenu deletado), S01-11 LogoMenu com submenu acessivel (Escape, clique fora) levando o institucional ao topo, S01-12 rodape em grupos Institucional/Revenda/Imprensa. Paginas placeholder /cases e /clipping criadas para nao quebrar os links do rodape.
- Incidente resolvido: o erro "Cannot find module './888.js'" no dev era cache stale do .next (dev server orfao no Windows somado a builds de export por cima da mesma pasta). Corrigido limpando .next/out e reiniciando o dev. Licao registrada para nao repetir.

Verificacao: build de export ok (46 rotas, lint e tipos validos, Exporting 3/3); smoke HTTP 200 em /, /cases, /clipping, /catalogo; _not-found serve 404 corretamente.

Pendencias para 18/06 (amanha):
- Grupo Conteudo: S01-08 cases (depoimentos, logos de clientes, resultados), S01-09 clipping (materias com veiculo, data e link), S01-10 institucional reforcado (forca do Grupo BB). Preenche os placeholders /cases e /clipping. Branch a partir da master atualizada.
- Depois: grupo PDP (S01-13 video, trocar cor muda imagem, remover personalizavel e aplicacoes). S01-14 identidade visual segue BLOQUEADO ate o catalogo 2026/27 do Plinio.
- Trello: mover S01-02, S01-11 e S01-12 para Concluido e marcar o checklist (depende das credenciais TRELLO_API_KEY/TOKEN no .env; o sync e create-only).
- Ao fechar a sprint, bump de versao para 0.2.0.
- Opcional: podar branches locais ja mergeadas (sprint-00, sprint-01-home, chore antigos) quando autorizado.

Onde paramos: master em 348011c, grupo Navegacao mergeado. Proximo passo amanha: iniciar o grupo Conteudo a partir da master atualizada.

---

## 18/06/2026 11:19 BRT (quinta) -- Sprint 1: grupo Conteudo

Grupo Conteudo implementado na branch feature/sprint-01-conteudo (a partir da master 59fbad7, que ja inclui o registro de fechamento mergeado no PR #16).

Feito nesta sessao (cards S01-08, S01-09, S01-10, todos concluidos):
- S01-08 Cases: pagina /cases real (galeria por cliente/segmento, secao de depoimentos, CTA para orcamento/contato) com mock em data/cases.ts (exemplos ilustrativos: Coca-Cola, Ambev, Natura, Sicredi, Localiza, Prefeitura). Teaser na home e link no rodape e no submenu da logo.
- S01-09 Imprensa: a rota /clipping (placeholder do grupo Navegacao) foi renomeada para /imprensa (o card pede /imprensa e e melhor para SEO em PT). Pagina /imprensa real (materias com veiculo, data e resumo) com mock em data/imprensa.ts. Teaser na home e link no rodape (label "Imprensa") e no submenu da logo. /clipping passou a retornar 404.
- S01-10 Institucional: /quem-somos reforcada com bloco da forca do Grupo BB, numeros de autoridade, bloco de sustentabilidade e chamadas para Cases e Imprensa, mantendo os diferenciais e o tema neutro.
- Tipos Case e Materia adicionados em lib/types.ts.

Verificacao: build de export ok (lint e tipos validos, Exporting 3/3). Smoke HTTP no dev: 200 em /, /cases, /imprensa, /quem-somos; /clipping retorna 404. Dev server encerrado e arvore de node finalizada (porta 3000 livre), seguindo a licao do cache .next.

Onde paramos / proximo passo:
- Branch feature/sprint-01-conteudo com o grupo Conteudo. Falta commit; PR para master e push aguardam autorizacao do Fabio.
- Ultimo grupo da sprint: PDP (S01-13). Ao fechar, bump de versao para 0.2.0. S01-14 identidade visual segue bloqueado ate o catalogo 2026/27.
- Trello: mover Navegacao (S01-02/11/12) e Conteudo (S01-08/09/10) para Concluido quando houver credenciais.

---

## 18/06/2026 12:03 BRT (quinta) -- Sprint 1: grupo PDP (S01-13)

Grupo PDP implementado na branch feature/sprint-01-pdp (a partir da master cc64225, com o grupo Conteudo ja mergeado no PR #17).

Feito nesta sessao (card S01-13 concluido):
- PDP revisada conforme o Plinio. Galeria e selecao de cor unificadas no novo componente client ProdutoView (compartilham o estado da cor); o ProdutoCompra foi absorvido e removido.
- Galeria com opcao de video: thumbs de imagem e de video; o thumb de video troca a midia principal para um placeholder de video. Trocar a cor muda a imagem principal (no wireframe, cor solida da variacao com o rotulo da cor).
- Removidos "personalizavel" e "aplicacoes" da PDP. Mantidos descricao, categoria, material, cores, quantidade e adicionar ao orcamento.

Verificacao: build de export ok (lint e tipos validos, Exporting 3/3). Smoke HTTP no dev: 200 em / e nas paginas de produto. Dev server deixado no ar para o Fabio testar a interacao (cor e video); sera encerrado com a arvore de node ao terminar.

Onde paramos / proximo passo:
- Branch feature/sprint-01-pdp com o grupo PDP. PR e push aguardam autorizacao do Fabio.
- Com a PDP mergeada, fecha-se a Sprint 1 (todos os grupos, exceto S01-14 identidade visual, BLOQUEADO ate o catalogo 2026/27). Proposto bump de versao para 0.2.0 ao fechar.
- Trello: mover Navegacao, Conteudo e PDP para Concluido quando houver credenciais.

---

## 18/06/2026 14:17 BRT (quinta) -- Sprint 1 fechada: bump 0.2.0

PDP mergeada na master (PR #18). Todos os grupos da revisao do Plinio estao na master: Home (PR #13), Navegacao (PR #15), Conteudo (PR #17) e PDP (PR #18).

Feito nesta sessao (fechamento):
- Bump de versao 0.1.2 para 0.2.0 em package.json (raiz e frontend). O rodape passa a mostrar v0.2.0 (next.config le pkg.version do frontend).
- CHANGELOG.md: secao [0.2.0] datada (2026-06-18) e revisada (corrigido "Clipping" para "Imprensa", incluido o institucional reforcado e os detalhes da PDP).
- Build de export ok com frontend@0.2.0 (Exporting 3/3).

Escopo concluido da Sprint 1: banners rotativos, categorias estilo iFood na home, destaques randomicos, campanhas sazonais, logo com submenu acessivel, rodape reorganizado, paginas Cases e Imprensa, institucional reforcado e PDP revisada. Unico card em aberto: S01-14 identidade visual, BLOQUEADO ate o Plinio enviar o catalogo 2026/27.

Onde paramos / proximo passo:
- Branch chore/fechamento-sprint-01 com o bump. PR para master para o Fabio mergear; apos o merge, master em 0.2.0 e Sprint 1 oficialmente fechada.
- Trello: mover os cards de Navegacao, Conteudo e PDP para Concluido (depende das credenciais TRELLO_API_KEY/TOKEN).
- Sprint 2 a alinhar com o Fabio: provavel inicio do backend (Payload CMS + Supabase) e a identidade visual quando vier o catalogo 2026/27.

---

## 23/06/2026 21:02 BRT (terca) -- Home: ajustes da nova revisao do Plinio

Branch feature/home-ajustes-plinio a partir da master atualizada (origin/master c17af4e). Aplicado o retorno do Plinio sobre a Home (arquivo de anotacoes no Obsidian).

Feito nesta sessao:
- Menu da logo (LogoMenu) em 2 colunas no desktop: coluna 1 Pagina inicial + Institucional, coluna 2 Categorias. Colapsa para 1 coluna no mobile (divisor vira borda superior), atendendo o pedido de cuidado com responsividade.
- Secao "Destaques" renomeada para "Lancamentos" (DestaquesRandom), agora com 6 produtos e imagens menores (ProductCard ganhou modo compacto com aspect 4/3; catalogo segue aspect-square).
- Nova faixa "Linha Ecologica" logo abaixo de Campanhas e datas, reusando ProductRow. Filtro por produto eco extraido para o helper ehEcologico/produtosEcologicos em data/produtos.ts (mesma regra ja usada nas tags).

Verificacao: tsc --noEmit ok e next lint sem warnings. Falta validacao visual no browser antes do PR (regra do projeto).

Onde paramos / proximo passo:
- Commit local na branch. PR e push aguardam autorizacao do Fabio e a validacao da UI no browser.
- Ponto em aberto para confirmar com o Plinio: a "Linha Ecologica" foi interpretada como nova faixa de produtos eco abaixo de campanhas; se a intencao era so reposicionar os selos/diferenciais, ajustar.

Ajuste adicional (mesma sessao): busca do Header quebrava no mobile (input espremido a zero ao lado do botao Buscar). Corrigido com flex-wrap + order: no mobile a busca vai para uma 2a linha full-width (sempre visivel, sem lupinha que exige toque extra), no desktop segue inline em 1 linha. Input ganhou flex-1 min-w-0 e o botao Buscar shrink-0. Validado visualmente pelo Plinio/Fabio.

---

## 24/06/2026 18:43 BRT (quarta) -- Home: 2a rodada de ajustes do Plinio

PR #21 (1a rodada) mergeado na master (commit 044adbd). Plinio validou a faixa ecologica como sessao tipo Lancamentos e pediu nova rodada. Branch feature/home-revisao-plinio-2 a partir da master atualizada.

Feito nesta sessao:
- Lancamentos e Brindes Ecologicos com 5 produtos cada (era 6 no Lancamentos; eco era ProductRow com 4). Grids em lg:grid-cols-5.
- Faixa "Linha Ecologica" renomeada para "Brindes Ecologicos". Passou de ProductRow para sessao inline na home, no mesmo estilo de Lancamentos (compacto). ProductRow deixou de ser usado.
- Regra ehEcologico ampliada para incluir material "Fibra natural", o que leva o catalogo eco a 5 itens (entrou o cordao de fibra natural). Mesma regra alimenta a tag "Ecologico".
- Cores removidas dos cards na home (Lancamentos e Brindes Ecologicos) via nova prop ocultarCores no ProductCard. No catalogo e na PDP as cores seguem.
- Menu da logo agora com 3 colunas no desktop: Institucional | Categorias | Datas comemorativas. A coluna de datas lista Carnaval, Dia da Mulher, Dia das Maes, Dia dos Pais e Dia do Cliente, com link para a LP de cada campanha. Colapsa para 1 coluna no mobile.
- Adicionada a campanha "Dia da Mulher" (Marco) em data/campanhas.ts, para a LP existir e o link do menu funcionar. Efeito colateral: a faixa "Campanhas e datas" da home passou de 12 para 13 itens.

Verificacao: tsc --noEmit ok, next lint sem warnings, home 200, /campanha/dia-da-mulher 200. Falta validacao visual no browser antes do PR.

Onde paramos / proximo passo:
- Commit local na branch. PR e push aguardam o aceite visual e a autorizacao do Fabio.
- Ponto a decidir: a faixa "Campanhas e datas" da home ficou com 13 tiles (sobra 1 na grade de 6 colunas no desktop). Confirmar se mantem todas ou limita a um numero par.

---

## 25/06/2026 18:44 BRT (quinta) -- Categorias novas, cards sem tag/categoria e header fixo

PR #22 (2a rodada) mergeado na master (e53aa77). Nova rodada do Plinio, com referencia ao site plusbrindes.com.br. Branch feature/categorias-cards-header-plinio a partir da master.

Feito nesta sessao:
1. Reestruturacao das categorias para as 15 novas: Green Plasticaria, Green Fibras, Copos, Canecas e Xicaras, Chaveiros, Casa e Decoracao, Medalhas e Trofeus, Escritorio, Squeezes, Bowls Baldes e Potes, To Go / Viagem, Infantil, Cordoes e Costurados, In Mold Label, Projetos Especiais. "Datas Comemorativas" saiu da lista de categorias (segue como campanhas). Produtos mock remapeados aos slugs novos; ehEcologico passou a olhar green-plasticaria/green-fibras (mais material/nome). Links que apontavam para categoria=ecologicos foram para green-plasticaria.
2. Cards de produto sem tag (ECOLOGICO) e sem a categoria no topo, deixando so a imagem e o nome (referencia plusbrindes). Na home as cores tambem ficam ocultas (ja era assim); no catalogo as cores seguem. ProductCard nao usa mais tagsDoProduto/nomeCategoria.
3. Header fixo (sticky top-0) que encolhe um pouco no scroll em vez de sumir (pedido Fabio), com leve sombra ao rolar. Listener de scroll no Header (ja era client component).

Decisao tomada (faixa eco): mantida a faixa "Brindes Ecologicos" na home, agora reunindo as duas linhas Green (e demais itens eco por material/nome). O print do Plinio confirmou que a mudanca era nos cards, nao na faixa.

Verificacao: tsc --noEmit ok, next lint sem warnings, home 200, catalogo por green-fibras 200, produto remapeado 200, tag ECOLOGICO zerada nos cards. Falta validacao visual no browser antes do PR (em especial o comportamento do header no scroll e no mobile).

Onde paramos / proximo passo:
- 3 commits locais na branch (categorias, cards, header). PR e push aguardam aceite visual e autorizacao do Fabio.
- Pontos a confirmar com o Plinio/Fabio: (a) categoria removida tambem dos cards do catalogo, nao so da home; (b) categorias In Mold Label, Chaveiros, Casa e Decoracao, Medalhas e Trofeus e Projetos Especiais ficam sem produtos no mock ate vir o catalogo real; (c) os links "Linha Green"/eco apontam para Green Plasticaria, pois o catalogo filtra uma categoria por vez (nao ha filtro combinando as duas Green).

---

## 26/06/2026 14:43 BRT (sexta) -- Faixas da home: 6 no celular, 5 no PC

PR #23 mergeado e deployado no Pages (https://ctadigital12.github.io/bbbrindes/). Fabio apontou card orfao no celular (faixa com 5 vira 2+2+1). Branch feature/faixas-6-mobile-5-pc.

Feito nesta sessao:
- Faixas Lancamentos e Brindes Ecologicos passam a renderizar 6 cards: 6 no celular/tablet (grade par) e 5 no desktop (o 6o card recebe lg:hidden). ProductCard ganhou prop className para isso.
- Adicionado um 6o produto eco no mock (Ecobag de Algodao Cru, green-fibras) para a faixa eco ter 6 no celular.

Verificacao: tsc --noEmit ok, next lint sem warnings, home 200. Falta validacao visual no celular (modo responsivo) antes do PR.

Onde paramos / proximo passo:
- Commit local na branch. PR, merge e deploy aguardam o aceite visual no mobile.

---

## 30/06/2026 14:32 BRT (terca) -- Categorias agrupadas em Ecologicos; home finalizada

PR #24 mergeado e deployado. Branch feature/categorias-grupo-ecologicos.

Feito nesta sessao:
- Green Plasticaria, Green Fibras e Medalhas e Trofeus passam a ser a familia "Ecologicos": nome com prefixo "Ecologicos - ..." e agrupadas no topo da lista de categorias. ehEcologico passou a considerar tambem medalhas-trofeus.
- Com isso, o Plinio deu a home como finalizada.

Heads-up registrado (ainda NAO implementar): o Plinio tem consideracoes para a pagina do produto (PDP). Ele esta preparando os materiais dos produtos tagueados (imagens, identificacao) e vai trazer uma descricao direta e uma mais longa para apoiar SEO. Modelo de conteudo proposto por ele para a PDP:
  1. Nome do produto
  2. Subtitulo (frase que reforca o principal diferencial)
  3. Descricao curta
  4. Descricao completa
  5. Principais beneficios
  6. Ideal para
  7. Diferenciais BB brindes no produto
Aguardar o material do Plinio antes de mexer na PDP. Isso implica estender o tipo Produto (campos novos: subtitulo, descricaoCurta/descricaoCompleta, beneficios, idealPara, diferenciaisProduto) e o layout do ProdutoView.

Verificacao: tsc --noEmit ok, next lint sem warnings. Falta validacao visual da home (labels mais longos nas categorias) antes do PR.

Onde paramos / proximo passo:
- Commit local na branch (ajuste de categorias). PR, merge e deploy aguardam aceite visual.
- A pendir confirmacao: "Medalhas e Trofeus" entrou como linha ecologica (agrupada em Ecologicos) conforme a mensagem; confirmar se e isso mesmo.
- Proxima frente: PDP, quando chegar o material do Plinio.

---

## 08/07/2026 12:49 BRT (quarta) -- Sprint 2 documentada e board do Trello reconciliado

Branch chore/sprint-02-trello-sync.

Feito nesta sessao:
- Criado docs/sprints/sprint-02 (Wireframe v3, revisao Plinio, home finalizada) com README e 8 cards: S02-01 menu 3 colunas + datas, S02-02 faixas Lancamentos/Brindes Ecologicos, S02-03 cards sem tag/categoria, S02-04 header fixo no scroll, S02-05 responsividade das grades e busca mobile, S02-06 reestrutura de categorias (15 + grupo Ecologicos), S02-07 arquitetura de dados do catalogo (em andamento), S02-08 PDP novo modelo de conteudo (a fazer).
- trello-sync.mjs agora e idempotente: alem de criar card novo, move card existente para a lista que corresponde ao Status do .md. Adicionado modo --dry-run. O .md e a fonte da verdade.
- Board reconciliado com as credenciais do .env (que agora existem): 7 cards do Sprint 1 que estavam presos em "A Fazer" foram movidos para Concluido, e os 8 cards do Sprint 2 foram criados nas listas certas. Resultado: A Fazer = S01-14 (bloqueado) e S02-08; Em andamento = S02-07; Concluido = Sprint 0, Sprint 1 e S02-01..06.

Onde paramos / proximo passo:
- Mudancas do repo (cards do Sprint 2 e o sync idempotente) commitadas na branch chore/sprint-02-trello-sync. PR e push aguardam autorizacao.
- Proxima frente de codigo: backend (Payload/Supabase) para o painel de produtos e a PDP, quando chegar o material do Plinio e a definicao do ERP.

---

## 09/07/2026 13:48 BRT (quinta) -- Arquitetura de backend fechada e Sprint 3 planejada

Branch chore/sprint-02-trello-sync (segue acumulando os docs de planejamento desta fase).

Feito nesta sessao:
- docs/arquitetura-backend.md: decisoes fechadas com o Fabio. Postgres Supabase Pro na producao; imagens no Cloudflare R2 com otimizacao no upload via Payload/sharp (Cloudinary descartado; o cliente sobe qualquer imagem e o codigo gera a versao leve); hospedagem Cloudflare. Custo: ~US$ 0 em dev, ~US$ 25-30/mes em producao.
- docs/sprints/sprint-03: fundacao do backend. README + 8 cards (S03-01 scaffold Payload+Supabase+R2, S03-02 modelagem das colecoes, S03-03 auth e login, S03-04 front consumindo Payload, S03-05 migration do catalogo, S03-06 captura de leads, S03-07 SEO estrutural, S03-08 infra e deploy). Tudo que da para fazer sem depender de design, ERP, material do Plinio ou provedores de CRM/e-mail.
- Board do Trello: 8 cards do Sprint 3 criados em A Fazer via pnpm trello:sync.
- Comunicacao: enviado ao CS o panorama por etapa (itens de backend como "em andamento") e o aviso de custo.

Onde paramos / proximo passo:
- Comecar a implementacao pela S03-01 (scaffold do backend) e S03-02 (colecoes), que destravam o resto.
- Aguardando terceiros: identidade visual (design), definicao do ERP, material do catalogo do Plinio, provedores de CRM/e-mail.

---

## 10/07/2026 19:58 BRT (sexta) -- S03-01: scaffold do backend (Payload + Postgres + R2)

Os docs de planejamento acumulados (Sprint 2, arquitetura de backend, plano da
Sprint 3, modelo de importacao) foram mergeados na master pelo PR #26. Branch de
codigo feature/sprint-03-scaffold-backend criada a partir da master atualizada.

Feito nesta sessao (card S03-01):
- Pasta backend/ com Payload CMS 3.86 embutido em Next 15.4 (mesmo padrao do
  template blank oficial na tag v3.86.0). O create-payload-app exige TTY e nao roda
  neste ambiente; o scaffold foi montado a mao a partir dos arquivos exatos da tag.
- Versoes fixadas dentro do range de peers do @payloadcms/next@3.86.0: next 15.4.11
  (fica no major 15 do projeto, em vez do 16 que o template puxaria), react 19.2.6.
- Adapter Postgres via DATABASE_URI (alvo Supabase). Storage S3/R2 condicional: so
  ativa com S3_BUCKET no env; sem credenciais em dev, cai no disco local e o painel
  segue utilizavel.
- Colecao Media converte todo upload para WebP e gera tamanhos responsivos
  (thumbnail 300, card 640, large 1200) no upload via sharp, conforme a arquitetura.
- Colecoes base Users (auth) e Media. payload-types.ts gerado.
- backend/.env.example com Postgres, PAYLOAD_SECRET e R2, sem segredos reais
  (CLAUDE.md regra 14). Raiz: pnpm.onlyBuiltDependencies (sharp, esbuild) e script
  dev:backend.

Verificacao: pnpm install ok (45s, sharp e esbuild compilados), payload
generate:types ok (colecoes users e media reconhecidas, media com os 3 sizes),
typecheck tsc --noEmit verde. Commit 12407d6 na branch (sem push).

Pendente para fechar o S03-01 (depende do Fabio): criar um projeto Supabase free de
dev e me passar a connection string para o backend/.env local. So com ela o painel
/admin sobe e da para criar o primeiro usuario admin (ultimos 2 itens do checklist).
R2 tambem fica pendente de bucket/credenciais, mas nao bloqueia dev (disco local).

Onde paramos / proximo passo:
- Aguardando a connection string do Supabase dev para bootar /admin e validar.
- Em paralelo, seguir para o S03-02 (modelagem das colecoes: Produtos com os campos
  de PDP do Plinio, Categorias, Banners, Campanhas, Blog, Cases, Imprensa,
  Revendedores), que tambem nao depende de terceiros.
- PR do S03-01 so apos bootar o /admin (validacao), sem push ate autorizacao.

---

## 10/07/2026 20:25 BRT (sexta) -- S03-02: modelagem das colecoes

Mesma sessao, mesma branch feature/sprint-03-scaffold-backend. Transformado o mock
do front (data/*.ts) em colecoes reais do Payload.

Feito nesta sessao (card S03-02):
- Produtos: sku (chave unica, indexada; origem ERP, nao sobrescrita pelo import),
  nome, slug, e o modelo de PDP do Plinio (subtitulo, descricaoCurta,
  descricaoCompleta em richtext, beneficios, idealPara, diferenciaisProduto),
  categoria (relationship), material, aplicacoes, cores (array nome+hex), imagens
  (galeria -> media), videoUrl, faixaPreco (filtro publico, sem preco exato no B2B),
  destaques e tags. Grupo `erp` (preco, estoque) marcado como origem ERP, placeholder
  ate a integracao.
- Categorias: nome, slug, grupo (ecologicos|geral, agrupa no topo), ordem, icone.
  Cobre as 15 categorias validadas.
- Conteudo: Banners (carrossel principal e mini banner unificados pelo campo
  posicao, evitando duas colecoes), Campanhas (LP sazonal com produtos em destaque),
  Posts (blog), Cases (com depoimento), Imprensa (materias veiculo/data/link).
- Revendedores: empresa, responsavel, CNPJ, telefone, email, endereco de entrega e
  notas. So o modelo de dados; a auth vira na S03-03. PII sem leitura publica (LGPD).
- Helper slugField/slugify sem dependencia externa (remove acento, kebab-case),
  reaproveitado nas colecoes com slug.
- Colecoes publicas com read aberto; agrupadas no admin (Catalogo, Conteudo, Revenda,
  Sistema). payload-types.ts regenerado com as 10 colecoes.

Decisoes: (1) Banners e Mini banners numa colecao so com campo posicao, em vez de
duas quase iguais (lente MVP, menos manutencao). (2) faixaPreco fica publica para
filtro no catalogo, mas o preco exato vive no grupo erp e nao e exibido no B2B, so na
area do revendedor. (3) SEO por pagina (meta) fica para a S03-07; aqui ja existem
slug e descricoes que alimentam isso.

Verificacao: payload generate:types e typecheck (tsc --noEmit) verdes; slugify
testado com acentos ("Caneca Termica" e "Ecologicos Green"). Commit 0dacaf3 na branch
(sem push). Boot do /admin segue pendente da connection string do Supabase dev.

Onde paramos / proximo passo:
- Ainda aguardando a connection string do Supabase dev para bootar o /admin, criar o
  primeiro admin e ver as colecoes no painel (fecha S03-01 e valida S03-02 de ponta a
  ponta).
- Proximos cards possiveis sem terceiros: S03-03 (auth e login, torna Revendedores
  colecao auth) e S03-04 (front consumindo o Payload em vez do mock). S03-06 (captura
  de leads) tambem independe de provedores para a persistencia.
- PR da Sprint 3 e push seguem pendentes de autorizacao e do boot/validacao do painel.

---

## 14/07/2026 18:10 BRT (terca) -- MARCO: reuniao Julien x Plinio (integracao e modelo de produto validados)

Reuniao apresentou ao Plinio o status do site e do banco. Cliente validou a estrutura
de dados de produtos e fechou a arquitetura de integracao. Cruzei a ata com o que ja
esta implementado (S03-01/S03-02 na branch feature/sprint-03-scaffold-backend, sem
push) para ver o que casa e as controversias.

Decisoes fechadas na reuniao:
- Integracao: Site -> CRM (Leads2b) -> ERP. O site e o painel de revenda conversam SO
  com o CRM; o CRM se alimenta do ERP. Sem integracao direta site-ERP.
- Estrutura de produto validada, com campos novos: dois codigos (codigo do site tipo
  "MV 01" + codigo Cigan integrador, chave do CRM/ERP), headline (chamada), palavra
  chave e meta description (SEO), argumento comercial (interno, treino do agente), 3
  categorias por produto (multipla), tag ecologico sim/nao. Codigos sendo unificados
  pelo Plinio (por isso a planilha atrasa).
- UTM + GA do site vao alimentar o lead scoring no CRM.
- Cronograma: wireframe ~95%, design aguardando, descricoes SEO pendentes.

Batimento com o nosso schema (Produtos.ts): casam nome, subtitulo, as duas descricoes
SEO, beneficios, diferenciais, cores, imagens, video. Mudam: sku unico vira dois
codigos; categoria unica vira multipla; tag ecologico vira boolean; SEO de produto sai
do S03-07 e entra no produto; grupo `erp` reenquadrado para CRM. Faltam headline,
palavra chave, meta description e argumento comercial.

Decisoes do Fabio nesta sessao:
- NAO mexer no schema do Payload agora. Esperar a planilha final do Plinio (com os
  codigos unificados) para evitar retrabalho. So atualizar os docs de arquitetura.
- Categorias: quando executar, modelar como relacao multipla com a primeira como
  principal (URL, breadcrumb, filtro).

Feito nesta sessao (so documentacao, sem tocar em codigo do app):
- docs/arquitetura-backend.md: corrigido o fluxo de integracao (era "ERP casa por
  SKU"; agora Site -> CRM -> ERP) e adicionada a secao "Integracao Site x CRM x ERP".
- docs/modelo-produto.md (novo): modelo de produto validado, delta vs o schema atual
  do Payload e vs o template de importacao (modelo-produtos.csv), decisoes e
  pendencias. Especificacao para executar quando a planilha fechar.

Onde paramos / proximo passo:
- Bloqueado para revisar o schema: aguardando a planilha final do Plinio e a
  confirmacao com o Julien de que ela atende o banco.
- Bloqueado para integracao real: aguardando URL/credencial/doc da API Leads2b (painel
  de revenda e envio de leads) e a pauta com o Leonardo para a ponte CRM-ERP.
- Sem depender de terceiros, ainda da para avancar em: S03-03 (auth/login), S03-04
  (front consumindo o Payload), S03-06 (persistencia de leads) e a captura UTM+GA.
- Segue pendente a connection string do Supabase dev para bootar o /admin.

---

## 15/07/2026 13:59 BRT (quarta) -- nova realidade incorporada ao plano da Sprint 3

Assumido, ate ter retorno, que "Cigan" e o ERP (decisao do Fabio; nome mantido nas
docs). Incorporada a nova realidade da reuniao ao plano central e aos cards.

Feito nesta sessao (so documentacao):
- README da Sprint 3: secao "Atualizacao 15/07" com a arquitetura de integracao (Site
  -> CRM Leads2b -> ERP/Cigan) e o modelo de produto validado (schema congelado ate a
  planilha). Lista "o que fica de fora" ajustada (planilha do Plinio; API Leads2b;
  e-mail; design). Tres cards novos adicionados a lista.
- Cards existentes atualizados: S03-02 (em andamento, congelado ate a planilha, com o
  delta), S03-03 (preco/estoque vem do CRM, nao do ERP; Revendedores vira colecao
  auth), S03-04 (sequenciar: conteudo primeiro, Produtos/PDP so apos o schema fechar),
  S03-05 (upsert por codigo Cigan; reconciliar template com a planilha), S03-06 (CRM
  destino e o Leads2b; adapter real no S03-09; lead carrega UTM), S03-07 (SEO de
  produto vive no produto; este card faz o estrutural).
- Cards novos: S03-09 (integracao Leads2b, P0 bloqueado ate a API: revenda e envio de
  leads), S03-10 (UTM + GA para lead scoring, P1), S03-11 (simular os campos novos na
  PDP do wireframe, P1, acao da ata @Fabio).

Onde paramos / proximo passo:
- Trello: os 3 cards novos e as mudancas de status (S03-02 em andamento) sincronizam
  com `pnpm trello:sync` quando o Fabio autorizar (toca o board externo).
- Frentes sem terceiros: S03-03 (auth/login), S03-04 so nas colecoes de conteudo,
  S03-06 (captura de leads com adapter stub), S03-10 (captura de UTM). Produto e PDP
  seguem congelados ate a planilha; integracao real congelada ate a API Leads2b.
- Segue pendente a connection string do Supabase dev para bootar o /admin.

Trello sincronizado na mesma sessao: S03-02 movido para Em andamento; S03-09, S03-10 e
S03-11 criados em A Fazer com checklist; 41 cards inalterados.

---

## 16/07/2026 14:55 BRT (quinta) -- MARCO: planilha real de produtos recebida e analisada

O Fabio trouxe a planilha do cliente ("Planilha de produtos e suas especificacoes
_06.2026", aba Especificacoes) junto com print e transcricao da gravacao do Plinio.
Analisada linha a linha e cruzada com a ata de 14/07 e com o schema ja implementado.
Confirma que valeu congelar o S03-02: a planilha tem 26 colunas que a ata nao citou.

A planilha: ~190 produtos, 50 colunas em quatro blocos (7 flags de canal, 17 de
conteudo/classificacao, 13 selos, 8 de logistica, 5 de impressao).

Achados principais (spec completa reescrita em docs/modelo-produto.md):
- CORRECAO: os dois codigos estavam invertidos na ata. `Codigo site` = 109 (comercial)
  e `Codigo CIGAM` = MV01109 (integrador). "MV 01" e prefixo do CIGAM, nao do codigo do
  site. O Plinio confirma na gravacao. O CIGAM embute o codigo do site (MV01+109
  tradicional, MV02+109G Green, MV10+2003 IML).
- BLOQUEIO NOVO: site e ERP nao tem a mesma granularidade. O CIGAM descarta o sufixo de
  variacao do codigo do site: `233 CL` e `233 PB` sao dois produtos no site com o mesmo
  CIGAM `MV01233`. Como o CIGAM e a chave de preco/estoque do CRM, nao da para marcar
  como unique ate decidir se e variacao de um produto ou dois produtos no mesmo item do
  ERP.
- FALTAM na planilha, e nao foram citados na ata: imagens (nenhuma coluna), cores e
  variacoes (nenhuma coluna) e video. Sao os bloqueios mais serios.
- Isso reconcilia os 1200 SKUs: ~190 produtos x cores da a ordem de 1200. Produto nao e
  SKU, e o import teria que gerar as variacoes.
- BLOCOS NOVOS: 13 selos por produto (livre de BPA, 100% reciclado, logistica reversa,
  fibra natural etc.), 8 campos de logistica (NCM, peso, caixa master) e 5 de impressao
  (metodos e areas). Mudam a PDP e o filtro do catalogo.
- A planilha e mestre de varios canais (SITE, BRINDICE, FREESHOP, brindes.com,
  CATALOGO, TABELA REVENDA, TABELA B2B), nao so do nosso site. As flags viram
  visibilidade do produto. A coluna SITE nao e boolean limpo: mistura `ok`,
  `ok (370 ml)`, `S/COD` e `COD. 280`.
- Categoria 1 mistura linha e funcao: nos Green/IML a categoria 1 e a LINHA e a funcao
  cai para a 2 (Squeeze Green Fibras = Green Fibras / Squeezes / Infantil). Confirma a
  necessidade das 3 categorias.
- RESOLVIDO de graca: "Medalhas e Trofeus" NAO e linha ecologica (pendencia aberta
  desde 30/06). O `ecologico=sim` so aparece nas linhas Green. O agrupamento do
  wireframe e a regra `ehEcologico` do front estao errados e devem ser desfeitos.
- Divergencia de volume entre nome e nota: 135 "Copo Roma Cristal 400mL" marcado como
  370 ml; 406 "Super Bowl 500mL" como 475 ml. Afeta titulo e SEO.

Feito nesta sessao (so documentacao, sem tocar em codigo do app):
- docs/modelo-produto.md reescrito como spec completa (14 secoes), com a estrutura real
  da planilha, os bloqueios, o delta vs o schema e vs o template de importacao.
- Cards atualizados: S03-02 (segue congelado, agora por granularidade/imagens/cores, e
  ganhou selos/logistica/impressao/flags de canal), S03-05 (template superado, chave de
  upsert nao resolvida, regras de parsing), S03-11 (os 3 blocos novos mudam o escopo da
  simulacao da PDP).
- Texto de retorno tecnico preparado para o Fabio postar no Slack.

Onde paramos / proximo passo:
- Schema e migration seguem BLOQUEADOS: granularidade CL/PB, imagens, cores, confirmar
  produto x cor e se a planilha 06.2026 e completa ou recorte.
- Sem depender de terceiros, da para avancar em: S03-03 (auth/login), S03-04 nas
  colecoes de conteudo (banners, categorias, campanhas, blog, cases, imprensa), S03-06
  (captura de leads com adapter stub) e S03-10 (captura de UTM).
- Segue pendente a connection string do Supabase dev para bootar o /admin (fecha o
  S03-01 e valida o S03-02 de ponta a ponta).
- Nada pushado. Branch feature/sprint-03-scaffold-backend acumula scaffold + colecoes +
  docs.

## 17/07/2026 12:44 BRT (sexta) -- DECISAO DO BANCO DE DEV ADIADA PARA 20/07 (segunda)

Sessao curta, de verificacao. Nenhuma linha de codigo do app tocada.

Verificado no repo (nao de memoria) se o projeto Supabase de dev ja existia. NAO EXISTE,
e nunca foi criado. Evidencias:
- backend/.env nao existe; so o .env.example, com a URI ficticia db.xxxxxxxx.supabase.co.
- O .env da raiz (o do Trello) declara DATABASE_URI mas o valor esta vazio.
- REGISTRO.md registra "pendente a connection string do Supabase dev" em cinco entradas.
- S03-01 e S03-08 tem o item "projeto Supabase de dev (free) provisionado" desmarcado.
O que esta documentado e a DECISAO de usar Supabase (docs/arquitetura-backend.md: free em
dev, Pro US$ 25/mes na producao), nao a execucao dela.

Ambiente: Docker instalado (29.5.2) mas com o daemon parado. Nenhum psql local.

DECISAO EM ABERTO, o Fabio retoma na segunda 20/07/2026 (hoje ele esta em outro projeto
atrasado). As tres opcoes na mesa, na ordem em que recomendo:
1. Criar o projeto Supabase free de dev e me passar a connection string (Project Settings
   > Database > Connection string, modo URI). Mesmo esforco do Docker e, alem de validar
   o schema, FECHA o S03-01. Eu monto o backend/.env local (gitignored), boto o /admin de
   pe e valido as 10 colecoes do S03-02 de ponta a ponta.
2. Subir o Docker Desktop e eu rodo um Postgres 16 em container. Valida o schema do
   S03-02, mas o S03-01 continua aberto e o boot teria que ser refeito no Supabase.
3. Seguir sem banco no S03-10 (captura de UTM). Front puro, testavel no browser, mas
   S03-01 e S03-02 seguem sem validacao.

Onde paramos / proximo passo:
- Retomar a decisao acima na segunda 20/07/2026. Tudo o mais do backend depende dela.
- Schema e migration seguem BLOQUEADOS por terceiros: granularidade CL/PB, imagens,
  cores (ver docs/modelo-produto.md). Integracao S03-09 sem a API do Leads2b. Design
  S01-14 sem o brandbook.
- Nada pushado. Branch feature/sprint-03-scaffold-backend acumula scaffold + colecoes +
  docs.

## 21/07/2026 19:24 BRT (terca) -- S03-11: PDP-modelo simulada no wireframe (Squeeze 300 mL, Versao A)

Frente de aparencia, front puro, sem depender do banco. O Fabio trouxe o doc de conteudo
da pagina de produto (renomeado para docs/pdp-modelo-squeeze.md) e, na sequencia, o
fluxograma de estrutura da PDP. Escolhida a Versao A (honesta), coerente com o doc e com
desfazer o "Medalhas = ecologico".

Feito:
- types.ts: tipo ProdutoDetalhe opcional no Produto (so o produto-modelo preenche no
  wireframe; na producao vira schema do Payload).
- produtos.ts: novo produto squeeze-300ml-personalizado com o conteudo da Versao A.
- ProdutoDetalheView.tsx (novo): blocos abertura, Especificacoes, Beneficios, Ideal para,
  Descricao completa com "ver mais", Diferenciais, Selos, FAQ e box de pendencias.
- ProdutoView.tsx: linha curta sob o H1.
- produto/[slug]/page.tsx: pluga o bloco e liga title tag/meta description da Versao A.
- Os 3 itens [PLINIO] (material PEAD+PEBD vs PP, MOQ 500 vs 100, prazo) marcados
  "a confirmar" no FAQ e no box de pendencias.

Typecheck e lint verdes. Fabio validou no browser (regra 27 satisfeita) e autorizou o
push. Nada mergeado na master ainda (segue o fluxo branch > PR > merge).

Pendencia aberta do cliente (reuniao 21/07, Julien e Plinio): o CODIGO DO SITE tem que
aparecer na PDP e o codigo CIGAM (integrador do CRM) fica escondido. O build atual NAO
mostra o codigo do site ainda; falta o campo codigoSite visivel e o valor do Squeeze.
Proximo passo dessa frente.

Onde paramos / proximo passo:
- Adicionar codigoSite visivel na PDP (CIGAM escondido) quando o Fabio passar o codigo.
- Decisao do banco de dev (Supabase free vs Postgres local vs seguir sem banco) segue
  em aberto, e trava todo o resto do backend (S03-01, S03-02, schema do S03-11).

## 21/07/2026 21:31 BRT (terca) -- Taxonomia de navegacao, datas comemorativas e LPs (so docs)

Sessao de registro, sem tocar em codigo do app. O Fabio trouxe da reuniao (Plinio,
Julien) o modelo de LP (/brindes-de-natal), a planilha de datas comemorativas (GERAL
B2B do MKT) e decisoes de navegacao. Antes disso, nesta mesma sessao, a PDP-modelo
(S03-11) foi mergeada via PR #27 e publicada no Pages.

Pergunta central da reuniao (slug muda ao filtrar?) respondida com base no codigo: NAO.
O filtro do catalogo e estado client e nao altera a URL. Quem tem slug e a LP de
campanha (/campanha/[slug], ja existe). Os dois mecanismos sao diferentes.

Decisoes registradas em docs/taxonomia-navegacao-seo.md (novo):
1. Tres conceitos separados: categoria (tipo de produto) x tag/ocasiao (data, feira,
   aniversario) x LP de campanha (pagina com slug para ranquear).
2. Filtro por tag NAO gera slug indexavel (evita facetas rasas; noindex). Ocasiao vira
   query param no maximo.
3. LP de campanha com slug keyword-rich no topo (/brindes-de-natal, nao /campanha/natal).
   Subconjunto curado: Natal (estrela), eventos, kits-corporativos, dia-das-maes,
   dia-dos-pais, dia-do-cliente.
4. Feiras corporativas e aniversario de empresa sao tag/ocasiao, nao categoria
   (recomendacao minha, contra a fala da ata; pendente de aceite do Plinio).
5. Tabela das 21 datas comemorativas com a data de "soltar campanha" (~2 meses antes).

Tambem atualizado docs/modelo-produto.md (secoes 5, 6, 11): modelo de imagem (imagem 1
muda com a cor, imagem 2 ambientada) e SKU por cor (codigo base + variacao de tom), que
o Plinio vai subir depois no banco. O modelo ficou definido; o dado (arquivos, coluna de
cor) segue faltando.

Cards atualizados: S03-07 (SEO: LPs no sitemap, filtro sem slug), S03-05 (SKU por cor e
casamento de imagem por cor), S03-11 (Versao A no ar; pendente codigo do site na PDP e
galeria imagem-por-cor).

Onde paramos / proximo passo:
- Branch docs/taxonomia-catalogo-e-datas com estes docs, aguardando push/PR (nao pushado).
- Front-puro fazivel sem banco: exibir o codigo do site na PDP (falta o valor do Squeeze),
  renomear slugs de campanha para keyword-rich e plugar o layout de LP (com validacao no
  browser). Nada disso feito ainda.
- Schema (S03-02) segue congelado ate a decisao do banco de dev, que continua em aberto.

## 23/07/2026 (quarta) -- MARCO: decisao do banco confirmada (construir do zero) e infra do grupo

O Fabio trouxe da reuniao a decisao do banco, que encerra o impasse parado desde 20/07.

1. NAO reaproveitar banco. O atual e o do NopCommerce, que serve os 5 sites do grupo e
   nao fala com o CRM. Construir tudo do zero e desativar o NopCommerce. Confirma a stack
   (Payload sobre Postgres, falando via API com o Leads2b). Some a ideia de "auditar o
   banco existente": nao precisamos de acesso ao NopCommerce.
2. Infra do grupo: cloud Gilix (Plinio chama de "nossa Amazon"), contato tecnico Igor,
   que abriria acesso e o time do Grupo BB instalaria o que pedirmos.
3. Recomendacao (aceita pelo Fabio): dev e homologacao A PARTE na nossa infra (Cloudflare
   + Supabase + R2), para destravar agora sem depender do Igor; producao na Gilix so no
   go-live e sob condicoes.
4. RISCO sinalizado: citaram MySQL, que nao e adapter do Payload. No caminho Gilix tem
   que ser Postgres, mais host Node, storage S3, SSL, segredos e backup. A lista de specs
   que o Igor pediu esta incompleta e com o tipo de banco errado; so seria necessaria se
   formos para a Gilix.

Detalhe em docs/arquitetura-backend.md, secao "Decisao de banco e infra".

Tambem nesta sessao (front, em branches e PRs abertos, aguardando revisao/merge do Fabio):
- PR #28 fix/next-security-cve: bump Next 15.1.6 -> 15.5.21 (CVE-2025-66478).
- PR #29 chore/frontend-cart-tests: harness vitest + 9 testes do carrinho.
- PR #30 feature/sprint-03-seo-estrutural: sitemap, robots, JSON-LD, OG, canonical (S03-07).
- PR #31 docs/taxonomia-catalogo-e-datas: taxonomia categoria/tag/LP e datas comemorativas.
- PR #32 docs/decisao-banco-do-zero: este registro.

Proximo passo real do backend: criar o projeto Supabase (dev) na nossa conta, agora que a
decisao "a parte" destrava o S03-01 sem depender de terceiros.

## 23/07/2026 (quarta) -- Plano de integracao Leads2b e respostas do Julien (so docs)

Estudada a doc oficial do Leads2b (https://developers.leads2b.dev) e criado o plano em
docs/integracao-leads2b.md. Confirmado: auth Bearer token gerado na UI do Leads2b, base
https://api.leads2b.com/ (v1/v2), recursos incluem Leads/Oportunidades/Orcamentos,
webhooks so de saida e sem verificacao de assinatura documentada. LACUNA: nao deu para
extrair o endpoint exato de criar lead (spec grande); resolver abrindo openapi.html no
navegador, com token, ou via suporte. Mapeamento recomendado: orcamento vira LEAD com os
itens do carrinho em observacao.

Respostas do Julien (as perguntas que o Fabio mandou), incorporadas aos planos:
1. Orcamento NAO precisa ser armazenado no nosso banco, DESDE QUE tenha log de entrega.
   O CRM e o dono do dado; o site so entrega e registra a entrega. Muda o S03-06 e o
   plano do S03-09 (ver docs/integracao-leads2b.md).
2. NopCommerce e painel/banco unico, multi-loja (cada site e uma loja; escolhem onde
   publicar). Contexto de escopo/handover; hoje so a BB Brindes.
3. Painel de admin 100% administrado pela BB, sem terceiro. Eles vao operar o admin do
   Payload direto.
4. Print do admin atual vem depois (basicamente CRUD). Referencia de UX.
5. BANCO CONFIRMADO: "vamos seguir com o banco via Supabase mesmo". Destrava o S03-01.

Cards atualizados: S03-01 (Supabase confirmado, destravado), S03-06 (log de entrega),
S03-09 (plano criado). docs/arquitetura-backend.md atualizado (Supabase confirmado +
contexto NopCommerce).

Onde paramos / proximo passo:
- Branch docs/leads2b-e-respostas-julien, aguardando push/PR.
- PROXIMO PASSO REAL DO BACKEND: criar o projeto Supabase de dev na nossa conta e subir
  o /admin. Fecha o S03-01 e valida o S03-02. Nao depende mais de terceiros.
- Para a Fase 1 do Leads2b: token da conta do cliente e confirmar sandbox.

## 25/08/2026 (segunda) 19:22 BRT -- S03-03 auth do revendedor e admin

Branch feature/sprint-03-03-auth-login (a partir da master atualizada). Sem push
(aguarda o teste de UI do Fabio, CLAUDE.md regra 27, e autorizacao de push).

O que foi feito:
1. Backend. Revendedores virou colecao de AUTH (backend/src/collections/Revendedores.ts).
   Acesso unico por empresa (CNPJ unique). Campos novos do golden path (nome fantasia,
   inscricao estadual, whatsapp, site) mais `nivel` (select 1 a 4 = tabela de preco) e
   `ativo` (checkbox). Regra critica aprovar-e-atribuir-tabela: o campo `ativo` tem
   validate que barra ativar sem `nivel`. Access control: admin (colecao users) le/edita
   tudo; revendedor logado le SO o proprio doc; publico nada (PII, LGPD). `nivel` e `ativo`
   so o admin altera. Hook beforeLogin bloqueia login de revendedor inativo (403) no
   servidor, nao so no client.
2. Backend config. payload.config.ts ganhou cors/csrf para a origem do site
   (FRONTEND_URL), para o front estatico logar via REST API. Nova env FRONTEND_URL no
   backend/.env.example.
3. Frontend. Como o site e output: export (sem runtime de servidor), nao da para usar
   middleware nem route handler: login chama a REST API do Payload direto e a protecao de
   rota e client-side. Novo frontend/src/lib/auth.ts (login, me, logout, forgotPassword,
   credentials include). Login real substituiu o mock (frontend/src/app/revendedor/login).
   Painel protegido por guarda client-side com me() (frontend/src/app/revendedor/painel),
   Sair faz logout de verdade. Nova pagina /revendedor/esqueci-senha (fluxo basico de
   reset). NEXT_PUBLIC_BACKEND_URL exposto no next.config.mjs.
4. Teste minimo (regra 19). frontend/src/lib/auth.test.ts, 7 casos (login ok, credencial
   invalida, conta inativa 403, me com/sem sessao, backend fora do ar, forgotPassword).

Gates: front typecheck, lint, build (export) e vitest (16 testes) verdes. Backend
typecheck verde. O backend nao tem ESLint configurado (next lint cai no init interativo);
gap pre-existente, fora do escopo. O build do backend exige DB vivo, entao roda ao subir.

Atencao ao subir o backend: virar Revendedores em auth altera o schema da tabela
revendedores no Supabase (colunas de auth: hash/salt/email/reset tokens, mais
nivel/ativo/campos novos). O drizzle push aplica. Como a tabela foi criada vazia (S03-01),
o risco e baixo. Criar o primeiro admin em /admin e cadastrar um revendedor de teste
(ativo com nivel) para validar o login ponta a ponta.

Onde paramos / proximo passo:
1. Fabio subir o backend (aplica schema), criar admin, cadastrar revendedor ativo, e
   validar no navegador: login real, painel protegido, logout, esqueci-senha, e que
   revendedor inativo nao entra. So apos o aceite: push e PR.
2. Depois do S03-03: S03-04 (front lendo colecoes de conteudo do Payload).

## 27/08/2026 (quarta) 14:55 BRT -- S03-04 front lendo o Payload (fatia de conteudo)

Branch feature/sprint-03-04-front-conteudo (a partir da master). Decisao de render:
manter output: export (SSG, le do Payload no BUILD); ISR/revalidacao on-demand fica pro
S03-08 junto da migracao de hosting (Cloudflare). Registrado com o Fabio.

O que foi feito:
1. Camada de dados. frontend/src/lib/payload.ts (fetch da REST API com timeout, extrator
   de richText lexical->texto, normalizacao de data). frontend/src/lib/content.ts
   (loaders que mapeiam Payload -> tipos da UI). Estrategia de transicao: se o Payload
   falha OU vem vazio (cliente ainda nao cadastrou), cai no mock de data/*. Assim que ha
   conteudo real, ele substitui. UI inalterada.
2. Paginas ligadas: blog (lista + detalhe /blog/[slug]), cases, imprensa e a HOME (banners
   carrossel+mini, categorias, campanhas, blog, cases, imprensa). Todas server components
   async. Produtos/produtosEcologicos e os diferenciais seguem mock (produto espera o
   schema do Plinio; diferenciais nao tem colecao).
3. Seed reproduzivel. backend/src/seed/post-teste.ts (Local API, idempotente) + script
   backend `seed:post-teste`. Cria um post com "teste" no titulo/resumo/conteudo pra
   validar o dado real. Gotcha: `payload run` resolve o import antes do async terminar;
   precisou de top-level await pra nao cortar a escrita no banco.
4. Testes: frontend/src/lib/content.test.ts, 12 casos (mapeamento, split de banners por
   posicao, filtro de ativo, richText->texto, normalizacao de data, fallback). Suite
   completa 28 testes verdes. Typecheck, lint e build (export) verdes.

Validado no navegador (regra 27): /blog, /blog/artigo-teste-seed, /cases, /imprensa e a
home. O post de teste aparece na lista, no detalhe e no teaser da home, substituindo o
mock. Gotcha de dev registrado: rodar `next build` com o `next dev` ativo corrompe o
.next (erro "Cannot find module ./565.js"); e cache, nao codigo. Corrigido limpando .next.

Adiado de proposito (nao e regressao):
1. Produtos, catalogo e PDP: esperam o schema do Plinio (S03-02).
2. Categorias no menu do header (LogoMenu) e no CatalogoClient: sao componentes client
   ligados a navegacao/catalogo; ficam no mock ate a fiacao de produto/nav. Com DB vazio
   nao ha divergencia (ambos caem no mock).
3. Pagina institucional de Revendedores: estatica, sem colecao no schema. Nada a ligar.
4. Sitemap ainda usa mock de posts/campanhas: revisar quando a fiacao de produto fechar.
5. ISR/revalidacao on-demand: com o S03-08 (hosting).

Onde paramos / proximo passo:
1. Fatia de conteudo do S03-04 pronta e validada. Push/PR apos autorizacao.
2. Proximo: destravar produto (S03-02 com o Plinio) libera catalogo, PDP, migration
   (S03-05) e a fiacao de categorias/campanhas no header. Sem isso, avancar em S03-06
   (captura de leads) que nao depende do schema de produto.

## 28/08/2026 (sexta) 21:30 BRT -- Piloto de produto (Squeeze 300ml) real no Payload

Branch feature/sprint-03-02-produto-piloto-squeeze (a partir da master). Fecha a fatia
piloto de S03-02 (schema de produto) e S03-11 (PDP com dado real). Material do Plinio
(Google Doc + planilha atualizada com slug/title tag + pasta de imagens) analisado: da para
piloto de 1 produto; o import dos ~88 e o catalogo completo com cor/imagem por SKU seguem
bloqueados (falta fonte estruturada de cor/tom e convencao de nome de imagem).

Conexao ao banco (destravou o dev). A conexao direta do Supabase e IPv6-only e a rede caiu o
IPv6, quebrando o backend. Migramos para o Session pooler (IPv4) e, para acabar com a classe
de erro de URI (prefixo duplicado, @ sumindo, encoding de senha), o payload.config passou a
aceitar parametros SEPARADOS (PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE); a senha vai crua.
DATABASE_URI segue como fallback. .env.example atualizado.

Backend. Produtos reescrito conforme docs/modelo-produto.md: dois codigos (codigoSite unique,
codigoCigam NAO unique por causa do CL/PB), SEO por produto (titleTag, metaDescription,
palavrasChave, altText), categorias multiplas (ate 3, primeira principal), ecologico booleano,
13 selos, especificacoes, logistica, impressao, canais, cores (array, cadastro manual). Grupo
`crm` no lugar de `erp`. Como o schema mudou muito e o push de dev do drizzle abre prompt de
rename, criei backend/src/scripts/reset-produtos.ts (+ script reset:produtos, roda com
PAYLOAD_DB_PUSH=false) para dropar so as tabelas produtos* (vazias) e o boot recriar limpo.

Seed. backend/src/seed/produto-squeeze.ts (+ script seed:squeeze), idempotente: semeia as 15
categorias validadas, sobe TODAS as imagens de backend/src/seed/assets/ (15 PNGs reais do
Squeeze, ~4 MB commitados para o seed ser reproduzivel; as 3 JPEGs de marketing ficaram de
fora por terem texto/logos de outros clientes embutidos) e cadastra o Squeeze 300ml com o
conteudo real da planilha (codigo 109/MV01109, subtitulo, descricoes, beneficios, ideal para,
diferenciais, especificacoes, SEO, selos BPA/uso permanente/reciclavel, faixa 4-a-15).

Frontend. PDP ligada ao Payload: frontend/src/lib/produtos.ts (getProdutoBySlug, mapeia
Payload -> tipo Produto + detalhe, fallback pro mock), produto/[slug] async, ProdutoView
renderiza foto real quando ha imagens (senao placeholder do wireframe). Tipo Produto ganhou
`imagens?`. Padding na foto principal (revisao do Fabio). Testes: produtos.test.ts (3 casos).
Suite 31 verdes. Typecheck, lint e build (export) verdes. Build CI-equivalente (backend
inacessivel) confirmado: a PDP degrada para mock/placeholder, sem vazar URL de imagem local.

Validado no navegador por Fabio (PDP do Squeeze com as 15 fotos, conteudo e specs reais).

DEPLOY: "subir pra prod" = GitHub Pages (wireframe), como sempre. IMPORTANTE: no CI nao ha
backend, entao o Pages continua com dado MOCK (fallback); o Squeeze real, o catalogo e as
imagens so aparecem rodando contra o backend local. Producao de verdade (backend hospedado,
Supabase Pro, R2, dominio) e o S03-08, ainda nao montado, depende de contas do cliente e DNS.

Onde paramos / proximo passo:
1. Merge do piloto na master (dispara o Pages). Push/PR apos autorizacao.
2. Para o catalogo completo: Plinio precisa entregar fonte de cor/tom por SKU e convencao de
   imagem casada ao codigo. So entao o import dos ~88+ produtos.
3. Producao real: S03-08 (hosting), quando destravar contas/DNS do cliente.

## 03/09/2026 (quarta) 17:52 BRT -- Squeeze real no mock para o Pages mostrar (sem backend)

Branch feature/mock-squeeze-fotos-pages. Objetivo: o link publico do GitHub Pages passar a
mostrar o Squeeze com as fotos reais, para o Julien mandar ao Plinio, sem depender de backend
hospedado. Como o Pages builda sem backend e cai no mock (fallback), a solucao foi deixar o
Squeeze no mock identico ao do banco.

O que foi feito:
1. As 6 fotos reais do Squeeze (cores azul, vermelho, verde, amarelo neon, laranja, branco)
   convertidas para webp (56 KB no total) em frontend/public/produtos/squeeze/.
2. O mock do Squeeze (frontend/src/data/produtos.ts, o produto-modelo do S03-11, ja com todo o
   conteudo) ganhou o campo `imagens` apontando para essas fotos (prefixadas com o basePath) e
   as 6 cores casadas na mesma ordem.
3. ProdutoView sincroniza cor<->foto quando ha uma foto por cor (imagens.length ==
   cores.length): clicar a cor troca a foto e vice-versa. Retrocompativel: produtos sem esse
   pareamento (inclusive o produto real do backend, com 15 fotos e 3 cores) seguem como antes.

Forward-compatible: quando o backend real subir, getProdutoBySlug volta a puxar do Payload e o
mock vira fallback de novo. Gates: typecheck, lint e build (export) verdes; build
CI-equivalente confirma que a PDP do Pages referencia as webp com basePath e os arquivos vao no
deploy. Validado no navegador por Fabio (em modo mock).

Contexto (por que mock e nao backend real): o Pages e estatico e buildado no CI sem backend;
mostrar o produto real ao vivo exige backend publico (Railway, ver docs/deploy-railway-homolog.md),
que ficou para depois. O mock com as fotos reais entrega a validacao visual do Plinio ja e de
graca.

Proximo passo: (1) merge dispara o Pages com o Squeeze e as fotos. (2) PLANEJAR o login do
Plinio para testar a area admin, que depende do backend publico (o /admin e servido pelo
backend, nao pelo Pages) -- entra junto do plano do Railway.

## 10/09/2026 (quarta) 17:29 BRT -- Config do deploy do backend no Railway (homolog)

Branch chore/railway-deploy-config. Fabio/Gabriel entrou no Railway (projeto heartfelt-courtesy)
pra subir o backend Payload como homolog pro Plinio ver. Preparei a config no repo pra o deploy
funcionar de primeira:
1. backend/package.json: novo script `start:railway` = `next start` (sem -p fixo), pra o Next
   usar a variavel PORT que o Railway injeta e ligar em 0.0.0.0 (o `start` normal fixa -p 3001,
   que quebraria o health check do Railway).
2. railway.json na raiz (config as code): builder RAILPACK, buildCommand
   `pnpm --filter backend build`, startCommand `pnpm --filter backend start:railway`,
   restart ON_FAILURE. Monorepo pnpm compartilhado: install roda na raiz, build/start filtram
   o backend.

Nao mexe no app (next.config do backend ja e servidor normal, sem export/basePath). O deploy
real e o teste. Proximos passos na tela do Railway: conectar o repo CTAdigital12/bbbrindes,
setar as variaveis (PG* do Supabase, PAYLOAD_SECRET, PAYLOAD_DB_PUSH=false pra nao rodar drizzle
push interativo, NEXT_PUBLIC_SERVER_URL=https://${RAILWAY_PUBLIC_DOMAIN}, FRONTEND_URL do Pages),
Generate Domain e deploy. Backend usa o MESMO Supabase de dev (via pooler), entao o Squeeze
piloto ja aparece na API; imagens so depois do R2 + reseed. Ver docs/deploy-railway-homolog.md.

## 14/09/2026 (domingo) 12:49 BRT -- Railway: apontar build/start da raiz pro backend (o railway.json era ignorado)

Branch chore/railway-root-build-backend. O deploy no Railway (via railway up, CLI, conta do
cliente/Plinio, workspace "Plinio Bevervanso's Projects") estava subindo o FRONTEND por engano
e crashando (`next start` nao funciona com output: export). Causa: o Railpack ignora o
railway.json (deprecado; a CLI empurra o IaC .railway/railway.ts, que so aplica com
`railway config apply`, nao no railway up) e SEMPRE roda o `pnpm run build` e `pnpm run start`
da raiz, que apontavam pro frontend.

Correcao deterministica: os scripts da raiz `build` e `start` agora apontam pro backend
(`pnpm --filter backend build` e `pnpm --filter backend start:railway`). Adicionados
`build:frontend` e `start:frontend` pra nao perder o atalho do front. O CI do Pages usa
`pnpm --filter frontend build` explicito (deploy.yml linha 42), entao NAO quebra. Removi o
railway.json (ignorado/deprecado) pra ter uma fonte de verdade so. O `start` do front era
`next start`, que ja quebrava com export, entao repurpor a raiz nao tira nada util.

FALTA no dashboard do Railway (o usuario faz, sao os segredos): setar Variables (PG* e
PAYLOAD_SECRET do backend/.env local, PAYLOAD_DB_PUSH=false, FRONTEND_URL=https://ctadigital12.github.io,
NEXT_PUBLIC_SERVER_URL=https://${RAILWAY_PUBLIC_DOMAIN}), Generate Domain, e rodar `railway up`
de novo. Ai o Railpack builda o backend (next build pesado) e sobe conectado no Supabase.
Imagens so depois do R2 + reseed. Ver docs/deploy-railway-homolog.md.

## 14/09/2026 (domingo) 18:05 BRT -- Backend no ar no Railway (homolog), via CLI

Subimos o backend Payload no Railway como homolog pro Plinio. Nao deu pra conectar via GitHub
(o app do Railway na org CTAdigital12 so um OWNER libera; unico owner e a conta "Raizhe"), entao
foi por `railway up` (CLI). Workspace do cliente (Plinio), project/service heartfelt-courtesy,
dominio https://heartfelt-courtesy-production-3747.up.railway.app .

Gotchas resolvidos (detalhe em docs/deploy-railway-homolog.md secao 11):
1. Railpack ignora o railway.json (deprecado) e roda o `pnpm run build`/`start` da RAIZ. Como
   apontavam pro front, subia o front e crashava. Fix (PR #41, ABERTO): scripts da raiz ->
   backend; removido railway.json. Pages CI usa --filter frontend, nao quebra.
2. PORT: start:railway = next start sem -p (usa a PORT do Railway).
3. Variaveis: 5 nao-segredo via CLI, 4 creds coladas do .env. Mesmo Supabase de dev.
4. PGUSER estava com o valor do HOST (confusao) -> pooler "tenant not found". Corrigido lendo do
   .env.
5. FINAL: projeto Supabase (free) estava PAUSADO -> pooler "tenant not found" mesmo com creds
   certas. Despausado no dashboard; o Railway reconecta sozinho.

Imagens ainda 404 (arquivos no disco do dev; falta R2 + reseed). PROXIMO: validar 200 na
/api/produtos e /admin apos o Supabase voltar; mergear PR #41; depois R2 + reseed pras fotos e
ligar o build do Pages no backend.

## 14/09/2026 (domingo) 21:21 BRT -- Imagens do homolog no Supabase Storage (nao R2), fotos servindo 200

Decisao de arquitetura: pro HOMOLOG as imagens vao no Supabase Storage, nao no Cloudflare R2.
Motivo (pergunta do Fabio, procede): o Supabase Storage e S3-compativel (doc oficial), o plugin
@payloadcms/storage-s3 fala com qualquer endpoint S3, e o payload.config ja tem forcePathStyle:true.
Entao e so setar as 5 vars S3_*, sem conta nem cartao novo e sem depender do checkout do Cloudflare.
Menos dependencia externa (lente MVP). As imagens ficam no mesmo projeto Supabase que ja pausa por
inatividade, entao caem junto com o banco, o que nao piora nada (o homolog cai inteiro de qualquer
jeito). PRODUCAO continua Cloudflare + R2 por causa do egress (Supabase free = 5 GB/mes depois
US$0,09/GB; R2 = egress zero), que so pesa em trafego real de catalogo grande.

Config: bucket privado `media` no projeto Supabase (ref haxgqcpgvhzcvakhixxi), endpoint
https://haxgqcpgvhzcvakhixxi.storage.supabase.co/storage/v1/s3, regiao us-east-2, par de chaves S3
gerado no dashboard (Storage > S3 Connection). As 5 vars (S3_BUCKET, S3_ENDPOINT, S3_REGION,
S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) o Fabio setou no service heartfelt-courtesy pelo painel
(as 2 secretas o proprio Fabio colou; a IA nao recebe segredo). Gotcha do painel: o Raw Editor e
tudo-ou-nada e ia apagar as PG*, disparando o aviso "Postgres authentication change". Resolvido
adicionando as 5 pelo botao New Variable, sem tocar nas existentes.

Reseed das fotos: o seed produto-squeeze.ts reaproveita midia por `alt`, entao so rodar de novo NAO
re-sobe pro Storage (acha as antigas e reusa). Criei backend/src/seed/reset-squeeze-media.ts (untracked)
que apaga as midias do Squeeze por alt. Rodei os dois seeds com o ambiente do Railway injetado via
`railway run --service heartfelt-courtesy -- bash -c "cd backend && ./node_modules/.bin/payload run <seed>"`
(as chaves S3 entram no processo sem passar pela IA; o `railway run` chamando pnpm falha no Windows
porque cai no cmd.exe, por isso o bash -c chamando o bin direto). Reset apagou 17 midias; o seed
recriou 15 (upload pro Storage) e o produto (id=3).

Verificacao ponta a ponta: rodei o seed da MINHA maquina, entao o container do Railway nao tem os
arquivos em disco. Ele so serve porque busca no Supabase Storage. GET
/api/media/file/0000572_squeeze-300-ml.webp retorna 200 image/webp ~13 KB. Upload e leitura via S3
confirmados. A /admin > Media e a API /api/produtos (15 imagens no Squeeze) mostram as fotos.

PROXIMO: mergear PR #41 (fix build/start da raiz, ainda ABERTO); ligar o build do Pages no backend
(NEXT_PUBLIC_BACKEND_URL no deploy.yml) pra o site publico mostrar o produto real com fotos; avisar
Julien/Plinio que o Supabase free RE-PAUSA por inatividade (homolog cai sozinho de tempos em tempos;
producao pede Supabase Pro).

## 15/09/2026 (segunda) 19:11 BRT -- Pages le produtos e categorias reais do backend (Railway)

PR #41 mergeado (merge commit bb7c8f2) e master sincronizada. Branch feature/front-produtos-do-backend.
Objetivo: o site publico (GitHub Pages) mostrar o produto REAL com foto, nao so o mock.

Descoberta: o wiring ja estava quase todo pronto no front, no padrao "a fonte troca, a tela nao".
frontend/src/lib/payload.ts le de NEXT_PUBLIC_BACKEND_URL (timeout 4s, throw em falha); produtos.ts
(getProdutoBySlug) e content.ts (getCategorias, getPosts, ...) buscam no Payload e caem no mock em
erro OU colecao vazia. A PDP usa generateStaticParams com os slugs do mock (que ja inclui o Squeeze)
e no build o getProdutoBySlug troca pelo dado real. Faltava so uma coisa: o deploy.yml nao setava
NEXT_PUBLIC_BACKEND_URL, entao no CI virava localhost:3001, o fetch falhava e caia no mock.

Mudanca (unica de codigo): o step de build do deploy.yml passou a setar
NEXT_PUBLIC_BACKEND_URL=https://heartfelt-courtesy-production-3747.up.railway.app . Degrada com
seguranca: se o backend estiver fora (Supabase free pausa), cada leitura da timeout em 4s e o front
cai no mock, o build nunca quebra.

Verificacao: build local com a env gerou out/produto/squeeze-300ml-personalizado/index.html com as 15
URLs de imagem do Railway, o headline real e a spec Heat transfer. Servido em localhost:8000 e
validado no navegador pelo Fabio (regra 27): PDP do Squeeze com dado e fotos reais, cores e galeria.
Home mostra as 15 categorias reais. Catalogo segue mock de proposito (senao mostraria 1 produto so;
clicar no Squeeze leva pra PDP real).

Escopo (duvida do Fabio "achei que teriamos muito mais imagens"): so o Squeeze piloto esta no backend,
e as 15 imagens sao angulos do MESMO SKU. Os ~196 produtos do CSV NAO foram importados; imagem por
SKU e um dos 2 bloqueios pendentes do Plinio. O template esta em docs/importacao-catalogo/ (tem
coluna "imagens"), mas o CSV completo (via Drive) nao esta no repo e nao sabemos se a coluna de imagem
veio preenchida. Importacao do catalogo = proxima tarefa, depende das imagens de origem.

Nao mexe: login de revendedor continua sem funcionar Pages<->Railway (cookie cross-site).
PROXIMO: abrir PR desta branch; depois confirmar a origem das imagens do catalogo pra planejar o
seed:catalogo.

## 22/09/2026 (segunda) 19:20 BRT -- Deploy real no ar + importador do catalogo (158 SITE=ok)

Retomada apos a sessao cair no meio da criacao do PR #42.

1. PR #42 (front le o backend) foi mergeado. O deploy do Pages tinha caido no MOCK porque o Supabase
free RE-PAUSOU apos ~1 semana (confirmado: backend em 500). Fabio deu Restore, confirmei o backend em
200 e re-disparei o build com `gh workflow run deploy.yml --ref master`; o publico passou a servir o
Squeeze real (15 fotos do Railway inline no HTML). LICAO: homolog no free exige unpause + rebuild
antes de mostrar pro Plinio; estavel 24/7 pede Supabase Pro.

2. Planilha do catalogo identificada: versao AGOSTO_26 (em Downloads), 196 produtos, 158 SITE=ok, com
TODO o texto (nome, subtitulo, descricoes, beneficios, ideal, diferenciais, specs, SEO, categorias,
selos, logistica, impressao, canais). NAO tem coluna de imagem (so "Alt text"): as fotos seguem so
do Squeeze. Correcao de rumo: nao faltava a planilha (falei mal antes), falta a IMAGEM por produto.

3. Importador do catalogo (S03-05), escopo escolhido pelo Fabio = 158 SITE=ok, DATA-ONLY:
   a. docs/importacao-catalogo/build-catalogo-json.py: le o CSV bruto e gera JSON normalizado em
      backend/src/seed/data/catalogo.json. O CSV e o JSON ficam FORA do repo publico (so a logica e
      versionada; .gitignore /src/seed/data/). Mapa de 14 nomes de categoria -> slugs, parser de
      listas (1 por linha, dropa bullet), especificacoes (pares alternados), richText por paragrafo,
      dedup de slug. Validacao: 0 avisos, 158 exportados.
   b. backend/src/seed/catalogo.ts (npm run seed:catalogo): upsert por codigoSite. DATA-ONLY, NAO
      toca em imagens/imagemAmbientada/cores (o update do Payload preserva o que nao vem no data),
      entao o Squeeze mantem as 15 fotos. Tem CATALOGO_DRY=1 pra validar sem gravar. Rodado com o
      ambiente do Railway injetado (mesmo Supabase que a API le).
   Resultado: DRY = 157 criar / 1 atualizar; run real = 157 criados, 1 atualizado. Verificado na API:
   totalDocs=158, Squeeze com imagens=15 (preservadas), Green 801 com 3 categorias e 9 selos, 0
   produtos sem categoria, so 1 produto com imagem (o Squeeze).

Entram tambem neste commit os seeds admin.ts (cria/reseta admin) e reset-squeeze-media.ts (apaga
midia por alt pra reupload), que estavam untracked de sessoes anteriores.

ESCOPO DO QUE APARECE: os 158 estao no BACKEND (/admin e API). O site PUBLICO ainda NAO mostra o
catalogo real, porque a listagem e o generateStaticParams do front vem do MOCK; so o Squeeze aparece
real no publico (o slug dele esta no mock). PROXIMO: ligar a listagem do catalogo e o
generateStaticParams no backend (mudanca de front, com validacao visual), sabendo que a maioria entra
sem foto (placeholder) ate as imagens do Plinio.

## 06/11/2026 14:31 BRT: FB-6, fechamento do reskin friendly do admin

Epico eKyte 10941087. Branch feat/admin-reskin-friendly sincronizado com origin/master
9a512fb, preservando os arquivos preparados e a validacao visual local ja aprovada pelo Fabio.
O reskin torna duraveis as cores verdes, o menu lateral, a marca BB e o dashboard de boas-vindas.
Ajustes finais: icone B unico que cabe no topo, primeiro nome Fabio e alerta que abre a lista
filtrada de produtos sem foto. Links do dashboard usam o componente Link do Next para passar no lint.
ImportMap preserva S3ClientUploadHandler e registra os tres componentes customizados.
Incluidos os scripts seed-linha-do-tempo.ts e smoke-prod.mjs; payload-types.ts permanece fora do commit.
Nenhum schema ou dado de producao alterado nesta sessao. O seed ja executado anteriormente nao foi repetido.

Validacao: TypeScript e lint dos arquivos alterados aprovados; build isolado de producao aprovado
antes e depois do ajuste de Link. Renderizacao dos componentes confirma Fabio,
B unico, quatro atalhos e URL do filtro. A API confirmou 9 produtos sem foto, todos sem imagens.
Smoke antes do deploy: produtos/categorias/configuracoes/institucional/depoimentos em 200;
155 produtos, 14 categorias e 2 depoimentos. A contagem de produtos considera a remocao do item de teste.

Proximo passo desta entrega: commit, push como Fabio-raizhe, PR e merge, seguido de
railway up backend --path-as-root e verificacao da producao. A2 e cargas de dados seguem fora deste lote.
## 06/11/2026 15:03 BRT: FB-6, campanhas do painel como fonte do site

Prioridade solicitada pelo Fabio apos a Joy encontrar Campanhas vazio enquanto a Black aparecia na home.
Branch fix/fb6-campanhas-painel-site, worktree isolado bbbrindes-campanhas, base origin/master 45a33c6.

Carga APLICADA em producao: as 13 campanhas da base atual do site, 12 artes existentes enviadas/reutilizadas
na Media e 8 produtos iniciais por campanha. Esta selecao reproduz o criterio anterior do site
(ecologicos/lancamentos); nao representa curadoria comercial nova. Ano Novo segue sem arte, como na base.
Seed idempotente src/scripts/seed-campanhas.ts: simulacao por padrao; exige CAMPANHAS_APPLY=1 para gravar;
preserva campanhas existentes. Repeticao apos a carga: 0 criadas, 13 preservadas. Nenhum schema alterado.
O token de rebuild foi removido somente do processo local do seed para evitar publicacoes durante a carga;
as variaveis e os hooks do servidor continuam intactos.

Integracao preparada: menu desktop/mobile, grade da home e sitemap leem as campanhas publicadas do painel.
Nome, mes, imagem e produtos acompanham o cadastro. Inativos e listas vazias nao voltam ao mock.
Falha de API impede o build e preserva a publicacao anterior. Remover todos os produtos deixa a selecao
vazia no site. Banners com CTA para /campanha/slug deixam de apontar para campanhas retiradas;
banners de catalogo e institucionais mantem seu controle proprio em Banners do hero.
Rotacao da home usa o mes do cadastro, incluindo a virada do ano. Campanha nova sem arte ganha card verde.
Caso sem campanhas tratado no export do Next: parametro tecnico nao linkado, com resposta de pagina 404.

Validacoes: 39 testes aprovados; lint e TypeScript do front aprovados; build do front com 13 paginas
aprovado. Build com API local sem campanhas tambem aprovado, sem paginas antigas nem campanhas no sitemap.
Smoke da producao aprovado: produtos 155, categorias 14, depoimentos 2; cinco endpoints em 200.
Navegador desktop/mobile: 13 links no menu, Black Friday com imagem valida e 8 produtos, sem erros de pagina.
Preview: http://localhost:3042/bbbrindes/ e /bbbrindes/campanha/black-friday/ .
Cache de fetch do worktree isolado limpo apos detectar snapshot parcial da carga; rebuild final confirmou 13.

Arquivos existentes longos mantidos por contexto: page.tsx apenas delega campanhas ao novo CampanhasHome;
content.ts remove a implementacao de campanhas para o modulo dedicado lib/campanhas.ts. REGISTRO.md e
historico cumulativo. Nenhum arquivo novo supera 400 linhas. payload-types.ts gerado pelo CLI fora do commit.

Aguardando o aceite visual do Fabio conforme regra 27 do CLAUDE.md antes de push/PR. Depois: PR, merge,
rebuild do Pages, deploy backend para os textos de ajuda da collection e smoke. Cadastros ja estao no admin.
### 06/11/2026 15:16 BRT: aceite visual recebido e arte de Ano Novo concluida

Fabio aprovou explicitamente: Aprovado, pode publicar. A regra 27 esta atendida para esta integracao.
Ano Novo recebeu arte propria (adaptacao da arte BB existente via image_gen, verde/dourado, sem copy nova).
Arquivos WebP versionados em frontend/public/img/banners; prompt e origem em docs/campanhas-ano-novo-arte.md.
Script idempotente seed-campanha-ano-novo.ts preenche somente imagem ausente, preservando os demais campos.
Executado: campanha id13, media1310. API de producao confirmou 13 campanhas ativas e 13 com imagem.
A verificacao do admin aqui foi pelos dados/configuracao que alimentam a tela, sem sessao autenticada no navegador.
O frontend continua com selecao inicial de produtos preservada; curadoria comercial especifica pode ser editada no painel.
Publicacao autorizada: push Fabio-raizhe, PR, merge e deploy dos textos de ajuda do backend.
## 06/11/2026 16:41 BRT: FB-6, admin conforme mock da Joy, previa para Fabio

Fabio autorizou implementar e definiu que ele fara a validacao visual. Nova branch
feature/admin-mockup-fiel em worktree bbbrindes-admin-mockup, base origin/master 247657e.
Primeira etapa: menu/barra, dashboard, lista e editor de Produtos. Estilos, logo e icones
reaproveitados do HTML BB-Brindes_Admin-Mockup (2).html. Nenhuma imagem criada.
Mapeamento e limites documentados em docs/admin-mockup-fiel.md.

API e schema existentes preservados. Editor com salvamento parcial, fotos/biblioteca,
cores, categorias, selos, ficha, SEO e comercial; preco/estoque somente leitura. O site
passa a respeitar canais.site em listas/PDP/sitemap. Sem novo rascunho versionado,
agendamento, lixeira ou roles. Descricao editada como texto simples, mantendo Lexical
original quando intocado. Outros modulos continuam nativos, acessiveis no novo menu.

Validacoes: 54 testes aprovados, lint, TypeScript, builds backend/frontend e export
com catalogo vazio aprovados. Chrome verificou filtros, paginas, abas, save parcial,
erro sem perda, duplicacao, publicar/despublicar, biblioteca, upload local, ordem de
fotos, modal e menu movel. ImportMap com S3 regenerado, handler preservado. Sem alteracao
de payload-types.ts. Arquivos novos ate 400 linhas, funcoes novas com complexidade ate 10;
pagina existente de produto recebe apenas ajuste localizado para export vazio.

Previa http://localhost:3044/admin usa os componentes reais com GETs publicos da base
atual e escritas somente em memoria local. Conferencia autenticada do save real segue
pendente. Sem alteracao de dados de producao, sem commit/push/PR/deploy desta etapa.
Proximo: Fabio validar Painel/Produtos; ajustar feedback e obter aceite explicito antes
de push/PR conforme regra 27. Nao gerar artes: material faltante deve vir da designer Joy.

### 06/11/2026 16:59 BRT: aceite visual do Fabio e correcao do endereco de produto

Fabio aprovou explicitamente a previa: "ta aprovado". Regra 27 atendida para menu,
painel e Produtos. Publicacao autorizada conforme fluxo combinado. Tambem apontou
que o endereco mostrado no editor abria a pagina nao encontrada do site antigo.
Conferido: https://bbbrindes.com.br/produto/copo-mug-550ml-ecologico-colors = 404;
https://ctadigital12.github.io/bbbrindes/produto/copo-mug-550ml-ecologico-colors/ = 200.
Causa: texto de URL fixo herdado do mock. Corrigido para usar a mesma origem atual dos
botoes Ver site/Ver no site, com link clicavel para produto publicado. Nao publicado
mostra apenas o endereco previsto. Sem mudanca de dominio, DNS ou site antigo.

Base remota reconferida: origin/master continua 247657e. Autor fabio e conta ativa
Fabio-raizhe conferidos. Lint com limite de complexidade, 12 testes de admin e tipos
revalidados apos a correcao; build local final aprovado. Link corrigido tambem
conferido no Chrome, com pagina real em 200. Front mantem os 42
testes aprovados e builds real/vazio da etapa anterior, sem nova alteracao funcional.
Proximo passo autorizado: commit/push/PR/merge e railway up do backend desta branch.

### 06/11/2026 17:13 BRT: publicacao confirmada e compatibilidade dos seletores

PR #121 mergeado: commit 0976603, master e5ad9c8. Push Fabio-raizhe. Railway deployment
932b614f-d62a-4aec-bcbf-9e55d038507d SUCCESS; Actions 42284942571 SUCCESS. API 200:
155 produtos, 14 categorias, 13 campanhas e 14 banners. Logo nova e login em 200.
Chrome confirmou rota privada redirecionando ao login, sem erro de pagina. Produto
no Pages em 200 e sitemap com 155 produtos. Conferencia autenticada manual pendente.

Fabio reforcou preservar os cadastros porque Plinio pode estar testando; informou nao
saber se ele esta mexendo neste momento, e que nao quer encontrar o painel vazio.
Nenhum cadastro, imagem, usuario, schema ou variavel foi alterado por estes deploys.

A revisao identificou que views personalizadas de Produtos tambem sao usadas pelos
drawers de relacionamento. Branch fix/admin-product-drawers criada da master e5ad9c8.
Correcao isolada: paginas completas usam o visual aprovado; seletores e formularios
embutidos usam DefaultListView/DefaultEditView do Payload. Preserva filtros, selecao e
callbacks do formulario pai. Allowlist de props cliente evita serializar req/payload/
usuario. Nao altera layout de outras areas nem contratos de API.

17 testes do admin aprovados (cinco novos de regressao), lint com complexidade ate10,
TypeScript e build Payload aprovados. Front sem mudancas adicionais. Proximo passo:
publicar exclusivamente esta correcao de compatibilidade e repetir smoke de leitura.

### 06/11/2026 17:23 BRT: lockfile para deploy isolado do backend

PR122 mergeado (commit16cb1b6, master665fbf2), Actions42286686761 SUCCESS. Deploys
5c8ebd67 e fcfab2cb falharam na instalacao, por pacotes AWS SDK transitivos recem
publicados dependerem de versoes ainda ausentes no registro. A tentativa repetida
ocorreu apos confirmar o primeiro pacote disponivel, mas encontrou outro na mesma
situacao. A versao ativa continuou932b614f(PR121), API200 com155 produtos. Nenhuma
mudanca de dados, schema ou variavel. Fabio foi informado durante a verificacao.

Causa do empacotamento: upload backend --path-as-root nao inclui pnpm-lock da raiz.
Branch chore/backend-deploy-lockfile criada da master665fbf2. Lockfile isolado gerado
com o importador backend e resolucoes identicas as do lockfile principal. Zero novas
dependencias/resolucoes; principal inalterado. Instalacao limpa e congelada aprovada,
seguida de build Payload completo aprovado com as dependencias dessa copia isolada.

Arquivo gerado backend/pnpm-lock.yaml tem9920 linhas; grafo integro nao pode ser
partido, justificando regra18. Procedimento em docs/backend-deploy-lockfile.md.
Proximo passo: publicar somente esse ajuste de empacotamento para concluir o deploy
da compatibilidade dos seletores, mantendo os cadastros e as APIs atuais.

## 06/11/2026 17:39 BRT: coluna direita do editor de Produtos

Fabio reportou no print de producao que Novo produto estourava horizontalmente.
Branch fix/admin-product-editor-overflow criada da origin/master4ae9a05 atualizada.
Causa reproduzida com CSS real do Payload: .card nativo aplica display:flex,padding e
largura aos cartoes do mock. Em1280px, a pagina chegava a1536px de largura. A previa
anterior nao importava os estilos nativos e por isso ocultava essa colisao.

Correcao somente visual: cartoes personalizados usam bb-card; botoes recebem margin0;
colunas/controles podem encolher e editor empilha em telas ate1000px. Cartoes nativos,
seletores, salvamento e APIs mantidos. Previa passou a carregar os stylesheets reais
publicos do Payload antes dos estilos locais e a reproduzir a classe da moldura.

Chrome:24 combinacoes de criacao,edicao,painel,listagem em1440/1280/1024/900/768/390px,
zero overflow horizontal ou controles fora dos cartoes, zero erro de pagina.17 testes
admin, lint, TypeScript e build final aprovados. Screenshots antes/depois emTEMP.
Previa http://localhost:3044/admin/collections/produtos/create pronta para Fabio.
Sem gravacao em producao; sem commit,push,PR ou deploy desta correcao. Aguardando
aceite visual conforme regra27 antes de publicar.

### 06/11/2026 17:43 BRT: correcao visual aprovada para publicacao

Fabio conferiu a previa e respondeu: "Aprovado, pode publicar". Regra27 atendida para
esta correcao. Base remota continua4ae9a05; autorfabio/emailoficial e contaFabio-raizhe
conferidos. Publicar somente o isolamento CSS dos cartoes, responsividade e a melhoria
da previa que reproduz o CSS real. Sem alteracao de dados ou comportamento de API.

## 06/11/2026 18:09 BRT: validacao de cores e orientacao durante publicacao

Fabio aprovou Novo produto e pediu mensagem amigavel para Cores1>Nome. Depois
confirmou que a pagina de um cadastro recente surgiu apos o rebuild e pediu tratar
a404preta. Frente passa a focar essas mensagens; nenhum novo modulo do mock iniciado.
Branchfix/admin-product-validation criada deorigin/master3b13af0, sem outros deltas.

Corvazia bloqueada antes do envio, com nome/numero emPT, aba correta, foco e destaque.
Erro estruturado Payload tratado no cliente sem perder os valores. Aviso persistente
junto ao endereco do produto explica que o site atualiza em alguns minutos. Mensagem
de salvar sem publicar diferenciada. Sem alteracao de API/schema/cadastros.

404propria BB Brindes substitui a tela padrao. Texto condicional para cadastro recente,
botoesretry/catalogo/inicio, mesmo cabecalho/rodape e status404/noindex preservados.
Sem artes novas. Detalhes e referencias emdocs/produtos-mensagens-publicacao.md.
67testes(25admin+42front),lint,tipo ebuilds completos aprovados. Chrome validou erro
local/servidor sem perda e postagem somente em memoria;404em6cenarios incluindo dark
mode/celular,botao retry e produtoexistente200. Previa404localhost3047 e admin3044.
Sem commit,push,PR oudeploy neste lote. Aguarda aceite visual da nova404(regra27).

### 06/11/2026 18:12 BRT: mensagens e pagina amigavel aprovadas

Fabio aprovou explicitamente a nova pagina404 para publicar junto das mensagens de
validacao: "Aprovado, pode publicar". Regra27 atendida. Baseorigin/master permanece
3b13af0; autorfabio/emailoficial e contaFabio-raizhe conferidos. Publicacao autorizada
somente deste lote, sem schema, carga, exclusao de dados ou artes novas.

## 07/11/2026 12:58 BRT: handoff para continuidade no Claude

Fabio pediu resumo detalhado, memória e documentação para continuar em outro chat.
Conferência somente de leitura: HEAD/origin/master bc442a1, PRs #119 a #125 mergeados,
Railway 9975b15e SUCCESS e Actions 42294926756 SUCCESS.
APIs HTTP 200: 156 produtos, 14 categorias, 13 campanhas, 14 hero-slides e 1218 mídias.

Banners do hero está apenas iniciado na branch feature/admin-hero-friendly:
seis arquivos untracked em admin/hero e nulabilidade em friendly/model.ts.
Ainda faltam editor, SCSS, integração, prévia em memória, importMap e testes.
Sem commit, push, PR ou deploy desta frente. Bug vazio/todos inativos ainda não corrigido.

Criados docs/HANDOFF-CLAUDE-ADMIN-HERO-2026-11-07.md e docs/admin-hero-friendly.md.
Memória específica criada e indexada; notas anteriores apontam para este estado.
Preservar esboços e cadastros. Próximo: concluir, testar, abrir prévia e obter
aceite visual específico de Banners antes de publicar. Nenhuma arte ou dado alterado.
Documentação permanece local. REGISTRO.md mantido como histórico cumulativo.

## 07/11/2026 13:20 BRT: Banners do hero concluídos para validação na prévia

Frente feature/admin-hero-friendly, base bc442a1. Lista e editor de Banners do hero
adaptados ao mock da Joy, com os campos REAIS da collection hero-slides (sem copiar os
controles fictícios do mock: nada de datas início/fim, posição lateral ou agendamento).

O que foi feito nesta sessão:
1. Revisados e mantidos os seis esboços (hero-model, hero-data, HeroIcon, HeroList,
   HeroListRow, HeroPreview). Acrescentados ICON_OPTIONS/THEME_OPTIONS no modelo e o
   helper heroStatus nos dados.
2. Editor novo: HeroEditor.tsx + HeroFields.tsx + HeroImageField.tsx. Nome interno,
   imagens desktop/mobile (biblioteca + upload até 15 MB, reutilizando MediaPicker/
   uploadImage), etiqueta com ícone, título em três partes (destaque em verde),
   texto de apoio, botão (texto + link validado), tipo mensal/fixo, mês, ordem, tema
   e chave de ativo. Gravação por PATCH parcial; criação por POST; prévia imediata.
3. Views privadas de servidor: HeroListView.tsx e HeroEditView.tsx, com auth
   (redirect /admin/login), permissões por hero-slides e Local API overrideAccess:false
   + user. Preservam o formulário nativo dentro de drawers (reutilizam a fronteira de
   NativeProductViews e o filtro de props do servidor).
4. Collection hero-slides passou a apontar list/edit para as views amigáveis.
   importMap.js recebeu HeroListView e HeroEditView (S3ClientUploadHandler preservado).
5. SCSS bb-hero-* dentro de .bb-admin (mockup.scss): prévia fiel ao carrossel real
   (tema escuro/claro, etiqueta com ícone, destaque verde, dois CTAs) e controles do
   editor. Classes novas isoladas, sem colidir com .card do Payload.
6. Prévia 3044 integrada: rota de Banners no app.tsx e CRUD em memória no
   fixture-api.cjs (grava só na memória, nunca na produção).
7. Bug do frontend corrigido: getHeroSlides em content.ts só cai nos exemplos locais
   quando o backend FALHA (catch); resposta real vazia ou com tudo inativo é
   respeitada (retorna []). HeroSlider.tsx trata slides=[] sem caixa vazia nem divisão
   por zero (early return após os hooks), preservando os banners laterais da home.
8. Exclusão de banner deixada FORA de propósito (evitar apagar cadastros reais de
   Fabio/Plínio; o handoff marca exclusão como opcional). Duplicar continua disponível.

Checks verdes: tsc do backend sem erro; 38 testes admin (13 novos de hero-data);
46 testes frontend (4 novos de getHeroSlides, +content.test); next lint do frontend
sem avisos. Build e importMap do admin real (generate:importmap com ambiente S3) a
conferir no deploy; a validação de Fabio é pela prévia 3044.

Sem commit, push, PR ou deploy. Nenhuma arte gerada e nenhum dado de produção alterado.
Aguarda aceite visual específico de Banners (regra 27) antes de publicar.

## 07/11/2026 15:25 BRT: Página inicial amigável (global conteudo-home)

Banners do hero já foram publicados (PR #126, master c23a744; backend via railway up).
Depois Fabio pediu para seguir e escolheu: Página inicial fiel ao mock V.home, com prévia
completa de todos os blocos, mas entregue em PARTES menores (validando cada uma na prévia 3044).

Confirmado na doc oficial do Payload: global aceita view de edição customizada
(admin.components.views.edit) e update de global é POST /api/globals/:slug (depth suportado).

Entregue (Partes 1 a 3, aprovadas por Fabio na prévia):
1. Parte 1: fundação + selos de confiança + diferenciais + bloco de urgência + prévia ao vivo.
2. Parte 2: banner eco (Linha Green) + bloco eco escuro (com linhas e imagem) + prévia.
3. Parte 3: depoimentos + FAQ + CTA final + prévia. Editor completo (8 blocos).

Como foi feito: novos arquivos em backend/src/admin/home (home-model, HomeIcon, home-data,
HomePreview, HomeBlocks, HomeEditor, HomeEditView). O editor carrega o global inteiro, edita
em acordeões com arrays (adicionar/remover/reordenar), imagens pela biblioteca (reusa
HeroImageField) e prévia ao vivo fiel ao site. O save manda TODOS os blocos (nenhum some),
mapeia imagem para id e preserva ids das linhas. Validação amigável PT cobra icone/titulo dos
selos e diferenciais, texto/autor dos depoimentos e pergunta/resposta do FAQ.

Parte 4 (fechamento): a collection/global conteudo-home passou a apontar o edit para
/admin/home/HomeEditView; importMap recebeu a entrada (S3ClientUploadHandler preservado);
SCSS bb-home-* dentro de .bb-admin; prévia 3044 integrada (rota + save em memória). SEM schema
novo. Diferenciais na prévia carregam o SVG real do site; ícones dos selos desenhados no admin.

Checks: tsc do backend sem erro; 46 testes de admin (8 novos de home-data); arquivos < 400
linhas. Prévia 3044 valida cada parte (save e2e conferido por HTTP: textos, arrays, imagens
viram objeto com url, tudo restaurado). Sem alterar dados de produção.

Fabio validou as partes na prévia e autorizou seguir. Deploy do backend (railway up) entregue
como bloco para Fabio rodar (regra railway/deploy). Autor fabio/email oficial, conta Fabio-raizhe.

## 07/11/2026 16:15 BRT: Campanhas amigáveis (collection campanhas)

Depois da Página inicial, Fabio pediu para continuar e escolheu Campanhas. Fabio decidiu
subir para testar em produção; optou por fechar o seletor de produtos e publicar o editor
completo (sem a janela de regressão de produtos read-only).

Entregue: tela amigável de Campanhas, substituindo a nativa.
1. Lista (ligar/desligar, buscar, filtrar) com miniatura, mês, nº de produtos e status.
2. Editor: nome, mês (sugestões), chamada, imagem (biblioteca/upload), texto da página
   (textarea convertido para richText no salvar), chave de ativo, e seletor de produtos em
   destaque (buscar em /api/produtos paginado, adicionar/remover por chips). Prévia ao vivo
   do card (igual ao grid "Campanhas e datas") e do resumo da página.
3. Gravação por PATCH parcial: slug protegido, imagem vira id, produtos viram ids.

Técnico: views de servidor CampanhaListView/CampanhaEditView (overrideAccess:false + user,
drawers nativos preservados); registradas em Campanhas.ts (components.views) e no importMap
(S3 handler preservado). SCSS bb-camp-*/bb-prod-* em .bb-admin. Prévia 3044 integrada (rotas +
save em memória + GET /api/produtos de busca). SEM schema novo.

Checks: tsc do backend sem erro; 55 testes de admin (9 novos de campanha-data); arquivos < 400
linhas. Prévia 3044: save e2e das campanhas 4/4 PASS + seletor de produtos 4/4 PASS (lista
paginada 156 produtos, busca por nome, imagem no thumb, salvar nova seleção). Sem alterar dados
de produção. Deploy do backend (railway up) entregue como bloco para Fabio. Conta Fabio-raizhe.

## 04/12/2026 11:02 BRT (sexta) — permissões de contas no painel

Na branch `fix/admin-permissoes-usuarios`, contas novas e contas sem perfil assumem
Visualizador. O primeiro cadastro de uma instalação vazia recebe Administrador.
Só administradores podem criar e remover contas do painel e alterar o perfil de
outra conta. A conta do próprio administrador fica protegida na exclusão individual
e em lote. O Editor mantém acesso para cadastrar e editar cores da paleta.

Antes de publicar, confirme que há pelo menos uma conta com `role = 'admin'` no
ambiente de destino e identifique quem deve ter esse papel. Se for necessário
recuperar ou provisionar esse acesso, use o seed `backend/src/seed/admin.ts`, que
atribui o papel explicitamente à conta indicada pelo operador.

## 04/12/2026 15:06 BRT (sexta) — checkbox de acessório na aba Cores

Em `fix/admin-checkbox-acessorio`, o checkbox do Acessório passa a se chamar
Preencher. Em um produto novo ele começa desmarcado. Marcá-lo abre os campos de
nome e cores. Desmarcá-lo oculta os campos, aplica `00` na prévia do CRM e
preserva as cores cadastradas para uma eventual reativação.

Build e 213 testes do painel passaram. A validação no navegador local conferiu
o cadastro, os dois estados ao salvar e reabrir e a prévia do código CRM.

## 07/12/2026 16:30 BRT (segunda): aba Cores, bloco Base vira "Preencher" e começa desligado

Na branch `feat/admin-base-toggle-preencher` (PR #205, mergeada no master 01d2b1a e
deployada no Railway), o bloco Base da aba Cores passou a se comportar igual ao
Acessório. O rótulo virou Preencher (antes "Não preencher") e o toggle usa o sentido
positivo (prop `marcarParaPreencher`). O bloco começa desligado em produto novo ou sem
cor base; produto que já tem cores base continua ligado, com as cores visíveis e o
código do CRM intacto (não vira `00`). O default do toggle ficou
`baseNaoPreencher ?? (baseCores.length === 0)` e a flag explícita do produto sempre vence.
Mudança só no admin (ProductColors.tsx), sem migração; o site (Pages) não foi afetado.

Validação: CI verde (Backend e Frontend). Antes de subir, testado num Postgres Docker
isolado (container novo, banco vazio, admin de teste), confirmando produto novo começando
desligado, o toggle abrindo a paleta, e produto com cores continuando ligado ao salvar e
reabrir. Fabio aprovou e o backend foi deployado em produção (/api/produtos 200, 201
produtos; /admin 200).

Deploy (como fazer certo, pra não repetir o tropeço de hoje): de um checkout limpo do
master, na raiz do repo (não dentro de `backend/`), com `railway link` no projeto
heartfelt-courtesy, rodar `railway up backend --path-as-root --ci`. Rodar de dentro de
`backend/` dá `os error 2` (procura `backend/backend`); rodar de um worktree de outro
branch subiria o código errado. Mudança só de código (sem schema) é deploy simples: o
healthcheck em `/api/produtos` segura a versão atual se o build quebrar. Schema novo exige
`ensure-schema` antes.

Onde paramos: PR #205 no ar em produção; front/Pages não afetado. Pendências de outras
frentes seguem (variações de acessório do item 8, mínimo da tabela de preço), fora deste
escopo.
