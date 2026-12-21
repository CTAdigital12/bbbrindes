import path from 'path'
import { fileURLToPath } from 'url'

import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { buildConfig } from 'payload'
import { pt } from '@payloadcms/translations/languages/pt'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { HeroSlides } from './collections/HeroSlides'
import { Logos } from './collections/Logos'
import { Categorias } from './collections/Categorias'
import { Produtos } from './collections/Produtos'
import { CoresBB } from './collections/CoresBB'
import { Banners } from './collections/Banners'
import { Campanhas } from './collections/Campanhas'
import { Posts } from './collections/Posts'
import { Cases } from './collections/Cases'
import { Imprensa } from './collections/Imprensa'
import { Tags } from './collections/Tags'
import { Depoimentos } from './collections/Depoimentos'
import { Revendedores } from './collections/Revendedores'
import { LogsEntrega } from './collections/LogsEntrega'
import { Catalogos } from './globals/Catalogos'
import { Configuracoes } from './globals/Configuracoes'
import { ConteudoHome } from './globals/ConteudoHome'
import { ConteudoInstitucional } from './globals/ConteudoInstitucional'
import { withRebuildHooks } from './hooks/triggerDeploy'
import { orcamentoEndpoint } from './endpoints/orcamento'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// R2 so entra quando o bucket esta configurado. Sem isso (dev sem credenciais)
// o Payload cai no storage de disco local, mantendo o painel funcional.
const hasR2 = Boolean(process.env.S3_BUCKET)

// Origens do frontend (site estatico) que logam o revendedor via REST API e
// enviam o orcamento. FRONTEND_URL aceita uma LISTA separada por virgula, porque
// o site responde em mais de uma origem (apex + www, http e https durante a
// virada de dominio); cada uma precisa estar liberada em CORS + CSRF, senao o
// browser bloqueia o POST do orcamento e o login (requisicao com cookie). Cookie
// same-site, entao SameSite=Lax padrao basta. Default aponta para o dev local.
const frontendOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((origem) => origem.trim())
  .filter((origem) => origem.length > 0)

// Slugs cujo conteudo e inlinado no site estatico: toda mudanca precisa disparar
// um rebuild pra aparecer no ar (FB-6, ver hooks/triggerDeploy). Ficam de fora
// `users` (contas do admin) e `revendedores` (area logada, lida em runtime via
// REST, nao vai pro HTML estatico).
const REBUILD_ON_CHANGE = [
  'produtos',
  'categorias',
  'banners',
  'campanhas',
  'posts',
  'cases',
  'imprensa',
  'tags',
  'media',
  'logos',
  'hero-slides',
  'depoimentos',
]

// Conexao ao Postgres. Preferimos parametros SEPARADOS (PGHOST/PGPORT/PGUSER/
// PGPASSWORD/PGDATABASE) quando PGHOST estiver definido: a senha vai crua, sem
// precisar de percent-encode nem de montar a URI a mao (evita quebra por
// caractere especial). Sem PGHOST, cai na connection string DATABASE_URI.
// SSL exigido pelo Supabase; rejectUnauthorized:false por ser certificado gerido.
const dbPool = process.env.PGHOST
  ? {
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER,
      password: process.env.PGPASSWORD,
      database: process.env.PGDATABASE || 'postgres',
      ssl: { rejectUnauthorized: false },
    }
  : { connectionString: process.env.DATABASE_URI || '' }

