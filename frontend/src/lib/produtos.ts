// Loader de produto (S03-02 piloto): le o produto do Payload e mapeia para o
// tipo Produto que a PDP ja usa, com fallback pro mock. Assim a PDP renderiza o
// dado real (ex.: Squeeze 300ml) sem mudar a UI. Produto removido ou nao
// publicado nao volta ao mock; o fallback existente fica restrito a falha de API.

import type { Combinacao, Produto, ProdutoDetalhe, VariacaoCor } from "@/lib/types";
import {
  produtoPorSlug,
  produtos as produtosMock,
  produtosEcologicos as produtosEcologicosMock,
} from "@/data/produtos";
import { lexicalToPlainText, payloadFind } from "@/lib/payload";
import { menorMinimoDoSite } from "@/lib/minimo";

type CategoriaRef = { slug?: string; nome?: string } | number;
type MediaRef = { url?: string } | number;

// Shape de uma cor vinda do Payload (igual nos dois blocos: base `cores` e
// `variacao.coresAcessorio`). `codigo` = codigo da paleta BB (2 digitos), opcional.
type CorDoc = { nome: string; codigo?: string; hex?: string; imagem?: MediaRef };

// Combinacao cor BASE x cor ACESSORIO vinda do Payload (variacao.combinacoes). O
// backend manda SO as excecoes (tampa Y != garrafa X) e `imagem` ja como URL
// string; aceitamos tambem MediaRef (objeto) por robustez, resolvido por urlDaImagem.
type CombinacaoDoc = {
  corBase?: string;
  corAcessorio?: string;
  hex?: string;
  codigoBase?: string;
  codigoAcessorio?: string;
  imagem?: string | MediaRef;
};

type ProdutoDoc = {
  canais?: { site?: boolean | null };
  slug: string;
  nome: string;
  // Chave unica do produto no site (Payload: codigoSite).
  codigoSite?: string;
  subtitulo?: string;
  headline?: string;
  descricaoCurta?: string;
  descricaoCompleta?: unknown;
  beneficios?: string[];
  idealPara?: string[];
  diferenciais?: string[];
  categorias?: CategoriaRef[];
  ecologico?: boolean;
  selos?: Record<string, boolean>;
  // Bloco BASE: array `cores` do topo (inalterado no schema). Agora traz tambem `codigo`.
  cores?: CorDoc[];
  // Bloco ACESSORIO + rotulos/flags dos dois blocos (modelo cor base x acessorio, item 5).
  // Ausente em produto antigo = base-only (o mapper assume acessorioNaoPreencher = true).
  // Os nomes de campo seguem o contrato da track de schema do Payload.
  variacao?: {
    baseRotulo?: string;
    acessorioRotulo?: string;
    baseNaoPreencher?: boolean;
    acessorioNaoPreencher?: boolean;
    coresAcessorio?: CorDoc[];
    // Excecoes de combinacao garrafa x tampa (so Y != X, cada uma com imagem).
    // Ausente em produto sem excecoes = tampa so espelha a garrafa.
    combinacoes?: CombinacaoDoc[];
  };
  imagens?: MediaRef[];
  imagemAmbientada?: MediaRef;
  imagemDimensoes?: MediaRef;
  videoUrl?: string;
  quantidadeMinima?: number;
  faixaPreco?: Produto["faixaPreco"];
  destaques?: Produto["destaques"];
  logistica?: { materiaPrima?: string };
  // Ficha tecnica (Fase 2): group novo com os 6 campos fixos, todos opcionais.
  // Nasce vazio no lancamento (o Plinio preenche depois) e e `undefined` enquanto
  // o backend novo nao estiver deployado. Sempre lido com optional chaining.
  fichaTecnica?: {
    pesoUnitario?: string;
    materiaPrima?: string;
    qtdPorCaixa?: string;
    dimensoesCaixa?: string;
    pesoCaixa?: string;
    metodoImpressao?: string;
  };
  // Numero maximo de cores de impressao aceitas pelo produto (contrato fechado com
  // o backend). Ausente em produto antigo = sem o campo (o mapper deixa undefined e
  // o front trata como 0, so "Sem impressao").
  coresImpressaoMax?: number;
  // Produto aceita impressao em Cromia (policromia) (contrato fechado com o backend).
  // Ausente/false em produto antigo = sem Cromia (o mapper deixa false).
  temCromia?: boolean;
};

