// Redes de seguranca do pedido na /orcamento: confere o carrinho contra o CADASTRO
// ATUAL do produto antes de enviar.
//
// Por que existe: o site e um export estatico e o carrinho mora no localStorage (so
// guarda NOMES de cor). O robo que cria a oportunidade no CRM le o cadastro AO VIVO
// e, se a cor de QUALQUER item nao existir mais no produto, o pedido inteiro cai em
// revisao manual. Entao um carrinho salvo antes de uma correcao da PDP ou de uma
// mudanca no admin (cor renomeada ou removida, acessorio ligado ou desligado,
// produto despublicado) passava por todas as validacoes do site e quebrava la na
// frente. Aqui o site faz a MESMA consulta publica que o robo faz
// (GET /api/produtos?where[slug][in]=...&depth=0) e compara item a item.
//
// FALHA ABERTA: se a consulta falhar (rede, CORS, backend fora, resposta estranha),
// buscarCadastro devolve null e ninguem e bloqueado. A rede so acusa o que ela
// CONSEGUIU conferir.

import { sanearEscolhaImpressao, type ItemOrcamento } from "@/lib/cart";

// Mesmo padrao de lib/payload.ts e da /orcamento: inlinado no build pelo deploy.
const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001";

// Minimo de pedido quando o cadastro nao traz quantidadeMinima (igual a PDP).
const MIN_PADRAO = 100;
// Slugs por requisicao: mantem a URL curta mesmo com carrinho grande.
const SLUGS_POR_CONSULTA = 40;
// Tempo maximo de espera pela consulta. Passou disso, segue sem a rede (falha aberta).
const TIMEOUT_MS = 5000;

// O que a rede precisa saber de cada produto (recorte do doc do Payload).
export type ProdutoCadastro = {
  slug: string;
  // Nomes das cores do bloco BASE (cores[].nome).
  cores: string[];
  // Bloco base desligado (cor unica): a PDP nao exige escolher a cor.
  baseNaoPreencher: boolean;
  // Bloco ACESSORIO ligado (variacao.acessorioNaoPreencher === false).
  acessorioLigado: boolean;
  // Nomes das cores do bloco acessorio (variacao.coresAcessorio[].nome).
  coresAcessorio: string[];
  // Configuracao de impressao e minimo, para sincronizar o item salvo.
  coresImpressaoMax: number;
  temCromia: boolean;
  quantidadeMinima: number;
};

// Resultado de uma consulta: os slugs que foram perguntados e os produtos que
// voltaram. Slug consultado que NAO voltou = produto que nao existe mais.
export type Cadastro = {
  consultados: Set<string>;
  produtos: Map<string, ProdutoCadastro>;
};

export type ProblemaItem = {
  // "produto": o produto saiu do cadastro (so resta remover o item).
  // "cores": as cores salvas nao batem com o cadastro (remover; refazer na PDP).
  tipo: "produto" | "cores";
  mensagem: string;
};

export type ProblemaQuantidade = "vazio" | "minimo";

// Normaliza um nome de cor do MESMO jeito que o robo compara: sem acento, sem
// diferenca de caixa, com espacos (e hifen/sublinhado) colapsados em um espaco.
export function normalizarNomeCor(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();
}

const temTexto = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

const nomesDasCores = (lista: unknown): string[] =>
  Array.isArray(lista)
    ? lista
        .map((c) => (c && typeof c === "object" ? (c as { nome?: unknown }).nome : undefined))
        .filter(temTexto)
    : [];

