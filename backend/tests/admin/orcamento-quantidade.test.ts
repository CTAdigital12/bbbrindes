import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'

import {
  ERRO_QUANTIDADE_INVALIDA,
  orcamentoEndpoint,
  quantidadeValida,
} from '../../src/endpoints/orcamento'

// Rede final do backend contra pedido com quantidade invalida. Se QUALQUER item do
// pedido tiver quantidade que nao seja inteiro >= 1, o endpoint recusa o pedido
// inteiro com 400 ANTES de qualquer efeito colateral (consulta ao cadastro, POST
// no n8n, log de entrega). Motivo: no n8n, item com quantidade <= 0 derruba a
// execucao sem alerta e o pedido nao vira card no CRM.
//
// Nada aqui sai pra rede: o `fetch` global e trocado por um duble e a URL do
// webhook e um host `.invalid` (TLD reservado, nunca resolve). O Payload e um
// objeto falso (find/create/logger), entao tambem nao ha banco.

// Texto literal de proposito (nao a constante): trava o contrato com o front.
const RECUSA = {
  ok: false,
  erro: 'Informe uma quantidade maior que zero em cada item.',
  campos: ['itens'],
}

const WEBHOOK_FALSO = 'http://n8n.invalid/webhook/teste-orcamento'

const SOLICITANTE = {
  nome: 'Cliente Teste',
  empresa: 'Empresa Teste',
  telefone: '(41) 99999-0000',
  email: 'cliente@exemplo.com',
}

const ITEM_BOM = { produtoSlug: 'caneca-325', nome: 'Caneca 325ml', cor: 'Branco', quantidade: 200 }

type Dubles = {
  find: ReturnType<typeof vi.fn>
  create: ReturnType<typeof vi.fn>
  loggerError: ReturnType<typeof vi.fn>
}

let fetchFalso: ReturnType<typeof vi.fn>
let seq = 0

// Monta um PayloadRequest minimo. O corpo passa por JSON (stringify + parse) pra
// chegar no handler igual chegaria pela rede (NaN vira null, undefined some). Cada
// requisicao usa um IP diferente pra nao esbarrar no rate limit (5 por minuto por IP).
function montarReq(corpo: unknown): { req: PayloadRequest } & Dubles {
  seq += 1
  const find = vi.fn(async () => ({ docs: [] }))
  const create = vi.fn(async () => ({}))
  const loggerError = vi.fn()
  const req = {
    json: async () => JSON.parse(JSON.stringify(corpo)),
    headers: new Headers({ 'x-forwarded-for': `198.51.100.${seq}` }),
    payload: { find, create, logger: { error: loggerError } },
  } as unknown as PayloadRequest
  return { req, find, create, loggerError }
}

function pedido(itens: unknown[], extra: Record<string, unknown> = {}) {
  return { solicitante: SOLICITANTE, itens, consentimento: true, ...extra }
}

async function enviar(corpo: unknown) {
  const ctx = montarReq(corpo)
  const res = (await orcamentoEndpoint.handler(ctx.req)) as Response
  return { ...ctx, res, corpoResposta: (await res.json()) as Record<string, unknown> }
}

// Nenhum efeito colateral: nao consultou o cadastro, nao chamou o n8n, nao gravou log.
function esperarSemEfeitoColateral(ctx: Dubles) {
  expect(ctx.find).not.toHaveBeenCalled()
  expect(fetchFalso).not.toHaveBeenCalled()
  expect(ctx.create).not.toHaveBeenCalled()
}

// Itens que o backend repassou ao n8n (corpo do POST no webhook).
function itensEntregues(): Array<Record<string, unknown>> {
  const init = fetchFalso.mock.calls[0]?.[1] as { body: string }
  return (JSON.parse(init.body) as { itens: Array<Record<string, unknown>> }).itens
}

