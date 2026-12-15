import { describe, it, expect } from 'vitest'
import { derivarCombinacao, derivarCombinacoes } from '../../src/components/produto/combinacoes'
import { copyProduct, productBody } from '../../src/admin/friendly/product-data'
import type { Product } from '../../src/admin/friendly/model'

describe('derivarCombinacao (paleta BB)', () => {
  it('deriva codigoBase, codigoAcessorio e hex pelo nome da cor, sem tocar na imagem', () => {
    const out = derivarCombinacao({ corBase: 'Preto', corAcessorio: 'dourado', imagem: { id: 9 } })
    expect(out.codigoBase).toBe('02')
    expect(out.codigoAcessorio).toBe('14')
    expect(out.hex).toBe('#d4af37')
    expect(out.imagem).toEqual({ id: 9 })
  })
  it('omite hex quando a cor da tampa nao tem tom unico (ex. cromia digital)', () => {
    const out = derivarCombinacao({ corBase: 'preto', corAcessorio: 'cromia digital' })
    expect(out.codigoAcessorio).toBe('01')
    expect(out).not.toHaveProperty('hex')
  })
  it('omite codigo/hex quando a cor nao resolve na paleta (nunca quebra)', () => {
    const out = derivarCombinacao({ corBase: 'Cromado', corAcessorio: 'Cor inventada' })
    expect(out).not.toHaveProperty('codigoBase')
    expect(out).not.toHaveProperty('codigoAcessorio')
    expect(out).not.toHaveProperty('hex')
  })
  it('usa o codigo gravado da cor base do produto (cor especial fora da paleta estatica)', () => {
    const out = derivarCombinacao(
      { corBase: 'Verde Agua', corAcessorio: 'preto' },
      [{ nome: 'Verde Agua', codigo: '99' }],
    )
    expect(out.codigoBase).toBe('99')
    expect(out.codigoAcessorio).toBe('02')
  })
  it('derivarCombinacoes mapeia a lista inteira', () => {
    const out = derivarCombinacoes([{ corBase: 'preto', corAcessorio: 'branco' }])
    expect(out).toHaveLength(1)
    expect(out[0].codigoAcessorio).toBe('03')
  })
})

describe('productBody / copyProduct: combinacoes', () => {
  const original: Product = {
    id: 1, nome: 'Cantil', codigoSite: '500', slug: 'cantil', quantidadeMinima: 500,
    categorias: [{ id: 2, nome: 'Garrafas' }], canais: { site: true },
    cores: [{ id: 'b1', nome: 'Preto', codigo: '02' }],
    variacao: { acessorioRotulo: 'Tampa', acessorioNaoPreencher: false, coresAcessorio: [] },
  }
  it('grava so corBase/corAcessorio/imagem(id), descartando os campos derivados', () => {
    const edited: Product = {
      ...original,
      variacao: {
        ...original.variacao,
        combinacoes: [
          { id: 'c1', corBase: 'Preto', corAcessorio: 'dourado', imagem: { id: 9 }, codigoBase: '02', codigoAcessorio: '14', hex: '#d4af37' },
        ],
      },
    }
    expect(productBody(edited, original).variacao).toEqual({
      acessorioRotulo: 'Tampa',
      acessorioNaoPreencher: false,
      coresAcessorio: [],
      combinacoes: [{ id: 'c1', corBase: 'Preto', corAcessorio: 'dourado', imagem: 9 }],
    })
  })
  it('descarta combinacao incompleta (sem cor de garrafa ou de tampa)', () => {
    const edited: Product = {
      ...original,
      variacao: {
        ...original.variacao,
        combinacoes: [
          { corBase: 'Preto', corAcessorio: '', imagem: { id: 9 } },
          { corBase: 'Preto', corAcessorio: 'dourado', imagem: null },
        ],
      },
    }
    const body = productBody(edited, original) as { variacao: { combinacoes: unknown[] } }
    expect(body.variacao.combinacoes).toEqual([{ corBase: 'Preto', corAcessorio: 'dourado', imagem: null }])
  })
  it('duplicacao nao reutiliza os IDs das combinacoes', () => {
    const copy = copyProduct({
      ...original,
      variacao: { ...original.variacao, combinacoes: [{ id: 'c1', corBase: 'Preto', corAcessorio: 'dourado', imagem: { id: 9 } }] },
    })
    expect(copy.variacao?.combinacoes?.[0].id).toBeUndefined()
    expect(copy.variacao?.combinacoes?.[0].corAcessorio).toBe('dourado')
  })
})
