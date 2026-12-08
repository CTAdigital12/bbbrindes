// Importa `coresImpressaoMax` por produto a partir da planilha de precos do cliente
// (item 9910008). Fonte: src/scripts/data/cores-impressao.json, gerado da aba
// "Impressoes" da planilha "tabelas atualizadas_16_09_2026.xlsx". Match por
// `codigoSite` NORMALIZADO (upper, sem espacos), para casar variantes como
// "407g"/"407G" e "233G CL"/"233G CL". IDEMPOTENTE: so escreve quando o valor muda.
//
// Cromia (impressao full color) NAO e contagem de cores: produtos so-cromia ficam
// FORA do JSON (campo permanece null). Ver o bloco _meta do JSON.
//
// NAO rodar contra producao sem o deploy do schema. `coresImpressaoMax` e COLUNA NOVA:
// rode o ensure-schema (PAYLOAD_DB_PUSH=true) ANTES, senao o update falha / o
// healthcheck do backend quebra ate a coluna existir.
//
// Uso (na pasta backend/):
//   CORES_IMPRESSAO_DRY=1 npm run import:cores-impressao   # valida o mapeamento, nao grava
//   npm run import:cores-impressao                         # grava (apos ensure-schema no ambiente)

import path from 'path'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'

import { getPayload } from 'payload'
import config from '@payload-config'

const dirname = path.dirname(fileURLToPath(import.meta.url))

type EntradaImpressao = { opcoes: number[]; max: number }

// Normaliza o codigo para o match: caixa alta e sem espacos. Mantem letras (G/GC/CL/PB)
// e numeros. Ex.: "233G CL" -> "233GCL", "407g" -> "407G".
const normalizar = (codigo: unknown): string => String(codigo ?? '').toUpperCase().replace(/\s+/g, '').trim()

const run = async () => {
  const payload = await getPayload({ config })
  const dry = process.env.CORES_IMPRESSAO_DRY === '1'

  const jsonPath = path.resolve(dirname, 'data', 'cores-impressao.json')
  const bruto = JSON.parse(readFileSync(jsonPath, 'utf8')) as Record<string, unknown>

  // Entradas de produto = chaves que NAO comecam com "_" (o _meta e documentacao).
  const entradas: Record<string, EntradaImpressao> = {}
  for (const [codigo, valor] of Object.entries(bruto)) {
    if (codigo.startsWith('_')) continue
    entradas[codigo] = valor as EntradaImpressao
  }
  const codigos = Object.keys(entradas)
  payload.logger.info(`cores-impressao: ${codigos.length} produtos no JSON${dry ? ' (DRY RUN)' : ''}`)

  // Carrega todos os produtos uma vez e indexa por codigoSite normalizado. Deteta
  // colisao de normalizacao (dois produtos que normalizam igual): nesse caso nao
  // adivinha, registra como ambiguo e pula.
  const porNormalizado = new Map<string, { id: number; codigoSite: string; atual: number | null | undefined }>()
  const ambiguos = new Set<string>()
  let page = 1
  let hasNext = true
  while (hasNext) {
    const result = await payload.find({ collection: 'produtos', depth: 0, limit: 500, page })
    for (const doc of result.docs as Array<{ id: number; codigoSite?: string | null; coresImpressaoMax?: number | null }>) {
      const chave = normalizar(doc.codigoSite)
      if (!chave) continue
      if (porNormalizado.has(chave)) {
        ambiguos.add(chave)
        continue
      }
      porNormalizado.set(chave, { id: doc.id, codigoSite: doc.codigoSite ?? '', atual: doc.coresImpressaoMax })
    }
    hasNext = result.hasNextPage
    page++
  }
  payload.logger.info(`cores-impressao: ${porNormalizado.size} produtos no banco indexados`)
  if (ambiguos.size > 0) {
    payload.logger.warn(`cores-impressao: ${ambiguos.size} codigoSite colidem na normalizacao (pulados): ${[...ambiguos].join(', ')}`)
  }

  let atualizados = 0
  let inalterados = 0
  const naoEncontrados: string[] = []

  for (const codigo of codigos) {
    const max = entradas[codigo]?.max
    if (typeof max !== 'number' || !Number.isInteger(max) || max < 0) {
      payload.logger.warn(`cores-impressao: valor invalido para ${codigo} (${String(max)}), pulado`)
      continue
    }
    const chave = normalizar(codigo)
    if (ambiguos.has(chave)) {
      naoEncontrados.push(`${codigo} (ambiguo)`)
      continue
    }
    const alvo = porNormalizado.get(chave)
    if (!alvo) {
      naoEncontrados.push(codigo)
      continue
    }
    if (alvo.atual === max) {
      inalterados++
      continue
    }
    if (dry) {
      payload.logger.info(`cores-impressao (DRY): ${codigo} -> codigoSite "${alvo.codigoSite}" (id ${alvo.id}): ${String(alvo.atual)} => ${max}`)
      atualizados++
      continue
    }
    await payload.update({ collection: 'produtos', id: alvo.id, data: { coresImpressaoMax: max } })
    atualizados++
    if (atualizados % 25 === 0) payload.logger.info(`... ${atualizados} atualizados`)
  }

  payload.logger.info(
    `cores-impressao ${dry ? '(DRY) ' : ''}concluido: ${atualizados} ${dry ? 'a atualizar' : 'atualizados'}, ${inalterados} ja corretos, ${naoEncontrados.length} sem produto no banco.`,
  )
  if (naoEncontrados.length > 0) {
    payload.logger.warn(`cores-impressao: codigos do JSON sem produto no banco: ${naoEncontrados.join(', ')}`)
  }
}

try {
  await run()
  process.exit(0)
} catch (err) {
  console.error('Falha no import de cores de impressao:', err)
  process.exit(1)
}