export default buildConfig({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3001',
  cors: frontendOrigins,
  csrf: frontendOrigins,
  // i18n travado em portugues: sem este bloco o Payload cai no default `en` e serve o
  // admin com <html lang="en">, o que faz o Google Tradutor do Chrome oferecer "traduzir
  // do ingles" por cima de textos que ja estao em PT, bagunçando nome/codigo das cores (e
  // podendo quebrar a reconciliacao do React ao mutar os text nodes). Fixando apenas `pt`
  // em supportedLanguages + fallbackLanguage, o admin resolve sempre em portugues e o
  // <html lang> sai `pt` para qualquer sessao, independente de cookie ou Accept-Language.
  i18n: {
    fallbackLanguage: 'pt',
    supportedLanguages: { pt },
  },
  // Travas de upload (FB-6): limite de peso por arquivo + mensagem em PT.
  // abortOnLimit ja e true por padrao (rejeita com HTTP 413 em vez de truncar).
  // So subimos imagem por ora (sem PDF), entao o limite global = o de imagem.
  upload: {
    limits: {
      fileSize: 15 * 1024 * 1024, // 15 MB por arquivo
    },
    abortOnLimit: true,
    responseOnLimit:
      'Arquivo muito grande. O limite por upload e 15 MB. Reduza o tamanho e tente de novo.',
  },
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    // Reskin "friendly" (mock da Joy): trava no tema claro (o mock e claro, e
    // evita que overrides de cor fiquem estranhos no escuro) e poe o sufixo da
    // marca no titulo das abas. O branding de cor fica no app/(payload)/custom.scss.
    theme: 'light',
    meta: {
      titleSuffix: ' · BB Brindes',
      // Favicon da aba (Payload v3 admin.meta.icons): a MESMA favicon do site
      // (frontend/src/app/icon.png, as duas bolinhas BB), copiada pra backend/public
      // como admin-icon.png. URL estatica, nao componente: NAO mexe no importMap.
      icons: [
        { rel: 'icon', type: 'image/png', url: '/admin-icon.png' },
      ],
    },
    // Componentes custom da marca (Camada B). Paths relativos ao importMap.baseDir
    // (= src). ATENCAO: mexer aqui exige regenerar o importMap COM o ambiente de
    // prod (S3 ligado), senao o admin fica em branco. Ver runbook do deploy.
    components: {
      graphics: {
        Icon: '/admin/components/BrandIcon',
        Logo: '/admin/components/BrandLogo',
      },
      header: ['/admin/friendly/AdminHeader'],
      Nav: '/admin/friendly/AdminSidebar',
      views: {
        dashboard: { Component: '/admin/friendly/DashboardView' },
        // Item N (revisao do Plinio): lista TODOS os produtos com cor sem foto.
        // Rota: /admin/produtos-cor-sem-foto. O botao "Resolver" do painel aponta
        // pra ca (admin/friendly/Dashboard.tsx).
        produtosCorSemFoto: {
          Component: '/components/ColorPhotoGapsView',
          path: '/produtos-cor-sem-foto',
        },
      },
    },
  },
  collections: [
    // Catalogo
    Produtos,
    Categorias,
    // Paleta de cores editavel (item 5: fundacao, antes era a constante cores-bb.ts).
    CoresBB,
    // Conteudo
    Banners,
    Campanhas,
    Posts,
    Cases,
    Imprensa,
    Tags,
    // Depoimentos de clientes (home + cases). FB-6 conectividade.
    Depoimentos,
    // Logos das marcas (marquee da home). FB-6.
    Logos,
    // Banners do carrossel principal da home (mensal + fixo). FB-6 midia.
    HeroSlides,
    // Revenda
    Revendedores,
    // Sistema
    Media,
    Users,
    // Log de entrega dos orcamentos (FB-7). Operacional, nao vai pro HTML: fica
    // FORA de REBUILD_ON_CHANGE, entao nao dispara rebuild a cada submissao.
    LogsEntrega,
  ].map((collection) =>
    REBUILD_ON_CHANGE.includes(collection.slug) ? withRebuildHooks(collection) : collection,
  ),
  endpoints: [
    // FB-7 PART 0: recebe o pedido de orcamento do site, entrega ao CRM (stub por
    // ora) e grava o log de entrega. Montado em POST /api/orcamento.
    orcamentoEndpoint,
  ],
  globals: [
    // Configuracoes gerais do site (contato, redes, selos, blurb). FB-6.
    Configuracoes,
    // Conteudo da home (selos, diferenciais, depoimentos, FAQ, urgencia, eco, CTA). FB-6 Fase 5.
    ConteudoHome,
    // Conteudo institucional (Quem somos + SAC). FB-6 Fase 6.
    ConteudoInstitucional,
    // Catalogo digital (flipbook heyzine + cards). FB-6 midia.
    Catalogos,
  ],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    // Em dev o Payload sincroniza o schema no boot (push). Scripts de manutencao
    // (ex.: reset:produtos) rodam com PAYLOAD_DB_PUSH=false para conectar sem
    // disparar o push interativo do drizzle. Em dev normal, push segue ligado.
    push: process.env.PAYLOAD_DB_PUSH !== 'false',
    pool: dbPool,
  }),
  sharp,
  plugins: [
    ...(hasR2
      ? [
          s3Storage({
            collections: {
              media: true,
              logos: true,
            },
            bucket: process.env.S3_BUCKET as string,
            config: {
              endpoint: process.env.S3_ENDPOINT,
              region: process.env.S3_REGION || 'auto',
              forcePathStyle: true,
              credentials: {
                accessKeyId: process.env.S3_ACCESS_KEY_ID as string,
                secretAccessKey: process.env.S3_SECRET_ACCESS_KEY as string,
              },
            },
          }),
        ]
      : []),
  ],
})
