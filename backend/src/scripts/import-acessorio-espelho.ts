// Liga o acessorio em modo ESPELHO (tampa/pires acompanha a cor da base) nos produtos
// compostos da planilha cujo cadastro ainda esta com o acessorio DESLIGADO. Alinha o
// cadastro a planilha (fonte da verdade), item da pauta Plinio: produto composto base +
// acessorio.
//
// CONTEXTO (planilha = fonte da verdade, aba PRODUTOS EM LINHA):
//   coluna BB = "PRODUTO COMPOSTO POR MAIS DE UM SUBPRODUTO"
//   coluna BC = "PRODUTO COM ESCOLHA DE CORES PARA PRODUTO E ACESSORIO"
//   coluna BD = "COR DO PRODUTO NA MESMA CATEGORIA DA COR DO ACESSORIO" (= ESPELHO)
// Cruzamento planilha x prod (16/12): TODOS os produtos com BD=SIM (espelho) ja estao com
// o acessorio ligado em producao, EXCETO 142G e 305GC (acessorioNaoPreencher=true). Por
// isso o escopo default deste script sao esses dois. Os demais compostos da planilha que
// estao desligados tem BB=SIM mas BD!=SIM (compostos que NAO sao espelho); ficam de fora
// de proposito (nao sao modo espelho e varios dependem de foto/cadastro do Plinio).
//
// O QUE O SCRIPT FAZ, por produto (match por codigoSite normalizado):
//   1. Le o group `variacao` atual.
//   2. Se acessorioNaoPreencher !== false, seta acessorioNaoPreencher = false (liga o
//      acessorio em modo espelho) e grava o GROUP COMPLETO (preserva baseRotulo,
//      baseNaoPreencher, acessorioRotulo, coresAcessorio e combinacoes que ja existam).
//   3. NAO toca em acessorioRotulo: 142G e 305GC estao com rotulo null. A decisao do rotulo
//      ("Tampa" para o copo, "Pires" para a xicara, etc.) fica com o Fabio; o site tem
//      fallback "Cor" (ProdutoView.tsx), entao o espelho ja renderiza sem rotulo.
//
// POR QUE SO acessorioNaoPreencher BASTA (verificado no codigo, nao assumido):
//   frontend/src/components/ProdutoView.tsx:77
//     const temAcessorio = !!acessorioBloco && !acessorioBloco.naoPreencher
//   ProdutoView.tsx:202-218 (opcoesTampa) SEMPRE monta o espelho (X,X) a partir de
//   produto.cores da garrafa selecionada, mesmo com coresAcessorio=[] e combinacoes=[].
//   frontend/src/lib/produtos.ts:217-221 mapeia naoPreencher com default true (produto
//   antigo = base-only); flipar para false e o unico gatilho do 2o seletor.
//
// Idempotente: so chama payload.update quando acessorioNaoPreencher difere de false.
// DRY: loga o diff e NAO grava (env ACESSORIO_DRY=1). NAO cria campo novo (o group
// `variacao` e todos os campos ja existem em producao): nao precisa de ensure-schema.
//
// Uso (na pasta backend/):
//   ACESSORIO_DRY=1 npm run import:acessorio-espelho   # valida e loga o diff, nao grava
//   npm run import:acessorio-espelho                   # grava

import { getPayload } from 'payload'
import config from '@payload-config'

// ESCOPO: codigoSite dos produtos a ligar. Normalizado (upper, sem espacos) no match.
// Facil de ampliar: acrescente codigos aqui quando a planilha trouxer novos espelhos.
const CODIGOS_ALVO = ['142G', '305GC']

// Normaliza o codigo para o match: caixa alta e sem espacos (mesmo padrao dos outros imports).
const normalizar = (codigo: unknown): string =>
  String(codigo ?? '').toUpperCase().replace(/\s+/g, '').trim()

// Forma do group `variacao` (so os campos que precisamos ler/preservar; os arrays sao
// repassados como estao, sem tipagem forte, para nao apagar nada ja gravado).
type GrupoVariacao = {
  baseRotulo?: string | null
  baseNaoPreencher?: boolean | null
  acessorioRotulo?: string | null
  acessorioNaoPreencher?: boolean | null
  coresAcessorio?: unknown
  combinacoes?: unknown
}

