import React from 'react'
import type { ListViewServerProps } from 'payload'
import { DefaultListView } from '@payloadcms/ui'
import { redirect } from 'next/navigation'
import { isPanelAdmin } from '../../access/byRole'
import { ProductsListBoundary } from '../friendly/NativeProductViews'
import { nativeListProps } from '../friendly/native-product-props'
import { readUsers } from './users-server'
import { UserList } from './UserList'
// Lista amigavel de contas do painel. A propria conta nao pode ser removida.
export default async function UserListView(props: ListViewServerProps) {
  if (!props.user) redirect('/admin/login')
  if (!isPanelAdmin(props.user)) redirect('/admin/account')
  const users = await readUsers({ payload: props.payload, user: props.user })
  // A permissão de exclusão depende do ID do alvo. A linha omite a própria conta.
  const friendly = <UserList
    initial={users}
    canCreate={props.hasCreatePermission}
    canUpdate
    canDelete
    currentUserId={Number(props.user.id)}
  />
  return <ProductsListBoundary friendly={friendly} native={<DefaultListView {...nativeListProps(props)} />} />
}