// Cor sem hex definido (o dado de cor estruturado ainda nao veio do Plinio):
// usa um tom neutro so para o swatch renderizar.
const HEX_PADRAO: Record<string, string> = {
  Standard: "#e5e7eb",
  Neon: "#c6ff00",
  Metalizado: "#9ca3af",
};
const hexDaCor = (nome: string, hex?: string) => hex || HEX_PADRAO[nome] || "#cbd5e1";

const LABEL_SELO: Record<string, string> = {
  livreDeBpa: "Livre de BPA",
  usoMicroondas: "Uso em microondas",
  usoLavaLoucas: "Uso em lava-loucas",
  recicladoTotal: "100% reciclado",
  logisticaReversa: "Logistica reversa",
  usoPermanente: "Uso permanente",
  reducaoCo2: "Reducao de CO2",
  fonteRenovavel: "50% fonte renovavel",
  designCircular: "Design circular",
  upcycling: "Upcycling",
  fibraNatural: "Fibra natural",
  reciclavel: "Reciclavel",
  reducaoPlastico: "Reducao de plastico",
};

function categoriaPrincipal(cats?: CategoriaRef[]): string {
  const primeira = cats?.[0];
  return primeira && typeof primeira === "object" ? primeira.slug ?? "" : "";
}

// Todos os slugs de categoria do produto (ate 3). O produto pode pertencer a mais
// de uma (ex.: Chaveiro + Green Plasticaria); o catalogo filtra por pertencimento.
function categoriasSlugs(cats?: CategoriaRef[]): string[] {
  return (cats ?? [])
    .map((c) => (c && typeof c === "object" ? c.slug ?? "" : ""))
    .filter((s): s is string => s.length > 0);
}

function urlsDasImagens(imgs?: MediaRef[]): string[] {
  return (imgs ?? [])
    .map((i) => (typeof i === "object" ? i.url : undefined))
    .filter((u): u is string => typeof u === "string" && u.length > 0);
}

function urlDaImagem(img?: MediaRef): string | undefined {
  return img && typeof img === "object" && typeof img.url === "string" && img.url.length > 0
    ? img.url
    : undefined;
}

function montarDetalhe(doc: ProdutoDoc): ProdutoDetalhe {
  const completa = lexicalToPlainText(doc.descricaoCompleta);
  const selos = Object.entries(doc.selos ?? {})
    .filter(([, v]) => v === true)
    .map(([k]) => LABEL_SELO[k] ?? k);

  // Ficha tecnica (Fase 2): os 6 campos fixos, lidos com optional chaining (o
  // group pode vir undefined e cada campo nasce vazio). Vazio vira undefined,
  // seguindo o padrao dos demais campos; a PDP renderiza as 6 linhas de todo jeito.
  const ft = doc.fichaTecnica;

  return {
    linhaCurta: doc.headline ?? doc.subtitulo ?? "",
    abertura: doc.subtitulo ?? doc.descricaoCurta ?? "",
    beneficios: doc.beneficios ?? [],
    idealPara: doc.idealPara ?? [],
    descricaoCompleta: completa ? completa.split("\n\n") : [],
    diferenciais: doc.diferenciais ?? [],
    selos,
    faq: [],
    fichaTecnica: {
      pesoUnitario: ft?.pesoUnitario || undefined,
      materiaPrima: ft?.materiaPrima || undefined,
      qtdPorCaixa: ft?.qtdPorCaixa || undefined,
      dimensoesCaixa: ft?.dimensoesCaixa || undefined,
      pesoCaixa: ft?.pesoCaixa || undefined,
      metodoImpressao: ft?.metodoImpressao || undefined,
    },
  };
}

