// Marca os checkboxes de metodo de impressao e limpa as areas "Nao se aplica"/"N/A"
// do grupo `impressao` (collection produtos), item 4 da pauta Plinio 14/12 ("Metodo de
// impressao"). Estado anterior em producao: as 4 ARIAS (areaTransfer/Tampografia/Serigrafia/
// sleeve) e o texto livre `metodos` ja vieram preenchidos de um import anterior, MAS os 4
// checkboxes (metodoTransfer/Tampografia/Serigrafia/Sleeve) estavam todos desmarcados e
// varias areas entraram como "Nao se aplica"/"N/A" (texto que deveria ser vazio).
//
// O que este script faz, por produto (match por codigoSite normalizado):
//   1. MARCA os checkboxes derivando do texto de metodo (impressao.metodos).
//   2. LIMPA (-> null) as areas cujo valor e "nao se aplica"/"n/a"/vazio/"-".
//   3. PRESERVA o texto livre `metodos` (legado) e as areas validas.
// Idempotente: so chama payload.update quando o grupo novo difere do atual. DRY: loga o
// diff e nao grava (env METODOS_DRY=1).
//
// Fonte do texto de metodo: o proprio `impressao.metodos` que ja esta no banco. Ele e igual
// a coluna AW ("Metodos de impressao") da planilha oficial: cross-check offline bateu em
// 200/200 produtos com linha na planilha (0 divergencias), por isso derivamos do banco e
// nao precisamos de um JSON commitado.
//
// NAO precisa de ensure-schema: o grupo `impressao` e todos os seus campos JA existem em
// producao. Nao cria campo novo. O checkbox "Adesivo" NAO existe no admin e NAO deve ser
// criado (decisao da pauta): quando o texto cita "adesivo" (codigos 170/172) marcamos o que
// existe (Tampografia) e anotamos o codigo no relatorio. "Digital/Offset/Couche" e metodo
// vazio tambem sao so anotados (sem checkbox).
//
// Uso (na pasta backend/):
//   METODOS_DRY=1 npm run import:metodos-impressao   # valida e loga o diff, nao grava
//   npm run import:metodos-impressao                 # grava

import { getPayload } from 'payload'
import config from '@payload-config'

// Normaliza o codigo para o match: caixa alta e sem espacos (mesmo padrao do import de cores).
const normalizar = (codigo: unknown): string => String(codigo ?? '').toUpperCase().replace(/\s+/g, '').trim()

// Remove acentos para o parser e a sanitizacao casarem "Nao se aplica" / "Nao se Aplica".
const semAcento = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')

type GrupoImpressao = {
  metodoTransfer?: boolean | null
  areaTransfer?: string | null
  metodoTampografia?: boolean | null
  areaTampografia?: string | null
  metodoSerigrafia?: boolean | null
  areaSerigrafia?: string | null
  metodoSleeve?: boolean | null
  sleeve?: string | null
  metodos?: string | null
}

type Flags = { adesivo: boolean; digital: boolean; vazio: boolean }

// Texto de metodo -> checkboxes (lowercase + substring, sem acento).
const parseMetodos = (texto: unknown): { checks: Pick<GrupoImpressao, 'metodoTransfer' | 'metodoTampografia' | 'metodoSerigrafia' | 'metodoSleeve'>; flags: Flags } => {
  const t = semAcento(texto).toLowerCase().trim()
  const flags: Flags = { adesivo: false, digital: false, vazio: false }
  if (!t) {
    flags.vazio = true
    return { checks: { metodoTransfer: false, metodoTampografia: false, metodoSerigrafia: false, metodoSleeve: false }, flags }
  }
  if (t.includes('adesivo')) flags.adesivo = true
  if (t.includes('digital') || t.includes('offset') || t.includes('couche')) flags.digital = true
  return {
    checks: {
      metodoTransfer: t.includes('transfer'),
      // "serigrafia" cobre "serigrafia cilindrica"
      metodoSerigrafia: t.includes('serigrafia'),
      metodoTampografia: t.includes('tampografia'),
      metodoSleeve: t.includes('sleeve'),
    },
    flags,
  }
}

