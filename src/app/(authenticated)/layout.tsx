import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/app-sidebar'
import { Separator } from '@/components/ui/separator'
import { requireUser } from '@/lib/auth/guards'
import { getUserWalletId } from '@/lib/wallet-server'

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
  const walletId = await getUserWalletId(user.id)

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar walletId={walletId} />
      <SidebarInset className="min-w-0">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <div className="flex items-center gap-2">
            <Link href="/organizations" className="text-sm font-semibold text-foreground hover:opacity-80 transition-opacity">
              OrgFinance
            </Link>
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4 md:p-6 min-w-0">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
