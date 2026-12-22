import { Suspense } from 'react'
import Link from 'next/link'
import { ArrowLeftRight, Lock, ScrollText } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton, RecentActivitySkeleton } from '@/components/page-skeleton'
import { createAdminClient } from '@/lib/supabase/server'
import { requireOrgMembership } from '@/lib/auth/guards'
import { isWalletOrganization } from '@/lib/wallet'
import { CustomizableDashboard, type DashboardSection } from './customizable-dashboard'
import { WalletQuickActions } from './wallet-quick-actions'
import {
  MemberBalancesSection,
  OverviewStatsSection,
  PeriodSummarySection,
  QuickActionsButtonsSection,
  RecentActivitySection,
  WalletAlertsSection,
  WalletFabSection,
} from './dashboard-sections'

type PageProps = {
  params: Promise<{
    id: string
  }>
}

export default async function OrganizationFinancePage({ params }: PageProps) {
  const { id } = await params
  const adminClient = createAdminClient()

  const [{ membership: effectiveMembership }, { data: organization }] = await Promise.all([
    requireOrgMembership(id),
    adminClient
      .from('organizations')
      .select('id, name, description, currency')
      .eq('id', id)
      .maybeSingle(),
  ])

  const isWallet = isWalletOrganization(organization?.description)
  const canManage = effectiveMembership?.role === 'owner' || effectiveMembership?.role === 'admin'

  const topStatsNode = (
    <Suspense fallback={<CardSkeleton heightClass="h-32" />}>
      <OverviewStatsSection
        organizationId={id}
        isWallet={isWallet}
        currency={organization?.currency}
      />
    </Suspense>
  )

  const periodStatsNode = (
    <Suspense fallback={<CardSkeleton heightClass="h-56" />}>
      <PeriodSummarySection
        organizationId={id}
        isWallet={isWallet}
        currency={organization?.currency}
      />
    </Suspense>
  )

  const quickActionsNode = !isWallet ? (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Quick actions</CardTitle>
            <CardDescription>
              Record income, expenses, refunds, or bulk-import itemized bills.
            </CardDescription>
          </div>
          <div className="rounded-full bg-accent-strong text-white p-2">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {canManage ? (
          <Suspense
            fallback={
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="h-10 rounded-md bg-muted/50 animate-pulse" />
                <div className="h-10 rounded-md bg-muted/50 animate-pulse" />
                <div className="h-10 rounded-md bg-muted/50 animate-pulse" />
                <div className="h-10 rounded-md bg-muted/50 animate-pulse" />
              </div>
            }
          >
            <QuickActionsButtonsSection
              organizationId={id}
              organizationDescription={organization?.description}
              currency={organization?.currency}
            />
          </Suspense>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border/70 bg-muted/40 p-4">
            <div className="flex items-start gap-2.5 text-sm text-muted-foreground">
              <Lock className="h-4 w-4 shrink-0 mt-0.5" aria-hidden />
              <span>
                You have read-only access in this organization. Only owners and admins can record new transactions.
              </span>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0 self-start sm:self-auto gap-2">
              <Link href={`/organizations/${id}/records`}>
                <ScrollText className="h-4 w-4" />
                View records
              </Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  ) : null

  const secondarySectionNode = !isWallet ? (
    <Suspense fallback={<CardSkeleton heightClass="h-48" />}>
      <MemberBalancesSection organizationId={id} currency={organization?.currency} />
    </Suspense>
  ) : (
    <WalletQuickActions organizationId={id} canManage={canManage} />
  )

  const recentActivityNode = (
    <Suspense fallback={<RecentActivitySkeleton />}>
      <RecentActivitySection
        organizationId={id}
        isWallet={isWallet}
        currency={organization?.currency}
        canManage={canManage}
      />
    </Suspense>
  )

  const sections: DashboardSection[] = [
    { id: 'overview-stats', label: isWallet ? 'Wallet Balance' : 'Overview Stats', node: topStatsNode },
    { id: 'period-summary', label: 'Period Summary & Categories', node: periodStatsNode },
    ...(quickActionsNode
      ? [{ id: 'quick-actions', label: 'Quick Actions', node: quickActionsNode }]
      : []),
    {
      id: isWallet ? 'wallet-accounts' : 'member-balances',
      label: isWallet ? 'Quick Actions' : 'Member Balances',
      node: secondarySectionNode,
    },
    {
      id: 'recent-activity',
      label: isWallet ? 'Recent Wallet Activity' : 'Recent Activity',
      node: recentActivityNode,
    },
  ]

  return (
    <div className={`flex flex-col gap-6 ${isWallet ? 'pb-24' : ''}`}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Link href="/organizations" className="hover:text-foreground">
            Organizations
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium">{organization?.name ?? 'Organization'}</span>
          {isWallet && (
            <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              Wallet
            </span>
          )}
        </div>
        <h1 className="text-3xl font-semibold text-foreground">
          {isWallet ? 'Personal Wallet' : 'Finance hub'}
        </h1>
        <p className="text-muted-foreground max-w-2xl">
          {isWallet
            ? 'Track your personal accounts, transfers, and daily spending in one private workspace.'
            : 'Manage income, expenses, and member balances for this organization.'}
        </p>
      </div>

      {isWallet && (
        <Suspense fallback={null}>
          <WalletAlertsSection organizationId={id} currency={organization?.currency} />
        </Suspense>
      )}

      <CustomizableDashboard organizationId={id} sections={sections} />

      {isWallet && (
        <Suspense fallback={null}>
          <WalletFabSection organizationId={id} currency={organization?.currency} />
        </Suspense>
      )}
    </div>
  )
}