beforeEach(() => {
  vi.stubEnv('N8N_WEBHOOK_URL', WEBHOOK_FALSO)
  vi.stubEnv('N8N_WEBHOOK_TOKEN', '')
  fetchFalso = vi.fn(
    async () => new Response(JSON.stringify({ id: 'crm-teste-1' }), { status: 200 }),
  )
  vi.stubGlobal('fetch', fetchFalso)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('quantidadeValida (funcao pura)', () => {
  it.each([
    ['inteiro 1 (menor valor aceito)', 1],
    ['inteiro comum', 500],
    ['string numerica', '300'],
    ['decimal positivo vale pela parte inteira (12.7 vale 12)', 12.7],
    ['decimal 1.9 vale 1', 1.9],
  ])('aceita: %s', (_rotulo, valor) => {
    expect(quantidadeValida(valor)).toBe(true)
  })

  it.each([
    ['zero', 0],
    ['zero negativo', -0],
    ['negativo', -3],
    ['negativo decimal', -5.5],
    ['fracao abaixo de 1 (trunca pra 0)', 0.5],
    ['fracao 0.99 (trunca pra 0)', 0.99],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['string vazia', ''],
    ['string so com espacos', '   '],
    ['texto nao numerico', 'abc'],
    ['undefined (campo ausente)', undefined],
    ['null (o que NaN vira em JSON)', null],
    ['objeto', {}],
    ['lista vazia', []],
  ])('recusa: %s', (_rotulo, valor) => {
    expect(quantidadeValida(valor)).toBe(false)
  })

  it('a mensagem de recusa e exatamente a do contrato com o front', () => {
    expect(ERRO_QUANTIDADE_INVALIDA).toBe(RECUSA.erro)
  })
})

describe('POST /api/orcamento: recusa pedido com quantidade invalida', () => {
  it.each([
    ['zero', { quantidade: 0 }],
    ['negativa', { quantidade: -3 }],
    ['NaN (chega como null pelo JSON)', { quantidade: Number.NaN }],
    ['null', { quantidade: null }],
    ['string vazia', { quantidade: '' }],
    ['texto nao numerico', { quantidade: 'abc' }],
    ['campo ausente', { quantidade: undefined }],
    ['fracao abaixo de 1', { quantidade: 0.4 }],
  ])('quantidade %s: 400 com o contrato de erro e nenhum efeito colateral', async (_rotulo, parcial) => {
    const r = await enviar(pedido([{ ...ITEM_BOM, ...parcial }]))
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual(RECUSA)
    esperarSemEfeitoColateral(r)
  })

  it('pedido misto (1 item bom + 1 com zero): recusa o pedido INTEIRO, nao entrega o item bom sozinho', async () => {
    const r = await enviar(
      pedido([ITEM_BOM, { produtoSlug: 'squeeze-300ml', nome: 'Squeeze 300ml', quantidade: 0 }]),
    )
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual(RECUSA)
    esperarSemEfeitoColateral(r)
  })

  it('pedido misto com o item invalido primeiro tambem recusa', async () => {
    const r = await enviar(
      pedido([{ produtoSlug: 'squeeze-300ml', nome: 'Squeeze 300ml', quantidade: 0 }, ITEM_BOM]),
    )
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual(RECUSA)
    esperarSemEfeitoColateral(r)
  })

  it('o formato que o site antigo manda ({ q: 0 } numa faixa sem quantidade) e recusado', async () => {
    // A /orcamento monta uma linha com quantidade 0 quando o cliente nao preenche
    // nenhuma faixa do produto. E esse o pedido que morria no n8n.
    const r = await enviar(
      pedido([
        {
          produtoSlug: 'cantil-110',
          nome: 'Cantil 110',
          cor: 'Garrafa preto - Tampa creme',
          corBase: 'Preto',
          corAcessorio: 'Creme',
          quantidade: 0,
          coresImpressao: 0,
          cromia: false,
          codigoSite: 'BB-110',
        },
      ]),
    )
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual(RECUSA)
    esperarSemEfeitoColateral(r)
  })
})

describe('POST /api/orcamento: pedido valido segue igual', () => {
  it('pedido todo valido: 200 { ok, requisicaoId }, entrega ao n8n e grava o log', async () => {
    const r = await enviar(
      pedido([ITEM_BOM, { produtoSlug: 'squeeze-300ml', nome: 'Squeeze 300ml', quantidade: 1000 }]),
    )
    expect(r.res.status).toBe(200)
    expect(r.corpoResposta.ok).toBe(true)
    expect(typeof r.corpoResposta.requisicaoId).toBe('string')
    expect(Object.keys(r.corpoResposta).sort()).toEqual(['ok', 'requisicaoId'])

    expect(fetchFalso).toHaveBeenCalledTimes(1)
    expect(fetchFalso.mock.calls[0]?.[0]).toBe(WEBHOOK_FALSO)
    expect(itensEntregues().map((i) => i.quantidade)).toEqual([200, 1000])

    expect(r.create).toHaveBeenCalledTimes(1)
    const log = r.create.mock.calls[0]?.[0] as { collection: string; data: Record<string, unknown> }
    expect(log.collection).toBe('logs-entrega')
    expect(log.data.qtdItens).toBe(2)
    expect(log.data.totalUnidades).toBe(1200)
    expect(log.data.status).toBe('entregue')
  })

  it('ordem dos efeitos no pedido valido: cadastro, depois n8n, depois log', async () => {
    const r = await enviar(pedido([ITEM_BOM]))
    expect(r.res.status).toBe(200)
    const ordemFind = r.find.mock.invocationCallOrder[0]
    const ordemN8n = fetchFalso.mock.invocationCallOrder[0]
    const ordemLog = r.create.mock.invocationCallOrder[0]
    expect(ordemFind).toBeLessThan(ordemN8n)
    expect(ordemN8n).toBeLessThan(ordemLog)
  })

  it('decimal positiva continua valendo pela parte inteira (12.7 entrega 12)', async () => {
    const r = await enviar(pedido([{ ...ITEM_BOM, quantidade: 12.7 }]))
    expect(r.res.status).toBe(200)
    expect(itensEntregues().map((i) => i.quantidade)).toEqual([12])
  })

  it('quantidade em string numerica continua aceita (mesma conversao de antes)', async () => {
    const r = await enviar(pedido([{ ...ITEM_BOM, quantidade: '300' }]))
    expect(r.res.status).toBe(200)
    expect(itensEntregues().map((i) => i.quantidade)).toEqual([300])
  })

  it('quantidade 1 (limite inferior) e aceita', async () => {
    const r = await enviar(pedido([{ ...ITEM_BOM, quantidade: 1 }]))
    expect(r.res.status).toBe(200)
    expect(itensEntregues().map((i) => i.quantidade)).toEqual([1])
  })
})

describe('POST /api/orcamento: regressao do resto do contrato', () => {
  it('honeypot preenchido continua respondendo 200 sem entregar, mesmo com quantidade 0', async () => {
    const r = await enviar(pedido([{ ...ITEM_BOM, quantidade: 0 }], { website: 'http://spam.exemplo' }))
    expect(r.res.status).toBe(200)
    expect(r.corpoResposta).toEqual({ ok: true })
    esperarSemEfeitoColateral(r)
  })

  it('campo do solicitante faltando continua vindo antes, com a mensagem e os campos de sempre', async () => {
    const r = await enviar({
      solicitante: { ...SOLICITANTE, nome: '' },
      itens: [{ ...ITEM_BOM, quantidade: 0 }],
      consentimento: true,
    })
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual({ ok: false, erro: 'Dados invalidos.', campos: ['nome'] })
    esperarSemEfeitoColateral(r)
  })

  it('pedido sem item nenhum continua 400 Dados invalidos', async () => {
    const r = await enviar(pedido([]))
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual({ ok: false, erro: 'Dados invalidos.', campos: ['itens'] })
    esperarSemEfeitoColateral(r)
  })

  it('pedido so com item sem nome continua 400 Dados invalidos', async () => {
    const r = await enviar(pedido([{ produtoSlug: 'x', quantidade: 100 }]))
    expect(r.res.status).toBe(400)
    expect(r.corpoResposta).toEqual({ ok: false, erro: 'Dados invalidos.', campos: ['itens'] })
    esperarSemEfeitoColateral(r)
  })

  it('item sem nome continua descartado como antes (nao vira item do pedido)', async () => {
    // Comportamento antigo, mantido: item sem nome nunca foi repassado ao n8n. A
    // regra nova de quantidade vale pros itens que de fato entram no pedido.
    const r = await enviar(pedido([ITEM_BOM, { produtoSlug: 'sem-nome', quantidade: 0 }]))
    expect(r.res.status).toBe(200)
    expect(itensEntregues()).toHaveLength(1)
    expect(itensEntregues()[0]?.nome).toBe('Caneca 325ml')
  })
})
