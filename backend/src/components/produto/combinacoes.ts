// Combinacao base x acessorio (ex. garrafa x tampa) do produto composto.
//
// MODELO (decisao do Fabio): a tampa HERDA a cor da garrafa por padrao (tampa = garrafa).
// Esse caso padrao (X, X) e IMPLICITO e NAO e armazenado. Aqui entram SO as EXCECOES:
// garrafa de uma cor X com a tampa de OUTRA cor Y (Y != X), e so existem quando cadastradas
// no admin COM IMAGEM da combinacao.
//
// ARMAZENAMENTO (variacao.combinacoes no schema de Produtos): cada item guarda SO corBase
// (nome da cor da garrafa), corAcessorio (nome da cor da tampa) e imagem (foto da combinacao).
// Os codigos e o hex NAO sao gravados: derivam da paleta BB (cores-bb.ts) na LEITURA, para o
// contrato que o site consome em /api/produtos nao duplicar (nem deixar desatualizar) o dado
// de cor. Ver docs do modelo composto base+tampa.

import type { CollectionAfterReadHook } from 'payload'
import { codigoDaCor, corPorNome, normalizarNome } from './cores-bb'

// Forma ARMAZENADA (o que o admin grava e o schema persiste).
export type CombinacaoArmazenada = {
  id?: string | null
  corBase?: string | null
  corAcessorio?: string | null
  // Media object (depth>0), id (depth 0) ou null. Nao tipamos forte: o afterRead so a repassa.
  imagem?: unknown
}

// Par { nome, codigo } usado para resolver o codigo da cor BASE a partir das cores do
// proprio produto (cores[]), que ja carregam o codigo gravado (cobre cores especiais/99
// que nao estao na paleta estatica).
export type CorRef = { nome?: string | null; codigo?: string | null }

// Campos DERIVADOS expostos no /api/produtos (contrato fechado com o front). Todos
// opcionais: se a cor nao resolver na paleta, o campo e OMITIDO (nunca quebra).
export type CombinacaoDerivada = CombinacaoArmazenada & {
  codigoBase?: string
  codigoAcessorio?: string
  hex?: string
}

// Enriquecimento PURO de UMA combinacao: adiciona codigoBase (cor da garrafa),
// codigoAcessorio e hex (cor da tampa), lidos da paleta BB pelo NOME. Nao toca na imagem
// (a foto resolve como as demais imagens de cor: Media object no depth do site, o front le
// .url). `bases` = cores[] do produto, para pegar o codigo gravado da cor da garrafa (ex.
// cores especiais fora da paleta estatica); sem match, cai no corPorNome da paleta.
export function derivarCombinacao(
  combinacao: CombinacaoArmazenada,
  bases: CorRef[] = [],
): CombinacaoDerivada {
  const resultado: CombinacaoDerivada = { ...combinacao }

  const baseRef = bases.find(
    (b) => normalizarNome(b.nome ?? '') === normalizarNome(combinacao.corBase ?? ''),
  )
  const codigoBase = codigoDaCor({ nome: combinacao.corBase, codigo: baseRef?.codigo })
  if (codigoBase) resultado.codigoBase = codigoBase

  const tampa = corPorNome(combinacao.corAcessorio)
  const codigoAcessorio = tampa?.codigo ?? codigoDaCor({ nome: combinacao.corAcessorio })
  if (codigoAcessorio) resultado.codigoAcessorio = codigoAcessorio
  if (tampa?.hex) resultado.hex = tampa.hex

  return resultado
}

export function derivarCombinacoes(
  lista: CombinacaoArmazenada[] | null | undefined,
  bases: CorRef[] = [],
): CombinacaoDerivada[] {
  return (lista ?? []).map((item) => derivarCombinacao(item, bases))
}

// Hook afterRead da collection `produtos`: enriquece variacao.combinacoes com os codigos e
// o hex derivados da paleta, so na LEITURA (/api/produtos e Local API). Roda por ultimo (o
// doc ja esta populado), entao combinacoes[].imagem ja e o Media object do depth pedido e e
// repassada intacta. No-op quando o produto nao tem combinacoes (produto comum/legado).
export const derivarCombinacoesAfterRead: CollectionAfterReadHook = ({ doc }) => {
  const produto = doc as
    | { cores?: CorRef[]; variacao?: { combinacoes?: unknown } }
    | null
    | undefined
  const variacao = produto?.variacao
  if (variacao && Array.isArray(variacao.combinacoes) && variacao.combinacoes.length > 0) {
    const bases = Array.isArray(produto?.cores) ? (produto?.cores as CorRef[]) : []
    variacao.combinacoes = variacao.combinacoes.map((item) =>
      derivarCombinacao(item as CombinacaoArmazenada, bases),
    )
  }
  return doc
}
