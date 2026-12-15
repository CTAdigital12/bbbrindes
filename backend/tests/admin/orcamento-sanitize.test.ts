import { describe, it, expect } from 'vitest'

import { sanitizarItemLead } from '../../src/endpoints/orcamento'

// Garante que a sanitizacao do item do orcamento (whitelist do backend) preserva
// os labels separados `corBase` (garrafa) e `corAcessorio` (tampa) alem do `cor`
// combinado, pra o n8n casar garrafa x tampa; e que descarta qualquer campo extra
// do carrinho que nao esta na whitelist.
describe('sanitizarItemLead', () => {
  it('preserva corBase e corAcessorio quando o item os tem (composto)', () => {
    const out = sanitizarItemLead({
      produtoSlug: 'cantil-110',
      nome: 'Cantil 110',
      cor: 'Garrafa preto - Tampa creme',
      corBase: 'Preto',
      corAcessorio: 'Creme',
      quantidade: 500,
    })
    expect(out.cor).toBe('Garrafa preto - Tampa creme')
    expect(out.corBase).toBe('Preto')
    expect(out.corAcessorio).toBe('Creme')
  })

  it('borda: item sem tampa mantem corBase e deixa corAcessorio undefined', () => {
    const out = sanitizarItemLead({
      produtoSlug: 'squeeze-300ml',
      nome: 'Squeeze 300ml',
      cor: 'Garrafa azul',
      corBase: 'Azul',
      quantidade: 1000,
    })
    expect(out.corBase).toBe('Azul')
    expect(out.corAcessorio).toBeUndefined()
  })

  it('regressao: produto simples sem corBase/corAcessorio continua mandando cor', () => {
    const out = sanitizarItemLead({
      produtoSlug: 'caneca-325',
      nome: 'Caneca 325ml',
      cor: 'Branco',
      quantidade: 200,
    })
    expect(out.cor).toBe('Branco')
    expect(out.corBase).toBeUndefined()
    expect(out.corAcessorio).toBeUndefined()
  })

  it('string vazia em corBase/corAcessorio vira undefined (igual ao cor)', () => {
    const out = sanitizarItemLead({
      produtoSlug: 'x',
      nome: 'X',
      corBase: '',
      corAcessorio: '   ',
      quantidade: 100,
    })
    expect(out.corBase).toBeUndefined()
    expect(out.corAcessorio).toBeUndefined()
  })

  it('descarta campos extras do carrinho (whitelist)', () => {
    const out = sanitizarItemLead({
      produtoSlug: 'cantil-110',
      nome: 'Cantil 110',
      corBase: 'Preto',
      corAcessorio: 'Creme',
      quantidade: 500,
      imagem: 'http://exemplo/foto.png',
      quantidadeMinima: 100,
      codigoSite: 'BB-123',
    })
    expect(out).not.toHaveProperty('imagem')
    expect(out).not.toHaveProperty('quantidadeMinima')
    expect(out).not.toHaveProperty('codigoSite')
    expect(Object.keys(out).sort()).toEqual(
      ['cor', 'corAcessorio', 'corBase', 'coresImpressao', 'cromia', 'nome', 'produtoSlug', 'quantidade'].sort(),
    )
  })
})