// Recorta um doc do Payload (depth=0) no que a rede usa. Devolve null quando o doc
// nao tem slug (nao da pra casar com o item).
export function lerProdutoCadastro(doc: unknown): ProdutoCadastro | null {
  if (!doc || typeof doc !== "object") return null;
  const d = doc as {
    slug?: unknown;
    cores?: unknown;
    variacao?: {
      baseNaoPreencher?: unknown;
      acessorioNaoPreencher?: unknown;
      coresAcessorio?: unknown;
    } | null;
    coresImpressaoMax?: unknown;
    temCromia?: unknown;
    quantidadeMinima?: unknown;
  };
  if (!temTexto(d.slug)) return null;
  return {
    slug: d.slug,
    cores: nomesDasCores(d.cores),
    baseNaoPreencher: d.variacao?.baseNaoPreencher === true,
    // Mesmo default do mapper (lib/produtos.ts): sem o campo, o acessorio e desligado.
    acessorioLigado: d.variacao?.acessorioNaoPreencher === false,
    coresAcessorio: nomesDasCores(d.variacao?.coresAcessorio),
    // Mesmas regras do mapper: inteiro >= 0, senao 0 (sem impressao configuravel).
    coresImpressaoMax:
      typeof d.coresImpressaoMax === "number" && d.coresImpressaoMax >= 0
        ? Math.trunc(d.coresImpressaoMax)
        : 0,
    temCromia: d.temCromia === true,
    quantidadeMinima:
      typeof d.quantidadeMinima === "number" && d.quantidadeMinima > 0
        ? Math.trunc(d.quantidadeMinima)
        : MIN_PADRAO,
  };
}

// Chave estavel de um conjunto de slugs (unicos, ordenados), pra cachear a consulta.
export function chaveDosSlugs(slugs: string[]): string {
  return [...new Set(slugs.filter(temTexto))].sort().join(",");
}

