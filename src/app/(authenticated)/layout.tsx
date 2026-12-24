import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/app-sidebar'
import { WorkspaceBreadcrumb, type HeaderWorkspace } from '@/components/workspace-breadcrumb'
import { Separator } from '@/components/ui/separator'
import { requireUser } from '@/lib/auth/guards'
import { createAdminClient } from '@/lib/supabase/server'
import { isWalletOrganization } from '@/lib/wallet'
import { getUserWalletId } from '@/lib/wallet-server'
import { getUserWalletNotifications } from '@/lib/wallet-notifications'
import { NotificationBell } from '@/components/wallet/notification-bell'

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
}

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const cookieStore = await cookies()
  const defaultOpen = cookieStore.get('sidebar:state')?.value === 'true'

  const user = await requireUser()
  const adminClient = createAdminClient()

  const [walletId, ownedOrgsRes, memberOrgsRes, notificationsRes] = await Promise.all([
    getUserWalletId(user.id),
    adminClient.from('organizations').select('id, name, description').eq('owner_id', user.id),
    adminClient
      .from('organization_members')
      .select('organizations(id, name, description)')
      .eq('user_id', user.id)
      .eq('is_active', true),
    getUserWalletNotifications(20),
  ])

  const workspaceMap = new Map<string, HeaderWorkspace>()
  for (const org of ownedOrgsRes.data || []) {
    workspaceMap.set(org.id, {
      id: org.id,
      name: org.name,
      isWallet: isWalletOrganization(org.description),
    })
  }
  for (const row of memberOrgsRes.data || []) {
    const rel = row.organizations as
      | { id: string; name: string; description: string | null }
      | Array<{ id: string; name: string; description: string | null }>
      | null
    const org = Array.isArray(rel) ? rel[0] : rel
    if (org && !workspaceMap.has(org.id)) {
      workspaceMap.set(org.id, {
        id: org.id,
        name: org.name,
        isWallet: isWalletOrganization(org.description),
      })
    }
  }
  const workspaces = Array.from(workspaceMap.values())

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar walletId={walletId} />
      <SidebarInset className="min-w-0">
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4">
          <div className="flex items-center gap-2 min-w-0">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <WorkspaceBreadcrumb workspaces={workspaces} />
          </div>
          <NotificationBell
            initialNotifications={notificationsRes.notifications}
            initialUnreadCount={notificationsRes.unreadCount}
          />
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4 md:p-6 min-w-0">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
