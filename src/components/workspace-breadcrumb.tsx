'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight } from 'lucide-react'

export type HeaderWorkspace = {
  id: string
  name: string
  isWallet: boolean
}

const SUBPAGE_LABELS: Record<string, string> = {
  records: 'Records',
  accounts: 'Sub Accounts',
  members: 'Members',
  'bulk-import': 'Bulk Import',
  settings: 'Settings',
}

export function WorkspaceBreadcrumb({ workspaces }: { workspaces: HeaderWorkspace[] }) {
  const pathname = usePathname()

  const match = pathname.match(/^\/organizations\/([^/]+)(?:\/([^/]+))?/)
  const orgId = match?.[1]
  const subpage = match?.[2]

  const workspace =
    orgId && orgId !== 'create' && orgId !== 'join'
      ? workspaces.find((w) => w.id === orgId)
      : undefined

  return (
    <nav aria-label="Workspace breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
      <Link
        href="/organizations"
        className="font-semibold text-foreground hover:opacity-80 transition-opacity shrink-0"
      >
        OrgFinance
      </Link>

      {workspace && (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          <Link
            href={`/organizations/${workspace.id}`}
            className="font-medium text-foreground hover:underline truncate max-w-[160px] sm:max-w-[240px]"
          >
            {workspace.name}
          </Link>
          <span
            className={`hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium shrink-0 ${
              workspace.isWallet
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {workspace.isWallet ? 'Wallet' : 'Org'}
          </span>
          {subpage && SUBPAGE_LABELS[subpage] && (
            <>
              <ChevronRight
                className="h-3.5 w-3.5 text-muted-foreground shrink-0 hidden md:inline"
                aria-hidden="true"
              />
              <span className="text-muted-foreground truncate hidden md:inline">
                {SUBPAGE_LABELS[subpage]}
              </span>
            </>
          )}
        </>
      )}

      {!workspace && pathname === '/profile' && (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          <span className="text-muted-foreground">Profile</span>
        </>
      )}
    </nav>
  )
}
