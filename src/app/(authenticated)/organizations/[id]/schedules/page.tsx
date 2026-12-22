import Link from 'next/link'
import { redirect } from 'next/navigation'

import { requireOrgMembership } from '@/lib/auth/guards'
import { getOrganizationCategoriesByType } from '@/lib/categories'
import { createAdminClient } from '@/lib/supabase/server'
import { isWalletOrganization } from '@/lib/wallet'
import { getAccountsWithBalances } from '@/lib/wallet-accounts'
import {
  getWalletMonthlySpendingAverage,
  getWalletSchedulesData,
  syncDueWalletSchedules,
} from '@/lib/wallet-schedules'
import { SchedulesClient } from './schedules-client'

type PageProps = {
  params: Promise<{ id: string }>
}

export default async function WalletSchedulesPage({ params }: PageProps) {
  const { id } = await params
  const adminClient = createAdminClient()

  const [{ membership }, { data: organization }] = await Promise.all([
    requireOrgMembership(id),
    adminClient
      .from('organizations')
      .select('id, name, description, currency')
      .eq('id', id)
      .maybeSingle(),
  ])

  if (!organization || !isWalletOrganization(organization.description)) {
    redirect(`/organizations/${id}`)
  }

  const canManage = membership?.role === 'owner' || membership?.role === 'admin'

  // Process any due schedules before reading
  await syncDueWalletSchedules(id)

  const [schedulesData, accounts, categoriesRes] = await Promise.all([
    getWalletSchedulesData(id),
    getAccountsWithBalances(id, false),
    getOrganizationCategoriesByType(id).catch(() => ({ income: [], expense: [] })),
  ])

  const monthlyBaseline = schedulesData.schemaReady
    ? await getWalletMonthlySpendingAverage(id, schedulesData.schedules)
    : null

  const manualAccounts = accounts
    .filter((a) => !a.linked_org_id)
    .map((a) => ({ id: a.id, name: a.name }))

  const categories = {
    income: categoriesRes.income.map((c) => c.display_name || c.normalized_name),
    expense: categoriesRes.expense.map((c) => c.display_name || c.normalized_name),
  }

  return (
    <div className="flex flex-col gap-6 pb-16">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link href={`/organizations/${id}`} className="hover:text-foreground">
            Personal Wallet
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium">Scheduled Income &amp; Bills</span>
        </div>
        <h1 className="text-3xl font-semibold text-foreground">Scheduled Income &amp; Bills</h1>
        <p className="text-muted-foreground max-w-2xl">
          Automatically post recurring income and fixed subscriptions, or get prompted for variable bills like electricity and water when they&apos;re due.
        </p>
      </div>

      <SchedulesClient
        organizationId={id}
        currency={organization.currency ?? undefined}
        canManage={canManage}
        schemaReady={schedulesData.schemaReady}
        initialSchedules={schedulesData.schedules}
        initialPendingRuns={schedulesData.pendingRuns}
        initialRecentRuns={schedulesData.recentRuns}
        monthlyBaseline={monthlyBaseline}
        accounts={manualAccounts}
        categories={categories}
      />
    </div>
  )
}
