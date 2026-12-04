import type { CollectionConfig } from 'payload'

import { DEFAULT_PANEL_ROLE, isAdmin, isAdminField, isAdminOrSelf, isPanelAdmin } from '../access/byRole'

// Usuarios do painel. Cada um entra com o proprio
// e-mail e senha. O campo `role` (item J) define o nivel de acesso: admin,
// editor (marketing) ou visualizador. Ver src/access/byRole.ts.
export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    group: 'Sistema',
    description: 'Contas do painel e seus níveis de acesso.',
    hidden: ({ user }) => !isPanelAdmin(user),
    components: { views: {
      list: { Component: '/admin/users/UserListView' },
      edit: { root: { Component: '/admin/users/UserEditView' } },
    } },
  },
  auth: true,
  // Gestao de contas e so do admin. Quem nao e admin enxerga/edita apenas a
  // propria conta (ex.: trocar a propria senha), e nunca cria nem remove contas.
  // NAO usamos `access.admin` aqui: nesta colecao de auth ele controla o acesso
  // ao painel inteiro, e trancaria editor/visualizador pra fora do /admin.
  access: {
    read: isAdminOrSelf,
    create: isAdmin,
    update: isAdminOrSelf,
    delete: ({ id, req: { user } }) => {
      if (!user || !isPanelAdmin(user)) return false
      return id == null ? { id: { not_equals: user.id } } : String(id) !== String(user.id)
    },
  },
  hooks: {
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (operation !== 'create' || !data || req.user || data.role === 'admin') return data
        // O cadastro inicial do Payload usa a Local API sem usuario autenticado.
        const { totalDocs } = await req.payload.count({ collection: 'users', req })
        return totalDocs === 0 ? { ...data, role: 'admin' } : data
      },
    ],
  },
  fields: [
    // Email e senha ja vem do auth.
    {
      name: 'role',
      type: 'select',
      label: 'Nivel de acesso',
      required: true,
      defaultValue: DEFAULT_PANEL_ROLE,
      access: {
        create: isAdminField,
        update: ({ id, doc, req: { user } }) => (
          Boolean(user && isPanelAdmin(user) && String(id ?? doc?.id) !== String(user.id))
        ),
      },
      options: [
        { label: 'Administrador (acesso total)', value: 'admin' },
        { label: 'Editor (marketing): cria e edita conteudo', value: 'editor' },
        { label: 'Visualizador: so consulta', value: 'visualizador' },
      ],
      admin: {
        description:
          'Admin faz tudo. Editor cria e edita conteudo (nao mexe em usuarios nem remove). Visualizador so consulta.',
      },
    },
  ],
}
