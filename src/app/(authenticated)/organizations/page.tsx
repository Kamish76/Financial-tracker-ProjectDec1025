import { createAdminClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/guards'
import Link from 'next/link'
import { Plus, Building2, Users, Crown, Shield, User, WalletCards } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { isWalletOrganization, stripWalletMarker } from '@/lib/wallet'
import { OrganizationLinkButton } from './organization-link-button'

export const dynamic = 'force-dynamic'

// Helper to get role badge
function RoleBadge({ role }: { role: string }) {
  const config = {
    owner: {
      icon: Crown,
      label: 'Owner',
      className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    },
    admin: {
      icon: Shield,
      label: 'Admin',
      className: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
    },
    member: {
      icon: User,
      label: 'Member',
      className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
  }[role] || {
    icon: User,
    label: role,
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  }

  const Icon = config.icon
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  )
}

export default async function OrganizationsPage() {
  const user = await requireUser()

  // Fetch user's organizations through organization_members
  // Using admin client to bypass RLS issues
  const adminClient = createAdminClient()
  
  const [membershipsResult, ownedOrgsResult] = await Promise.all([
    adminClient
      .from('organization_members')
      .select(`
        role,
        organization_id,
        organizations (
          id,
          name,
          description,
          created_at
        )
      `)
      .eq('user_id', user.id)
      .eq('is_active', true),
    adminClient
      .from('organizations')
      .select('id, name, description, created_at')
      .eq('owner_id', user.id),
  ])

  if (membershipsResult.error) {
    console.error('[ORGS_PAGE] Failed to fetch organizations:', membershipsResult.error.message)
  }

  const orgMap = new Map<
    string,
    {
      id: string
      name: string
      description: string | null
      created_at: string
      role: string
    }
  >()

  for (const m of membershipsResult.data || []) {
    const organizationData = Array.isArray(m.organizations)
      ? m.organizations[0]
      : m.organizations
    if (!organizationData) continue
    const org = organizationData as {
      id: string
      name: string
      description: string | null
      created_at: string
    }
    orgMap.set(org.id, {
      id: org.id,
      name: org.name,
      description: org.description,
      created_at: org.created_at,
      role: m.role,
    })
  }

  // Fallback for owners whose organization_members row is missing or inactive (Rule 1)
  for (const ownedOrg of ownedOrgsResult.data || []) {
    if (!orgMap.has(ownedOrg.id)) {
      orgMap.set(ownedOrg.id, {
        id: ownedOrg.id,
        name: ownedOrg.name,
        description: ownedOrg.description,
        created_at: ownedOrg.created_at,
        role: 'owner',
      })
    } else {
      const existing = orgMap.get(ownedOrg.id)!
      existing.role = 'owner'
    }
  }

  const orgIds = Array.from(orgMap.keys())

  let memberCounts: Record<string, number> = {}
  if (orgIds.length > 0) {
    const { data: allMembers } = await adminClient
      .from('organization_members')
      .select('organization_id')
      .in('organization_id', orgIds)
      .eq('is_active', true)

    memberCounts = (allMembers || []).reduce((acc, curr) => {
      acc[curr.organization_id] = (acc[curr.organization_id] || 0) + 1
      return acc
    }, {} as Record<string, number>)
  }

  const validOrganizations = Array.from(orgMap.values()).map((org) => ({
    ...org,
    member_count: Math.max(memberCounts[org.id] || 0, 1),
  }))

  const walletOrganizations = validOrganizations.filter((org) => isWalletOrganization(org.description))

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-8">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-semibold text-foreground">My Organizations</h1>
            <p className="text-muted-foreground mt-1">
              Manage your financial organizations and workspaces
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:gap-3 shrink-0">
            <Button variant="outline" asChild>
              <Link href="/organizations/join">
                <Plus className="mr-2 h-4 w-4" />
                Join Organization
              </Link>
            </Button>
            <Button asChild>
              <Link href="/organizations/create">
                <Plus className="mr-2 h-4 w-4" />
                Create Organization
              </Link>
            </Button>
            {walletOrganizations.length === 0 && (
              <Button variant="secondary" asChild>
                <Link href="/organizations/create?mode=wallet">
                  <Plus className="mr-2 h-4 w-4" />
                  Create Personal Wallet
                </Link>
              </Button>
            )}
          </div>
        </div>

        {validOrganizations.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16">
              <div className="rounded-full bg-muted p-6 mb-4">
                <Building2 className="h-12 w-12 text-muted-foreground" />
              </div>
              <CardTitle className="mb-2">No organizations yet</CardTitle>
              <CardDescription className="text-center max-w-md mb-6">
                You&apos;re not part of any organizations. Join an existing organization or create a new one to get started with tracking finances.
              </CardDescription>
              <div className="flex flex-wrap justify-center gap-3">
                <Button asChild>
                  <Link href="/organizations/join">
                    <Plus className="mr-2 h-4 w-4" />
                    Join Organization
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/organizations/create">
                    Create Organization
                  </Link>
                </Button>
                {walletOrganizations.length === 0 && (
                  <Button variant="secondary" asChild>
                    <Link href="/organizations/create?mode=wallet">
                      Create Personal Wallet
                    </Link>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {validOrganizations.map((org) => {
              const isWallet = isWalletOrganization(org.description)
              return (
                <Card key={org.id} className="flex flex-col h-full hover:shadow-md transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`rounded-lg p-2 shrink-0 text-white ${
                            isWallet
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-accent-strong'
                          }`}
                        >
                          {isWallet ? (
                            <WalletCards className="h-5 w-5 text-white" />
                          ) : (
                            <Building2 className="h-5 w-5 text-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-lg leading-snug break-words">
                              {org.name}
                            </CardTitle>
                            {isWallet && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                                Wallet
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <CardDescription className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {org.member_count} {org.member_count === 1 ? 'member' : 'members'}
                            </CardDescription>
                          </div>
                        </div>
                      </div>
                      <RoleBadge role={org.role} />
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col">
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {stripWalletMarker(org.description) || 'No description'}
                    </p>
                    <div className="mt-auto pt-4 flex items-center gap-2">
                      <OrganizationLinkButton orgId={org.id} />
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
