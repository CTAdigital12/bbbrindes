// "Adicionar rapido" do catalogo (botao do card e do quickview): unico caminho que
// poe um item no carrinho SEM passar pela pagina do produto (PDP). Este modulo
// concentra as duas decisoes, para o card e o quickview nao divergirem:
//
//  1. precisaEscolherCoresNaPdp: produto com ACESSORIO ligado (tampa, pires...) tem
//     uma segunda cor que so a PDP sabe escolher (espelho ou paleta propria). Sem
//     ela o item ia pro CRM incompleto e o pedido inteiro caia em revisao. Nesses
//     produtos o botao nao adiciona: leva para a PDP.
//  2. itemQuickAdd: nos demais, monta o item com os MESMOS campos que a PDP grava
//     (inclusive coresImpressaoMax e temCromia), para a /orcamento saber que o
//     produto tem impressao e exigir a escolha de cada faixa.

import type { ItemOrcamento } from "@/lib/cart";
import type { Produto } from "@/lib/types";

// Fallback do minimo de pedido quando o produto nao traz quantidadeMinima.
const MIN_PADRAO = 100;

// Mesma regra de "produto composto" da PDP (ProdutoView: temAcessorio): o bloco
// acessorio existe e esta ligado (naoPreencher = false).
export function precisaEscolherCoresNaPdp(produto: Produto): boolean {
  const acessorio = produto.variacao?.acessorio;
  return !!acessorio && !acessorio.naoPreencher;
}

// Item do adicionar rapido: 1a cor da base + 1 faixa no minimo do produto. A escolha
// de impressao NAO e feita aqui: com impressao configuravel a faixa nasce sem escolha
// (null) e a /orcamento trava o envio ate o cliente escolher; sem impressao
// configuravel vai 0 ("sem impressao"), como a PDP. Produto so Cromia vira Cromia
// sozinho no carrinho (normalizarItem), sem clique.
export function itemQuickAdd(produto: Produto): ItemOrcamento {
  const minimo = produto.quantidadeMinima ?? MIN_PADRAO;
  const coresImpressaoMax = produto.coresImpressaoMax ?? 0;
  const temCromia = !!produto.temCromia;
  const temImpressao = coresImpressaoMax >= 1 || temCromia;
  return {
    produtoSlug: produto.slug,
    nome: produto.nome,
    corBase: produto.cores?.[0]?.nome || undefined,
    rotuloBase: produto.variacao?.base?.rotulo || undefined,
    qtds: [minimo],
    quantidadeMinima: minimo,
    coresImpressao: [temImpressao ? null : 0],
    coresImpressaoMax,
    temCromia,
    imagem: produto.imagens?.[0],
    codigoSite: produto.codigoSite,
  };
}
