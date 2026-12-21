// Preenche a PALETA DE CORES DO ACESSORIO (variacao.coresAcessorio) nos produtos
// compostos ESPELHO cujo cadastro esta com a paleta vazia. Espelho = a cor do acessorio
// acompanha a cor da base (planilha coluna BD = SIM), entao a paleta do acessorio e uma
// COPIA das cores da base.
//
// POR QUE E NECESSARIO (achado 21/12, execucao 279159 do RPA "BB Brindes - Orcamento ->
// Leads2b"): o RPA monta a chave de catalogo do composto como
// `codigoCIGAM.codigoCorBase.codigoCorAcessorio` (ex. MV02305GC.52.52) e BUSCA o codigo da
// cor do acessorio em produto.variacao.coresAcessorio. Com a paleta VAZIA ele lanca
// "Paleta de cores do acessorio ausente no cadastro do site", nao monta o produto e o
// pedido cai em revisao (oportunidade vazia no CRM). O site renderiza o espelho sozinho com
// a paleta vazia (modelo mirror), mas o RPA EXIGE a paleta preenchida com codigo. Ligar so
// a flag acessorioNaoPreencher (import-acessorio-espelho) NAO bastou.
//
// O QUE FAZ, por produto (match por codigoSite normalizado):
//   1. Le produto.cores (base) e produto.variacao (grupo atual).
//   2. Se variacao.coresAcessorio ja tem itens -> NAO mexe (idempotente).
//   3. Senao, monta coresAcessorio = cores.map(c => { nome, codigo, hex }) (espelho) e grava
//      o GRUPO variacao COMPLETO (preserva rotulos, a flag acessorioNaoPreencher ja ligada
//      pelo import-acessorio-espelho e as combinacoes). So copia nome/codigo/hex: o RPA usa
//      nome+codigo; a imagem o site espelha da base.
//
// Idempotente. DRY: loga e NAO grava (env CORES_ACESSORIO_DRY=1). Nao cria campo novo
// (coresAcessorio ja existe em producao): nao precisa de ensure-schema.
//
// Uso (na pasta backend/):
//   CORES_ACESSORIO_DRY=1 npm run import:cores-acessorio-espelho   # loga, nao grava
//   npm run import:cores-acessorio-espelho                          # grava

import { getPayload } from 'payload'
import config from '@payload-config'

// ESCOPO: codigoSite dos produtos espelho cuja paleta de acessorio esta vazia. Mesmos do
// import-acessorio-espelho (os 2 compostos BD=SIM que estavam desligados).
const CODIGOS_ALVO = ['142G', '305GC']

