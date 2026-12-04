import { describe, expect, it } from 'vitest'
import { hasRole, isAdmin, isAdminField, isAdminOrSelf, isEditorOrAdmin, isLoggedIn, roleOf } from '../../src/access/byRole'
import { Users } from '../../src/collections/Users'

const call = (fn: (args: never) => unknown, user: unknown, id?: number | string) =>
  fn({ id, req: { user } } as never)

const admin = { id: 1, collection: 'users', role: 'admin' }
const editor = { id: 2, collection: 'users', role: 'editor' }
const visualizador = { id: 3, collection: 'users', role: 'visualizador' }
const legado = { id: 4, collection: 'users' }
const revendedor = { id: 9, collection: 'revendedores' }

describe('roleOf', () => {
  it('usa o perfil de consulta quando o papel é ausente ou desconhecido', () => {
    expect(roleOf(admin)).toBe('admin')
    expect(roleOf(editor)).toBe('editor')
    expect(roleOf(visualizador)).toBe('visualizador')
    expect(roleOf(legado)).toBe('visualizador')
    expect(roleOf({ ...legado, role: null })).toBe('visualizador')
    expect(roleOf({ ...legado, role: 'desconhecido' })).toBe('visualizador')
  })
  it('só reconhece permissão de perfil para contas do painel', () => {
    expect(hasRole({ ...revendedor, role: 'admin' }, 'admin')).toBe(false)
    expect(hasRole(revendedor, 'visualizador')).toBe(false)
    expect(hasRole(null, 'visualizador')).toBe(false)
  })
})

describe('isEditorOrAdmin (create/update de conteudo)', () => {
  it('libera admin e editor do painel', () => {
    expect(call(isEditorOrAdmin, admin)).toBe(true)
    expect(call(isEditorOrAdmin, editor)).toBe(true)
  })
  it('bloqueia visualizador, perfil ausente, anônimo e revendedor', () => {
    expect(call(isEditorOrAdmin, legado)).toBe(false)
    expect(call(isEditorOrAdmin, visualizador)).toBe(false)
    expect(call(isEditorOrAdmin, null)).toBe(false)
    expect(call(isEditorOrAdmin, revendedor)).toBe(false)
  })
})

describe('isAdmin (delete e areas sensiveis, inclusive create/delete de Users)', () => {
  it('libera apenas admin explícito do painel', () => {
    expect(call(isAdmin, admin)).toBe(true)
    expect(call(isAdmin, legado)).toBe(false)
  })
  it('bloqueia editor, visualizador, anonimo e revendedor (escalonamento fechado)', () => {
    expect(call(isAdmin, editor)).toBe(false)
    expect(call(isAdmin, visualizador)).toBe(false)
    expect(call(isAdmin, null)).toBe(false)
    expect(call(isAdmin, revendedor)).toBe(false)
  })
})

describe('isAdminOrSelf (read/update de Users)', () => {
  it('admin do painel ve tudo; outro usuario do painel so o proprio registro', () => {
    expect(call(isAdminOrSelf, admin)).toBe(true)
    expect(call(isAdminOrSelf, legado)).toEqual({ id: { equals: legado.id } })
    expect(call(isAdminOrSelf, editor)).toEqual({ id: { equals: editor.id } })
    expect(call(isAdminOrSelf, visualizador)).toEqual({ id: { equals: visualizador.id } })
  })
  it('nega anonimo e revendedor (revendedor nao le/edita Users)', () => {
    expect(call(isAdminOrSelf, null)).toBe(false)
    expect(call(isAdminOrSelf, revendedor)).toBe(false)
  })
})

describe('isAdminField (ex.: campo role de Users)', () => {
  it('so admin do painel; bloqueia editor, visualizador e revendedor', () => {
    expect(call(isAdminField, admin)).toBe(true)
    expect(call(isAdminField, legado)).toBe(false)
    expect(call(isAdminField, editor)).toBe(false)
    expect(call(isAdminField, visualizador)).toBe(false)
    expect(call(isAdminField, revendedor)).toBe(false)
  })
})

describe('gestão de contas do painel', () => {
  const access = Users.access!
  const roleField = Users.fields.find(field => field.type === 'select' && field.name === 'role')
  if (roleField?.type !== 'select') throw new Error('Campo role ausente em Users')

  it('permite criar contas apenas ao admin e usa Visualizador por padrão', () => {
    expect(roleField.defaultValue).toBe('visualizador')
    expect(call(access.create!, admin)).toBe(true)
    for (const user of [editor, visualizador, legado, revendedor, null]) {
      expect(call(access.create!, user)).toBe(false)
    }
  })

  it('autoriza excluir outras contas apenas ao admin e exclui sua própria conta do filtro em lote', () => {
    expect(call(access.delete!, admin, editor.id)).toBe(true)
    expect(call(access.delete!, admin, String(admin.id))).toBe(false)
    expect(call(access.delete!, admin)).toEqual({ id: { not_equals: admin.id } })
    for (const user of [editor, visualizador, legado, revendedor, null]) {
      expect(call(access.delete!, user, admin.id)).toBe(false)
    }
  })

  it('permite alterar o perfil de outra conta apenas ao admin', () => {
    expect(call(roleField.access!.update!, admin, editor.id)).toBe(true)
    expect(call(roleField.access!.update!, admin, String(admin.id))).toBe(false)
    expect(call(roleField.access!.update!, editor, editor.id)).toBe(false)
  })
})

describe('isLoggedIn (so exige autenticacao, qualquer colecao)', () => {
  it('aceita qualquer autenticado e nega anonimo', () => {
    expect(call(isLoggedIn, visualizador)).toBe(true)
    expect(call(isLoggedIn, revendedor)).toBe(true)
    expect(call(isLoggedIn, null)).toBe(false)
  })
})