// Mapeia uma cor do Payload pro tipo do front, PRESERVANDO o `codigo` (antes
// descartado). `codigo` so entra quando o backend mandou um nao-vazio.
function mapearCor(c: CorDoc): VariacaoCor {
  return {
    nome: c.nome,
    codigo: c.codigo || undefined,
    hex: hexDaCor(c.nome, c.hex),
    imagem: urlDaImagem(c.imagem),
  };
}

// Mapeia uma combinacao do Payload pro tipo do front. `imagem` ja chega como URL
// string (repassada direto); se vier como MediaRef (objeto), resolve por urlDaImagem.
// So entra no catalogo quem tem os dois nomes; a imagem pode faltar (o front filtra
// as sem foto, que nao viram swatch de tampa).
function mapearCombinacao(c: CombinacaoDoc): Combinacao {
  const imagem = typeof c.imagem === "string" ? c.imagem || undefined : urlDaImagem(c.imagem);
  return {
    corBase: c.corBase ?? "",
    corAcessorio: c.corAcessorio ?? "",
    hex: c.hex || undefined,
    codigoBase: c.codigoBase || undefined,
    codigoAcessorio: c.codigoAcessorio || undefined,
    imagem,
  };
}

function mapear(doc: ProdutoDoc): Produto {
  const cores: VariacaoCor[] = (doc.cores ?? []).map(mapearCor);
  const coresAcessorio: VariacaoCor[] = (doc.variacao?.coresAcessorio ?? []).map(mapearCor);
  // So as excecoes com os dois nomes preenchidos; o resto o front ignora.
  const combinacoes: Combinacao[] = (doc.variacao?.combinacoes ?? [])
    .map(mapearCombinacao)
    .filter((c) => c.corBase.length > 0 && c.corAcessorio.length > 0);

  // Dois blocos (base x acessorio). Defaults seguros p/ produto antigo sem `variacao`:
  // base-only (base.naoPreencher = false; acessorio.naoPreencher = true). ADITIVO: `cores`
  // (= base.cores) segue existindo pro seletor de 1 cor atual.
  const variacao: Produto["variacao"] = {
    base: {
      rotulo: doc.variacao?.baseRotulo || undefined,
      naoPreencher: doc.variacao?.baseNaoPreencher ?? false,
      cores,
    },
    acessorio: {
      rotulo: doc.variacao?.acessorioRotulo || undefined,
      naoPreencher: doc.variacao?.acessorioNaoPreencher ?? true,
      cores: coresAcessorio,
    },
    combinacoes,
  };

  return {
    slug: doc.slug,
    nome: doc.nome,
    categoria: categoriaPrincipal(doc.categorias),
    categorias: categoriasSlugs(doc.categorias),
    codigoSite: doc.codigoSite || undefined,
    descricao: doc.descricaoCurta ?? "",
    material: doc.logistica?.materiaPrima ?? "",
    aplicacoes: doc.idealPara ?? [],
    cores,
    variacao,
    personalizavel: true,
    faixaPreco: doc.faixaPreco ?? "4-a-15",
    destaques: doc.destaques ?? [],
    tags: doc.ecologico ? ["ecologico"] : [],
    detalhe: montarDetalhe(doc),
    imagens: urlsDasImagens(doc.imagens),
    imagemAmbientada: urlDaImagem(doc.imagemAmbientada),
    imagemDimensoes: urlDaImagem(doc.imagemDimensoes),
    videoUrl: doc.videoUrl || undefined,
    quantidadeMinima: typeof doc.quantidadeMinima === "number" ? doc.quantidadeMinima : undefined,
    // So entra quando o backend mandou um inteiro >= 0; senao fica undefined (o
    // front assume 0 = "Sem impressao", sem bloquear o orcamento).
    coresImpressaoMax:
      typeof doc.coresImpressaoMax === "number" && doc.coresImpressaoMax >= 0
        ? Math.trunc(doc.coresImpressaoMax)
        : undefined,
    // So true quando o backend mandou true; qualquer outra coisa = sem Cromia.
    temCromia: doc.temCromia === true,
  };
}

