import type { Access, FieldAccess } from 'payload'

// Niveis de acesso do painel (item J da revisao do Plinio 10/11).
// - admin: acesso total (gerencia usuarios, publica e remove tudo).
// - editor: perfil marketing. Cria e edita conteudo, mas nao mexe em usuarios
//   nem remove registros.
// - visualizador: so consulta, nao salva nada.
//
export type Role = 'admin' | 'editor' | 'visualizador'
export const DEFAULT_PANEL_ROLE: Role = 'visualizador'

export function roleOf(user: unknown): Role {
  const role = (user as { role?: unknown } | null | undefined)?.role
  return role === 'admin' || role === 'editor' ? role : DEFAULT_PANEL_ROLE
}

export function hasRole(user: unknown, ...roles: Role[]): boolean {
  return isPanelUser(user) && roles.includes(roleOf(user))
}

// Pertence a colecao do painel (`users`)? req.user.collection existe no servidor
// (payload/auth) e distingue o usuario do painel do revendedor (e de qualquer
// outra colecao de auth futura).
export function isPanelUser(user: unknown): boolean {
  return (user as { collection?: unknown } | null | undefined)?.collection === 'users'
}

export function isPanelAdmin(user: unknown): boolean {
  return hasRole(user, 'admin')
}

// --- Acesso em nivel de colecao (read / create / update / delete) ---

// Qualquer usuario autenticado (de qualquer colecao de auth). NAO confere papel:
// use so onde "estar logado" basta, nunca como gate de admin/editor.
export const isLoggedIn: Access = ({ req }) => Boolean(req.user)

// Somente administradores do painel.
export const isAdmin: Access = ({ req }) => isPanelAdmin(req.user)

// Administrador ou editor (marketing) do painel: quem pode criar/editar conteudo.
export const isEditorOrAdmin: Access = ({ req }) => hasRole(req.user, 'admin', 'editor')

// Admin do painel enxerga/edita tudo; outro usuario do painel so o proprio
// registro (um editor/visualizador so mexe na propria conta). Principal de outra
// colecao: negado. Usado na colecao Users.
export const isAdminOrSelf: Access = ({ req }) => {
  const { user } = req
  if (!user || !isPanelUser(user)) return false
  if (isPanelAdmin(user)) return true
  return { id: { equals: user.id } }
}

export const isAdminField: FieldAccess = ({ req }) => isPanelAdmin(req.user)