// Consulta o cadastro atual dos produtos do carrinho. NUNCA lanca: qualquer falha
// (rede, CORS, timeout, HTTP != 200, corpo sem `docs`) devolve null = falha aberta.
export async function buscarCadastro(slugs: string[]): Promise<Cadastro | null> {
  const unicos = [...new Set(slugs.filter(temTexto))];
  if (unicos.length === 0) return null;
  const controle = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controle ? setTimeout(() => controle.abort(), TIMEOUT_MS) : null;
  try {
    const produtos = new Map<string, ProdutoCadastro>();
    for (let i = 0; i < unicos.length; i += SLUGS_POR_CONSULTA) {
      const lote = unicos.slice(i, i + SLUGS_POR_CONSULTA);
      const qs = `where[slug][in]=${lote.map(encodeURIComponent).join(",")}&limit=100&depth=0`;
      // GET simples (sem header proprio nem cookie): nao dispara preflight de CORS.
      const res = await fetch(`${BACKEND}/api/produtos?${qs}`, {
        method: "GET",
        signal: controle?.signal,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { docs?: unknown } | null;
      if (!json || !Array.isArray(json.docs)) return null;
      for (const doc of json.docs) {
        const p = lerProdutoCadastro(doc);
        if (p) produtos.set(p.slug, p);
      }
    }
    return { consultados: new Set(unicos), produtos };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const MSG_PRODUTO =
  "Este produto não está mais disponível no site. Remova o item para enviar o pedido.";
// O texto diz primeiro o que RESOLVE (remover): o item antigo trava o envio mesmo
// depois de a pessoa refazer o produto, porque os dois ficam na lista. O botao de
// remover e o caminho pra refazer ficam no aviso do item, na /orcamento.
const MSG_CORES =
  "As cores salvas neste item não batem com o cadastro atual do produto. Remova este item para conseguir enviar.";

const estaNaLista = (nome: string, lista: string[]): boolean => {
  const alvo = normalizarNomeCor(nome);
  return lista.some((n) => normalizarNomeCor(n) === alvo);
};

// Confere UM item contra o cadastro. null = item ok OU item que a rede nao conseguiu
// conferir (slug nao consultado): na duvida, nao bloqueia.
export function problemaDoItem(item: ItemOrcamento, cadastro: Cadastro | null): ProblemaItem | null {
  if (!cadastro || !cadastro.consultados.has(item.produtoSlug)) return null;
  const p = cadastro.produtos.get(item.produtoSlug);
  // Consultado e nao voltou: o produto saiu do cadastro (ou trocou de slug).
  if (!p) return { tipo: "produto", mensagem: MSG_PRODUTO };

  // BASE: cor salva precisa existir na paleta atual; produto com cor de base a
  // escolher (bloco ligado e com cores) nao pode ir sem ela.
  if (temTexto(item.corBase)) {
    if (!estaNaLista(item.corBase, p.cores)) return { tipo: "cores", mensagem: MSG_CORES };
  } else if (!p.baseNaoPreencher && p.cores.length > 0) {
    return { tipo: "cores", mensagem: MSG_CORES };
  }

  // ACESSORIO (tampa):
  if (p.acessorioLigado && p.coresAcessorio.length > 0) {
    // Ligado e com paleta: a cor do acessorio e obrigatoria e tem que ser da paleta
    // DELE (caso real: tampa salva com o nome da cor da garrafa).
    if (!temTexto(item.corAcessorio) || !estaNaLista(item.corAcessorio, p.coresAcessorio)) {
      return { tipo: "cores", mensagem: MSG_CORES };
    }
  } else if (!p.acessorioLigado && temTexto(item.corAcessorio)) {
    // Acessorio desligado no cadastro, mas o item salvo ainda traz cor de acessorio.
    return { tipo: "cores", mensagem: MSG_CORES };
  }
  // Ligado e SEM paleta (estado de cadastro incompleto): refazer o item nao resolve,
  // entao a rede nao bloqueia o cliente por isso.
  return null;
}

// Sincroniza no item o que NAO depende de escolha do cliente: maximo de cores de
// impressao, flag de Cromia e minimo de pedido do cadastro atual. Com isso um item
// antigo (ex.: adicionado pelo catalogo sem a configuracao de impressao) passa a
// exigir a escolha de impressao na /orcamento, e um produto so Cromia salvo como
// "sem impressao" vira Cromia. Devolve o MESMO objeto quando nada muda.
export function aplicarCadastro(item: ItemOrcamento, cadastro: Cadastro | null): ItemOrcamento {
  const p = cadastro?.produtos.get(item.produtoSlug);
  if (!p) return item;
  const maxAtual = typeof item.coresImpressaoMax === "number" ? item.coresImpressaoMax : 0;
  const cromiaAtual = item.temCromia === true;
  const mudouImpressao = maxAtual !== p.coresImpressaoMax || cromiaAtual !== p.temCromia;
  const mudouMinimo = item.quantidadeMinima !== p.quantidadeMinima;
  if (!mudouImpressao && !mudouMinimo) return item;
  const novo: ItemOrcamento = {
    ...item,
    coresImpressaoMax: p.coresImpressaoMax,
    temCromia: p.temCromia,
    quantidadeMinima: p.quantidadeMinima,
  };
  if (mudouImpressao) {
    // Item salvo SEM impressao configuravel (max 0 e sem Cromia): o 0 gravado nao foi
    // uma escolha do cliente (era a unica opcao), entao e descartado e a faixa volta a
    // pedir a escolha. Nos demais casos a escolha salva e reavaliada contra a
    // configuracao nova. Faixa sem quantidade fica sem escolha (regra do carrinho).
    const semEscolhaReal = maxAtual < 1 && !cromiaAtual;
    novo.coresImpressao = item.qtds.map((q, slot) =>
      q > 0
        ? sanearEscolhaImpressao(
            semEscolhaReal ? null : item.coresImpressao?.[slot],
            p.coresImpressaoMax,
            p.temCromia,
          )
        : null,
    );
  }
  return novo;
}

// Regra de quantidade do item (a mesma da PDP): a 1a faixa e obrigatoria e fica no
// minimo do produto; as faixas opcionais, quando preenchidas, tambem. "vazio" =
// nenhuma faixa com quantidade; "minimo" = alguma faixa abaixo do minimo.
export function problemaQuantidade(item: ItemOrcamento): ProblemaQuantidade | null {
  const min = minimoDoItem(item);
  const qtds = item.qtds ?? [];
  if (!qtds.some((q) => q > 0)) return "vazio";
  const q0 = qtds[0] ?? 0;
  if (q0 < min || qtds.slice(1).some((q) => q > 0 && q < min)) return "minimo";
  return null;
}

// Minimo POR PRODUTO (gravado no ADD ou sincronizado do cadastro); fallback 100.
export function minimoDoItem(item: ItemOrcamento): number {
  return typeof item.quantidadeMinima === "number" && item.quantidadeMinima > 0
    ? item.quantidadeMinima
    : MIN_PADRAO;
}