// Normaliza o codigo para o match: caixa alta e sem espacos (mesmo padrao dos outros imports).
const normalizar = (codigo: unknown): string =>
  String(codigo ?? '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim()

type Cor = { nome?: string | null; codigo?: string | null; hex?: string | null }
type CorAcessorio = { nome: string; codigo?: string; hex?: string }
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
  const dry = process.env.CORES_ACESSORIO_DRY === '1'

  const alvoSet = new Set(CODIGOS_ALVO.map(normalizar))

  // Carrega os produtos uma vez, indexando por codigoSite normalizado. Colisao de
  // normalizacao (dois produtos que normalizam igual) -> nao adivinha, registra e pula.
  type Alvo = { id: number; codigoSite: string; cores: Cor[]; variacao: GrupoVariacao }
  const porNormalizado = new Map<string, Alvo>()
  const ambiguos = new Set<string>()
  let page = 1
  let hasNext = true
  while (hasNext) {
    const result = await payload.find({ collection: 'produtos', depth: 0, limit: 500, page })
    for (const doc of result.docs as Array<{
      id: number
      codigoSite?: string | null
      cores?: Cor[] | null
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
        cores: Array.isArray(doc.cores) ? doc.cores : [],
        variacao: doc.variacao ?? {},
      })
    }
    hasNext = result.hasNextPage
    page++
  }
  payload.logger.info(
    `cores-acessorio-espelho: ${porNormalizado.size} produtos indexados${dry ? ' (DRY RUN)' : ''}; escopo: ${CODIGOS_ALVO.join(', ')}`,
  )
  if (ambiguos.size > 0) {
    payload.logger.warn(
      `cores-acessorio-espelho: ${ambiguos.size} codigoSite colidem na normalizacao (pulados): ${[...ambiguos].join(', ')}`,
    )
  }

  let atualizados = 0
  let inalterados = 0
  const naoEncontrados: string[] = []
  const semCoresBase: string[] = []

  for (const chave of alvoSet) {
    const alvo = porNormalizado.get(chave)
    if (!alvo) {
      naoEncontrados.push(chave)
      continue
    }

    const atual = alvo.variacao ?? {}
    const paletaAtual = Array.isArray(atual.coresAcessorio) ? atual.coresAcessorio : []

    // Idempotente: so mexe quando a paleta do acessorio esta VAZIA.
    if (paletaAtual.length > 0) {
      inalterados++
      payload.logger.info(
        `cores-acessorio-espelho: "${alvo.codigoSite}" (id ${alvo.id}) ja tem paleta de acessorio (${paletaAtual.length} cores); nao mexe.`,
      )
      continue
    }

    // Espelho: copia nome/codigo/hex das cores da base (so cores com nome).
    const espelho: CorAcessorio[] = alvo.cores
      .filter((c): c is Cor & { nome: string } => typeof c.nome === 'string' && c.nome.trim() !== '')
      .map((c) => ({
        nome: c.nome,
        ...(c.codigo != null && String(c.codigo).trim() !== '' ? { codigo: String(c.codigo) } : {}),
        ...(c.hex != null && String(c.hex).trim() !== '' ? { hex: String(c.hex) } : {}),
      }))

    if (espelho.length === 0) {
      semCoresBase.push(alvo.codigoSite)
      payload.logger.warn(
        `cores-acessorio-espelho: "${alvo.codigoSite}" (id ${alvo.id}) nao tem cores base pra espelhar; pulado.`,
      )
      continue
    }

    // Grupo variacao COMPLETO: so preenche coresAcessorio, preserva o resto (inclusive a
    // flag acessorioNaoPreencher ja ligada pelo import-acessorio-espelho e as combinacoes).
    const novo: GrupoVariacao = {
      baseRotulo: atual.baseRotulo ?? null,
      baseNaoPreencher: atual.baseNaoPreencher ?? false,
      acessorioRotulo: atual.acessorioRotulo ?? null,
      acessorioNaoPreencher: atual.acessorioNaoPreencher ?? false,
      coresAcessorio: espelho,
      combinacoes: atual.combinacoes ?? [],
    }

    const resumo = espelho.map((c) => `${c.nome}${c.codigo ? ' (' + c.codigo + ')' : ''}`).join(', ')
    if (dry) {
      payload.logger.info(
        `cores-acessorio-espelho (DRY): "${alvo.codigoSite}" (id ${alvo.id}) coresAcessorio 0 -> ${espelho.length} [${resumo}]; ` +
          `acessorioNaoPreencher=${JSON.stringify(novo.acessorioNaoPreencher)} (preservado); ` +
          `combinacoes=${Array.isArray(atual.combinacoes) ? atual.combinacoes.length : 0} (preservadas).`,
      )
      atualizados++
      continue
    }

    // Envia o group COMPLETO pra nao apagar rotulos/flags/combinacoes ja gravados.
    await payload.update({ collection: 'produtos', id: alvo.id, data: { variacao: novo } })
    atualizados++
    payload.logger.info(
      `cores-acessorio-espelho: "${alvo.codigoSite}" (id ${alvo.id}) paleta preenchida com ${espelho.length} cores [${resumo}].`,
    )
  }

  payload.logger.info(
    `cores-acessorio-espelho ${dry ? '(DRY) ' : ''}concluido: ${atualizados} ${dry ? 'a preencher' : 'preenchidos'}, ${inalterados} ja tinham paleta.`,
  )
  if (naoEncontrados.length > 0) {
    payload.logger.warn(
      `cores-acessorio-espelho: codigoSite do escopo NAO encontrados no banco: ${naoEncontrados.join(', ')}`,
    )
  }
  if (semCoresBase.length > 0) {
    payload.logger.warn(
      `cores-acessorio-espelho: sem cores base pra espelhar em: ${semCoresBase.join(', ')}`,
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
  console.error('Falha no preenchimento da paleta de acessorio:', err)
  process.exit(1)
}