// Area: trim + lower + sem acento; "nao se aplica" / "n/a" / "na" / vazio / "-" -> null.
// Senao, mantem o texto ORIGINAL (sem normalizar).
const sanitizeArea = (area: unknown): string | null => {
  if (area === null || area === undefined) return null
  const original = String(area)
  const n = semAcento(original).toLowerCase().trim()
  if (n === '' || n === '-' || n === 'n/a' || n === 'na' || n.includes('nao se aplica')) return null
  return original
}

const run = async () => {
  const payload = await getPayload({ config })
  const dry = process.env.METODOS_DRY === '1'

  // Carrega todos os produtos uma vez, indexando por codigoSite normalizado. Colisao de
  // normalizacao (dois produtos que normalizam igual) -> nao adivinha, registra e pula.
  type Alvo = { id: number; codigoSite: string; impressao: GrupoImpressao }
  const porNormalizado = new Map<string, Alvo>()
  const ambiguos = new Set<string>()
  let page = 1
  let hasNext = true
  while (hasNext) {
    const result = await payload.find({ collection: 'produtos', depth: 0, limit: 500, page })
    for (const doc of result.docs as Array<{ id: number; codigoSite?: string | null; impressao?: GrupoImpressao | null }>) {
      const chave = normalizar(doc.codigoSite)
      if (!chave) continue
      if (porNormalizado.has(chave)) {
        ambiguos.add(chave)
        continue
      }
      porNormalizado.set(chave, { id: doc.id, codigoSite: doc.codigoSite ?? '', impressao: doc.impressao ?? {} })
    }
    hasNext = result.hasNextPage
    page++
  }
  payload.logger.info(`metodos-impressao: ${porNormalizado.size} produtos indexados${dry ? ' (DRY RUN)' : ''}`)
  if (ambiguos.size > 0) {
    payload.logger.warn(`metodos-impressao: ${ambiguos.size} codigoSite colidem na normalizacao (pulados): ${[...ambiguos].join(', ')}`)
  }

  let atualizados = 0
  let inalterados = 0
  const comAdesivo: string[] = []
  const comDigital: string[] = []
  const comVazio: string[] = []
  // Produtos onde um metodo foi marcado mas a area ficou vazia (checkbox vem do texto;
  // area nao existe / era N/A). Conservador: marca o checkbox, nao inventa area.
  const metodoSemArea: string[] = []

  for (const alvo of porNormalizado.values()) {
    const atual = alvo.impressao ?? {}
    const { checks, flags } = parseMetodos(atual.metodos)

    // Monta o grupo COMPLETO a partir do atual, mudando so o necessario:
    // checkboxes = parser; areas = sanitizadas; metodos = PRESERVADO.
    const novo: GrupoImpressao = {
      metodoTransfer: Boolean(checks.metodoTransfer),
      areaTransfer: sanitizeArea(atual.areaTransfer),
      metodoTampografia: Boolean(checks.metodoTampografia),
      areaTampografia: sanitizeArea(atual.areaTampografia),
      metodoSerigrafia: Boolean(checks.metodoSerigrafia),
      areaSerigrafia: sanitizeArea(atual.areaSerigrafia),
      metodoSleeve: Boolean(checks.metodoSleeve),
      sleeve: sanitizeArea(atual.sleeve),
      metodos: atual.metodos ?? null,
    }

    // Acumula casos pro Fabio decidir.
    if (flags.adesivo) comAdesivo.push(alvo.codigoSite)
    if (flags.digital) comDigital.push(alvo.codigoSite)
    if (flags.vazio) comVazio.push(alvo.codigoSite)
    const pares: Array<[boolean, string | null]> = [
      [Boolean(novo.metodoTransfer), novo.areaTransfer ?? null],
      [Boolean(novo.metodoTampografia), novo.areaTampografia ?? null],
      [Boolean(novo.metodoSerigrafia), novo.areaSerigrafia ?? null],
      [Boolean(novo.metodoSleeve), novo.sleeve ?? null],
    ]
    if (pares.some(([marcado, area]) => marcado && area === null)) metodoSemArea.push(alvo.codigoSite)

    // Compara normalizado: checkbox por Boolean, area por (valor ?? null), metodos preservado.
    const mudou =
      Boolean(atual.metodoTransfer) !== Boolean(novo.metodoTransfer) ||
      Boolean(atual.metodoTampografia) !== Boolean(novo.metodoTampografia) ||
      Boolean(atual.metodoSerigrafia) !== Boolean(novo.metodoSerigrafia) ||
      Boolean(atual.metodoSleeve) !== Boolean(novo.metodoSleeve) ||
      (atual.areaTransfer ?? null) !== (novo.areaTransfer ?? null) ||
      (atual.areaTampografia ?? null) !== (novo.areaTampografia ?? null) ||
      (atual.areaSerigrafia ?? null) !== (novo.areaSerigrafia ?? null) ||
      (atual.sleeve ?? null) !== (novo.sleeve ?? null)

    if (!mudou) {
      inalterados++
      continue
    }

    const resumo = [
      novo.metodoTransfer ? 'Transfer' : null,
      novo.metodoTampografia ? 'Tampografia' : null,
      novo.metodoSerigrafia ? 'Serigrafia' : null,
      novo.metodoSleeve ? 'Sleeve' : null,
    ].filter(Boolean).join('+') || '(nenhum)'

    if (dry) {
      payload.logger.info(
        `metodos-impressao (DRY): "${alvo.codigoSite}" (id ${alvo.id}) metodos="${String(atual.metodos ?? '')}" => metodos marcados [${resumo}]; ` +
          `areas: transfer ${JSON.stringify(atual.areaTransfer ?? null)}->${JSON.stringify(novo.areaTransfer)}, ` +
          `tampografia ${JSON.stringify(atual.areaTampografia ?? null)}->${JSON.stringify(novo.areaTampografia)}, ` +
          `serigrafia ${JSON.stringify(atual.areaSerigrafia ?? null)}->${JSON.stringify(novo.areaSerigrafia)}, ` +
          `sleeve ${JSON.stringify(atual.sleeve ?? null)}->${JSON.stringify(novo.sleeve)}`,
      )
      atualizados++
      continue
    }

    // Envia o grupo COMPLETO pra nao apagar `metodos` nem as areas validas.
    await payload.update({ collection: 'produtos', id: alvo.id, data: { impressao: novo } })
    atualizados++
    if (atualizados % 25 === 0) payload.logger.info(`... ${atualizados} atualizados`)
  }

  payload.logger.info(
    `metodos-impressao ${dry ? '(DRY) ' : ''}concluido: ${atualizados} ${dry ? 'a atualizar' : 'atualizados'}, ${inalterados} ja corretos.`,
  )
  payload.logger.warn(`metodos-impressao: ADESIVO (sem checkbox no admin, marcamos Tampografia; decidir com o Fabio) ${comAdesivo.length}: ${comAdesivo.join(', ')}`)
  payload.logger.warn(`metodos-impressao: DIGITAL/OFFSET/COUCHE (sem checkbox, nada marcado) ${comDigital.length}: ${comDigital.join(', ')}`)
  payload.logger.warn(`metodos-impressao: METODO VAZIO (nada marcado; anotar) ${comVazio.length}: ${comVazio.join(', ')}`)
  if (metodoSemArea.length > 0) {
    payload.logger.warn(`metodos-impressao: metodo marcado SEM area (checkbox do texto, area era N/A/vazia) ${metodoSemArea.length}: ${metodoSemArea.join(', ')}`)
  }

  // O logger do Payload (pino) escreve de forma assincrona; sem esperar o flush, o
  // process.exit la embaixo corta as linhas de resumo/avisos acima (foi o que aconteceu
  // nos primeiros DRY: a saida parava no ultimo produto e o rodape sumia). Flush + pequena
  // espera garantem que resumo e avisos cheguem ao console/arquivo antes de sair.
  const logger = payload.logger as unknown as { flush?: () => void }
  if (typeof logger.flush === 'function') logger.flush()
  await new Promise((resolve) => setTimeout(resolve, 300))
}

try {
  await run()
  process.exit(0)
} catch (err) {
  console.error('Falha no import de metodos de impressao:', err)
  process.exit(1)
}
