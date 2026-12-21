// "Adicionar rapido" do catalogo (botao do card e do quickview): unico caminho que
// poe um item no carrinho SEM passar pela pagina do produto (PDP). Este modulo
// concentra as decisoes, para o card e o quickview nao divergirem:
//
//  1. motivoIrParaPdp / rotuloIrParaPdp: quando existe ESCOLHA DE COR a fazer, o botao
//     nao adiciona, leva para a PDP:
//      - "acessorio": produto com ACESSORIO ligado (tampa, pires...) tem uma segunda
//        cor que so a PDP sabe escolher (espelho ou paleta propria). Sem ela o item
//        ia pro CRM incompleto e o pedido inteiro caia em revisao.
//      - "cor": produto em que o cliente teria MAIS DE UMA cor pra escolher na PDP.
//        Antes o botao gravava a 1a cor do cadastro sem o cliente escolher, e a
//        /orcamento nao deixa trocar a cor. A PDP oferece TODAS as cores do cadastro
//        (com foto ou nao), entao basta o produto ter mais de uma cor.
//  2. itemQuickAdd: so para quem tem no maximo UMA cor escolhivel. Monta o item com
//     os MESMOS campos e a MESMA cor que a PDP gravaria no estado inicial (inclusive
//     coresImpressaoMax e temCromia), para a /orcamento saber que o produto tem
//     impressao e exigir a escolha de cada faixa.

import { imgSrc } from "@/lib/asset";
import type { ItemOrcamento } from "@/lib/cart";
import type { Produto, VariacaoCor } from "@/lib/types";

// Fallback do minimo de pedido quando o produto nao traz quantidadeMinima.
const MIN_PADRAO = 100;

export type MotivoIrParaPdp = "acessorio" | "cor";

// Cores da base COM foto. ESPELHA ProdutoView (baseCoresComFoto): a cor tem foto
// quando cores[].imagem resolve numa URL utilizavel pelo mesmo imgSrc da galeria. Nao
// filtra mais o que e escolhivel: so decide com que cor a PDP abre (corInicialDaPdp).
function coresComFoto(produto: Produto): VariacaoCor[] {
  return (produto.cores ?? []).filter((c) => !!imgSrc(c.imagem));
}

// Base SELECIONAVEL. ESPELHA ProdutoView (baseSelecionavel): bloco base ligado
// (naoPreencher = false) E com cores.
function baseSelecionavel(produto: Produto): boolean {
  const naoPreencher = produto.variacao?.base?.naoPreencher ?? false;
  return !naoPreencher && (produto.cores ?? []).length > 0;
}

// Cores que o cliente consegue ESCOLHER no seletor de cor da PDP. ESPELHA ProdutoView
// (baseCoresSelecao + a condicao de exibicao do seletor): TODAS as cores do cadastro,
// na ordem do cadastro, tenham foto ou nao (decisao de 21/12: o cadastro espelha a
// planilha mestra; a foto a equipe do cliente vincula depois). Base nao selecionavel
// = nenhum seletor = lista vazia. Se a regra da PDP mudar, esta funcao precisa
// acompanhar.
export function coresEscolhiveisNaPdp(produto: Produto): VariacaoCor[] {
  return baseSelecionavel(produto) ? (produto.cores ?? []) : [];
}

// Cor da base com que a PDP abre (e que ela gravaria sem o cliente clicar em nada).
// ESPELHA ProdutoView (estado inicial de corBaseNome): 1a cor COM foto (a pagina abre
// com foto e cor coerentes); sem nenhuma foto, a 1a cor da base quando ela e
// selecionavel; senao, sem cor.
function corInicialDaPdp(produto: Produto): VariacaoCor | undefined {
  return coresComFoto(produto)[0] ?? (baseSelecionavel(produto) ? produto.cores?.[0] : undefined);
}

// Por que o adicionar rapido deve levar para a PDP, ou null quando pode adicionar
// direto. "acessorio" usa a mesma regra de "produto composto" da PDP (ProdutoView:
// temAcessorio): o bloco acessorio existe e esta ligado (naoPreencher = false).
export function motivoIrParaPdp(produto: Produto): MotivoIrParaPdp | null {
  const acessorio = produto.variacao?.acessorio;
  if (!!acessorio && !acessorio.naoPreencher) return "acessorio";
  if (coresEscolhiveisNaPdp(produto).length > 1) return "cor";
  return null;
}

// Rotulo do botao quando ele leva para a PDP (null = adiciona direto).
export function rotuloIrParaPdp(produto: Produto): string | null {
  const motivo = motivoIrParaPdp(produto);
  if (motivo === "acessorio") return "Escolher cores";
  if (motivo === "cor") return "Escolher cor";
  return null;
}

// Item do adicionar rapido (so para produto com no maximo UMA cor escolhivel): a cor
// e a foto com que a PDP abriria + 1 faixa no minimo do produto. Sem cor quando o
// produto nao tem cor. A escolha de impressao NAO e feita aqui: com impressao
// configuravel a faixa nasce sem escolha (null) e a /orcamento trava o envio ate o
// cliente escolher; sem impressao configuravel vai 0 ("sem impressao"), como a PDP.
// Produto so Cromia vira Cromia sozinho no carrinho (normalizarItem), sem clique.
export function itemQuickAdd(produto: Produto): ItemOrcamento {
  const minimo = produto.quantidadeMinima ?? MIN_PADRAO;
  const coresImpressaoMax = produto.coresImpressaoMax ?? 0;
  const temCromia = !!produto.temCromia;
  const temImpressao = coresImpressaoMax >= 1 || temCromia;
  const cor = corInicialDaPdp(produto);
  return {
    produtoSlug: produto.slug,
    nome: produto.nome,
    corBase: cor?.nome || undefined,
    rotuloBase: produto.variacao?.base?.rotulo || undefined,
    qtds: [minimo],
    quantidadeMinima: minimo,
    coresImpressao: [temImpressao ? null : 0],
    coresImpressaoMax,
    temCromia,
    // Mesma foto do item da PDP: a da cor escolhida, senao a 1a da galeria.
    imagem: cor?.imagem || produto.imagens?.[0],
    codigoSite: produto.codigoSite,
  };
}