const run = async () => {
  const payload = await getPayload({ config })
  const dry = process.env.ACESSORIO_DRY === '1'

  const alvoSet = new Set(CODIGOS_ALVO.map(normalizar))

  // Carrega os produtos uma vez, indexando por codigoSite normalizado. Colisao de
  // normalizacao (dois produtos que normalizam igual) -> nao adivinha, registra e pula.
  type Alvo = { id: number; codigoSite: string; variacao: GrupoVariacao }
  const porNormalizado = new Map<string, Alvo>()
  const ambiguos = new Set<string>()
  let page = 1
  let hasNext = true
  while (hasNext) {
    const result = await payload.find({ collection: 'produtos', depth: 0, limit: 500, page })
    for (const doc of result.docs as Array<{
      id: number
      codigoSite?: string | null
      variacao?: GrupoVariacao | null
    }>) {
      const chave = normalizar(doc.codigoSite)
      if (!chave) continue
      if (porNormalizado.has(chave)) {
        ambiguos.add(chave)
        continue
      }
      porNormalizado.set(chave, {
        id: doc.id,
        codigoSite: doc.codigoSite ?? '',
        variacao: doc.variacao ?? {},
      })
    }
    hasNext = result.hasNextPage
    page++
  }
  payload.logger.info(
    `acessorio-espelho: ${porNormalizado.size} produtos indexados${dry ? ' (DRY RUN)' : ''}; escopo: ${CODIGOS_ALVO.join(', ')}`,
  )
  if (ambiguos.size > 0) {
    payload.logger.warn(
      `acessorio-espelho: ${ambiguos.size} codigoSite colidem na normalizacao (pulados): ${[...ambiguos].join(', ')}`,
    )
  }

  let atualizados = 0
  let inalterados = 0
  const naoEncontrados: string[] = []
  const rotuloPendente: string[] = []

  for (const chave of alvoSet) {
    const alvo = porNormalizado.get(chave)
    if (!alvo) {
      naoEncontrados.push(chave)
      continue
    }

    const atual = alvo.variacao ?? {}

    // Idempotente: so mexe quando o acessorio NAO esta ligado (anp !== false).
    if (atual.acessorioNaoPreencher === false) {
      inalterados++
      payload.logger.info(`acessorio-espelho: "${alvo.codigoSite}" (id ${alvo.id}) ja esta ligado (acessorioNaoPreencher=false).`)
      continue
    }

    // Group COMPLETO a partir do atual, mudando SO acessorioNaoPreencher -> false.
    // baseRotulo, baseNaoPreencher, acessorioRotulo, coresAcessorio e combinacoes
    // sao preservados exatamente como estao (nao apaga dado ja gravado).
    const novo: GrupoVariacao = {
      baseRotulo: atual.baseRotulo ?? null,
      baseNaoPreencher: atual.baseNaoPreencher ?? false,
      acessorioRotulo: atual.acessorioRotulo ?? null,
      acessorioNaoPreencher: false,
      coresAcessorio: atual.coresAcessorio ?? [],
      combinacoes: atual.combinacoes ?? [],
    }

    // Rotulo do acessorio ausente: o site renderiza com fallback "Cor", mas o ideal e o
    // Fabio definir ("Tampa" p/ o copo 142G, "Pires" p/ a xicara 305GC). So anota, nao chuta.
    if (!atual.acessorioRotulo) rotuloPendente.push(alvo.codigoSite)

    if (dry) {
      payload.logger.info(
        `acessorio-espelho (DRY): "${alvo.codigoSite}" (id ${alvo.id}) ` +
          `acessorioNaoPreencher ${JSON.stringify(atual.acessorioNaoPreencher ?? null)} -> false; ` +
          `acessorioRotulo=${JSON.stringify(atual.acessorioRotulo ?? null)} (preservado); ` +
          `coresAcessorio=${Array.isArray(atual.coresAcessorio) ? atual.coresAcessorio.length : 0} itens, ` +
          `combinacoes=${Array.isArray(atual.combinacoes) ? atual.combinacoes.length : 0} itens (preservados).`,
      )
      atualizados++
      continue
    }

    // Envia o group COMPLETO pra nao apagar rotulos/arrays ja gravados.
    await payload.update({ collection: 'produtos', id: alvo.id, data: { variacao: novo } })
    atualizados++
    payload.logger.info(`acessorio-espelho: "${alvo.codigoSite}" (id ${alvo.id}) ligado (acessorioNaoPreencher=false).`)
  }

  payload.logger.info(
    `acessorio-espelho ${dry ? '(DRY) ' : ''}concluido: ${atualizados} ${dry ? 'a atualizar' : 'atualizados'}, ${inalterados} ja ligados.`,
  )
  if (naoEncontrados.length > 0) {
    payload.logger.warn(`acessorio-espelho: codigoSite do escopo NAO encontrados no banco: ${naoEncontrados.join(', ')}`)
  }
  if (rotuloPendente.length > 0) {
    payload.logger.warn(
      `acessorio-espelho: acessorioRotulo VAZIO (site usa fallback "Cor"; Fabio decide o rotulo) em: ${rotuloPendente.join(', ')}`,
    )
  }

  // O logger do Payload (pino) escreve de forma assincrona; sem esperar o flush, o
  // process.exit la embaixo corta as linhas de resumo/avisos. Flush + pequena espera
  // garantem que resumo e avisos cheguem ao console/arquivo antes de sair.
  const logger = payload.logger as unknown as { flush?: () => void }
  if (typeof logger.flush === 'function') logger.flush()
  await new Promise((resolve) => setTimeout(resolve, 300))
}

try {
  await run()
  process.exit(0)
} catch (err) {
  console.error('Falha no import de acessorio espelho:', err)
  process.exit(1)
}