export async function getProdutoBySlug(slug: string): Promise<Produto | undefined> {
  try {
    // Busca o produto direto pelo slug, em vez de puxar a lista inteira a cada
    // pagina (que, com 150+ produtos e depth 1, era pesado e estourava o timeout).
    const docs = await payloadFind<ProdutoDoc>("produtos", {
      depth: 1,
      limit: 1,
      where: { "where[slug][equals]": slug },
    });
    return docs[0] && docs[0].canais?.site !== false ? mapear(docs[0]) : undefined;
  } catch {
    // cai no mock abaixo
  }
  return produtoPorSlug(slug);
}

// Slugs de TODOS os produtos reais do backend, para o generateStaticParams gerar
// uma PDP por produto publicado (sem isso, as paginas sao geradas a partir do
// mock e os produtos reais dao 404). Se o backend cair durante o build, usa os
// slugs do mock: o build nunca quebra, no pior caso sobem so os de exemplo.
export async function getProdutoSlugs(): Promise<string[]> {
  try {
    const docs = await payloadFind<{ slug?: string; canais?: { site?: boolean | null } }>("produtos", {
      depth: 0,
      limit: 1000,
    });
    const slugs = docs
      .filter((doc) => doc.canais?.site !== false)
      .map((d) => d.slug)
      .filter((s): s is string => typeof s === "string" && s.length > 0);
    return slugs;
  } catch {
    // cai no mock abaixo
  }
  return produtosMock.map((p) => p.slug);
}

// Lista completa de produtos reais do backend, ja mapeada pro tipo da UI, para a
// vitrine (/catalogo) e as faixas da home. Fallback pro mock se o backend cair no
// build (mesma regra das PDPs: no pior caso sobem so os de exemplo).
export async function getProdutos(): Promise<Produto[]> {
  try {
    const docs = await payloadFind<ProdutoDoc>("produtos", { depth: 1, limit: 1000 });
    return docs.filter((doc) => doc.canais?.site !== false).map(mapear);
  } catch {
    // cai no mock abaixo
  }
  return produtosMock;
}

// Menor pedido minimo entre os produtos do site, para as frases gerais (faixa do
// topo, em TODAS as paginas). Leitura propria e enxuta: pede ao Payload so os dois
// campos necessarios (poucos KB), em vez de puxar a lista completa (varios MB) em
// cada pagina so por causa de um numero. Usa o select da REST API na forma
// documentada (https://payloadcms.com/docs/queries/select): campo simples e
// subcampo de grupo (canais.site), sem pedir o grupo inteiro.
async function lerMenorMinimo(): Promise<number | null> {
  const docs = await payloadFind<Pick<ProdutoDoc, "canais" | "quantidadeMinima">>("produtos", {
    depth: 0,
    limit: 1000,
    select: ["quantidadeMinima", "canais.site"],
  });
  return menorMinimoDoSite(docs);
}

// No build o layout roda uma vez por pagina; a leitura que deu certo fica guardada
// e e reaproveitada pelas paginas seguintes do mesmo processo. Falha nao fica
// guardada (a proxima pagina tenta de novo). Fora do build de producao (dev e
// testes) le sempre, pra refletir o admin na hora.
let memoMenorMinimo: Promise<number | null> | null = null;

// Nunca lanca: se a API falhar devolve null e a frase sai sem numero. De proposito
// NAO cai nos dados de exemplo (mock), pra nao mostrar um numero que nao veio do
// cadastro.
export async function getMenorMinimoDoSite(): Promise<number | null> {
  const leitura = memoMenorMinimo ?? lerMenorMinimo();
  if (process.env.NODE_ENV === "production" && memoMenorMinimo === null) {
    memoMenorMinimo = leitura;
    leitura.catch(() => {
      if (memoMenorMinimo === leitura) memoMenorMinimo = null;
    });
  }
  try {
    return await leitura;
  } catch {
    return null;
  }
}

// So os ecologicos, para a faixa "Brindes Ecologicos" da home. Deriva da lista
// real pelo flag `ecologico`; usa o mock somente quando a API falha.
export async function getProdutosEcologicos(): Promise<Produto[]> {
  const todos = await getProdutos();
  if (todos === produtosMock) return produtosEcologicosMock();
  const eco = todos.filter((p) => (p.tags ?? []).includes("ecologico"));
  return eco;
}
