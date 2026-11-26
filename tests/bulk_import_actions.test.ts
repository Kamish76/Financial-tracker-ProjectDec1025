import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { User } from '@supabase/supabase-js'
import * as guards from '@/lib/auth/guards'
import * as supabaseServer from '@/lib/supabase/server'
import * as categories from '@/lib/categories'
import * as walletAccounts from '@/lib/wallet-accounts'
import * as walletServer from '@/lib/wallet-server'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '@/lib/category-constants'
import {
  commitBulkTransactions,
  fetchBulkImportContext,
} from '@/app/(authenticated)/organizations/[id]/bulk-import/actions'

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))

describe('Bulk Import Server Actions', () => {
  const orgId = 'org-1'
  const userId = 'user-admin-1'
  const otherUserId = 'user-member-2'

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: userId } as User,
      membership: { organizationId: orgId, userId, role: 'admin', isActive: true },
    })
    vi.spyOn(categories, 'getOrganizationCategoriesByType').mockResolvedValue({
      income: [],
      expense: [],
    })
    vi.spyOn(walletAccounts, 'getUserMirrorableWalletAccounts').mockResolvedValue(null)
    vi.spyOn(walletServer, 'getUserWalletId').mockResolvedValue('wallet-org-1')
  })

  it('rejects non-admin members and personal wallet organizations', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValueOnce({
      ok: false,
      error: 'Only organization owners and admins can use bulk import',
    })
    const forbidden = await fetchBulkImportContext(orgId)
    expect(forbidden).toEqual({
      error: 'Only organization owners and admins can use bulk import',
      code: 'FORBIDDEN',
    })

    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: orgId,
                name: 'My Wallet',
                description: '[wallet] Personal Wallet',
                currency: 'PHP',
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const walletRes = await fetchBulkImportContext(orgId)
    expect(walletRes).toEqual({
      error: 'Bulk import is only available for organizations',
      code: 'WALLET_NOT_SUPPORTED',
    })
  })

  it('falls back to DEFAULT_INCOME_CATEGORIES and DEFAULT_EXPENSE_CATEGORIES when org has no saved categories', async () => {
    vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
      return {
        from: (table: string) => {
          const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            in: () => builder,
            not: () => builder,
            order: () => builder,
            limit: () => builder,
            maybeSingle: async () => ({
              data: { id: orgId, name: 'Shop Biz', description: null, currency: 'PHP' },
              error: null,
            }),
            then: (resolve: (v: unknown) => unknown) => {
              if (table === 'category_keyword_rules') return resolve({ data: [], error: null })
              if (table === 'transactions') return resolve({ data: [], error: null })
              return resolve({ data: [], error: null })
            },
          }
          return builder
        },
      } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
    })

    const ctx = await fetchBulkImportContext(orgId)
    expect('error' in ctx).toBe(false)
    if (!('error' in ctx)) {
      expect(ctx.categories.income).toEqual(DEFAULT_INCOME_CATEGORIES)
      expect(ctx.categories.expense).toEqual(DEFAULT_EXPENSE_CATEGORIES)
    }
  })

  it('deduplicates getOrCreateCategory calls across batch items sharing a category', async () => {
    const catSpy = vi.spyOn(categories, 'getOrCreateCategory').mockResolvedValue('cat-pkg')
    const insertedPayloads: unknown[] = []

    vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
      return {
        from: (table: string) => {
          const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            in: () => builder,
            maybeSingle: async () => {
              if (table === 'organizations') {
                return { data: { description: null }, error: null }
              }
              return { data: null, error: null }
            },
            insert: (rows: unknown[]) => {
              insertedPayloads.push(...rows)
              return {
                select: async () => ({
                  data: rows.map((_, idx) => ({
                    id: `tx-${idx + 1}`,
                    type: 'expense_business',
                    amount: 100,
                    description: `Item ${idx + 1}`,
                    occurred_at: '2026-11-20T04:00:00.000Z',
                  })),
                  error: null,
                }),
              }
            },
          }
          return builder
        },
      } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
    })

    const res = await commitBulkTransactions({
      organizationId: orgId,
      items: [
        {
          description: 'Thermal Paper',
          amount: 100,
          category: 'Packaging',
          occurredAt: '2026-11-20T12:00:00.000Z',
          txType: 'expense_business',
        },
        {
          description: 'Bubble Wrap',
          amount: 200,
          category: 'packaging',
          occurredAt: '2026-11-20T12:00:00.000Z',
          txType: 'expense_business',
        },
      ],
    })

    expect(res).toEqual({
      success: true,
      insertedCount: 2,
      mirroredCount: 0,
      replacedOriginal: false,
    })
    expect(catSpy).toHaveBeenCalledTimes(1)
    expect(insertedPayloads).toHaveLength(2)
  })

  it('rolls back newly inserted org transactions when mirrored wallet transfer batch insert fails', async () => {
    vi.spyOn(categories, 'getOrCreateCategory').mockResolvedValue('cat-pkg')
    const deletedInIds: unknown[] = []
    let insertCall = 0

    vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
      return {
        from: (table: string) => {
          const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            maybeSingle: async () => {
              if (table === 'organizations') {
                return { data: { id: orgId, name: 'Shop Biz', description: null }, error: null }
              }
              return { data: null, error: null }
            },
            then: (resolve: (v: unknown) => unknown) => {
              if (table === 'wallet_accounts') {
                return resolve({
                  data: [
                    { id: 'acc-linked', name: 'Shop Biz', is_active: true, linked_org_id: orgId },
                    { id: 'acc-gcash', name: 'GCash', is_active: true, linked_org_id: null },
                  ],
                  error: null,
                })
              }
              return resolve({ data: [], error: null })
            },
            insert: () => {
              insertCall += 1
              if (insertCall === 1) {
                return {
                  select: async () => ({
                    data: [
                      {
                        id: 'new-tx-1',
                        type: 'expense_business',
                        amount: 150,
                        description: 'Waybill',
                        occurred_at: '2026-11-20T04:00:00.000Z',
                      },
                    ],
                    error: null,
                  }),
                }
              }
              return Promise.resolve({ data: null, error: { message: 'Mirror insert failed' } })
            },
            delete: () => ({
              in: (_col: string, ids: unknown[]) => {
                deletedInIds.push(...ids)
                return Promise.resolve({ error: null })
              },
            }),
          }
          return builder
        },
      } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
    })

    const res = await commitBulkTransactions({
      organizationId: orgId,
      mirrorWalletAccountId: 'acc-gcash',
      items: [
        {
          description: 'Waybill',
          amount: 150,
          category: 'Packaging',
          occurredAt: '2026-11-20T12:00:00.000Z',
          txType: 'expense_business',
        },
      ],
    })

    expect(res).toEqual({ error: 'Unable to create mirrored wallet transfers' })
    expect(deletedInIds).toEqual(['new-tx-1'])
  })

  it('preserves original funder in split mode, blocks mirroring others txs, and rolls back if original was already deleted', async () => {
    vi.spyOn(categories, 'getOrCreateCategory').mockResolvedValue('cat-pkg')
    const insertedRowsSpy: Array<Record<string, unknown>> = []
    const rolledBackIds: unknown[] = []

    vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
      return {
        from: (table: string) => {
          const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            maybeSingle: async () => {
              if (table === 'organizations') {
                return { data: { description: null }, error: null }
              }
              if (table === 'transactions') {
                return {
                  data: {
                    id: 'orig-tx-1',
                    organization_id: orgId,
                    is_initial: false,
                    type: 'expense_personal',
                    funded_by_user_id: otherUserId,
                  },
                  error: null,
                }
              }
              return { data: null, error: null }
            },
            then: (resolve: (v: unknown) => unknown) => resolve({ count: 0, data: [], error: null }),
            insert: (rows: Array<Record<string, unknown>>) => {
              insertedRowsSpy.push(...rows)
              return {
                select: async () => ({
                  data: [
                    {
                      id: 'split-new-1',
                      type: 'expense_personal',
                      amount: 500,
                      description: 'Part 1',
                      occurred_at: '2026-11-20T04:00:00.000Z',
                    },
                  ],
                  error: null,
                }),
              }
            },
            delete: () => ({
              eq: () => ({
                eq: () => ({
                  select: async () => ({ data: [], error: null }), // 0 rows deleted -> concurrent race!
                }),
              }),
              in: (_col: string, ids: unknown[]) => {
                rolledBackIds.push(...ids)
                return Promise.resolve({ error: null })
              },
            }),
          }
          return builder
        },
      } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
    })

    // 1. Rejects mirroring another member's transaction
    const mirrorBlocked = await commitBulkTransactions({
      organizationId: orgId,
      replaceTransactionId: 'orig-tx-1',
      mirrorWalletAccountId: 'acc-gcash',
      items: [
        {
          description: 'Part 1',
          amount: 500,
          occurredAt: '2026-11-20T12:00:00.000Z',
          txType: 'expense_business',
        },
      ],
    })
    expect(mirrorBlocked).toEqual({
      error: 'You can only mirror transactions held or paid by yourself to your personal wallet',
    })

    // 2. Preserves funded_by_user_id and rolls back when 0 rows deleted
    const raceRes = await commitBulkTransactions({
      organizationId: orgId,
      replaceTransactionId: 'orig-tx-1',
      items: [
        {
          description: 'Part 1',
          amount: 500,
          occurredAt: '2026-11-20T12:00:00.000Z',
          txType: 'expense_personal',
        },
      ],
    })
    expect(insertedRowsSpy[0]?.funded_by_user_id).toBe(otherUserId)
    expect(raceRes).toEqual({
      error: 'Original transaction was already deleted or replaced. No changes were kept.',
    })
    expect(rolledBackIds).toEqual(['split-new-1'])
  })

  it('supports per-row mirrorWalletAccountId (different wallet accounts and org-only rows in one batch)', async () => {
    vi.spyOn(categories, 'getOrCreateCategory').mockResolvedValue('cat-pkg')
    const insertedMirrorPayloads: Array<Record<string, unknown>> = []
    let insertCall = 0

    vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
      return {
        from: (table: string) => {
          const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            maybeSingle: async () => {
              if (table === 'organizations') {
                return { data: { id: orgId, name: 'KYUBI', description: null }, error: null }
              }
              return { data: null, error: null }
            },
            then: (resolve: (v: unknown) => unknown) => {
              if (table === 'wallet_accounts') {
                return resolve({
                  data: [
                    { id: 'acc-linked', name: 'KYUBI', is_active: true, linked_org_id: orgId },
                    { id: 'acc-shopee', name: 'Utang ha shopee', is_active: true, linked_org_id: null },
                    { id: 'acc-gcash', name: 'Gcash', is_active: true, linked_org_id: null },
                  ],
                  error: null,
                })
              }
              return resolve({ data: [], error: null })
            },
            insert: (rows: Array<Record<string, unknown>>) => {
              insertCall += 1
              if (insertCall === 1) {
                return {
                  select: async () => ({
                    data: rows.map((r, idx) => ({
                      id: `org-tx-${idx + 1}`,
                      type: r.type,
                      amount: r.amount,
                      description: r.description,
                      occurred_at: r.occurred_at,
                    })),
                    error: null,
                  }),
                }
              }
              insertedMirrorPayloads.push(...rows)
              return Promise.resolve({ error: null })
            },
          }
          return builder
        },
      } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
    })

    const res = await commitBulkTransactions({
      organizationId: orgId,
      items: [
        {
          description: 'PETG Filament',
          amount: 718.43,
          category: 'Filament',
          occurredAt: '2026-11-27T12:00:00.000Z',
          txType: 'expense_business',
          mirrorWalletAccountId: 'acc-shopee',
        },
        {
          description: 'Keychains',
          amount: 438.32,
          category: 'Materials',
          occurredAt: '2026-11-27T12:00:00.000Z',
          txType: 'expense_business',
          mirrorWalletAccountId: 'acc-gcash',
        },
        {
          description: 'Org Cash Item',
          amount: 100,
          category: 'Materials',
          occurredAt: '2026-11-27T12:00:00.000Z',
          txType: 'expense_business',
          mirrorWalletAccountId: null,
        },
      ],
    })

    expect(res).toEqual({
      success: true,
      insertedCount: 3,
      mirroredCount: 2,
      replacedOriginal: false,
    })
    expect(insertedMirrorPayloads).toHaveLength(2)
    expect(insertedMirrorPayloads[0]).toMatchObject({
      account_id: 'acc-shopee',
      transfer_to_account_id: 'acc-linked',
      mirrored_from_tx_id: 'org-tx-1',
    })
    expect(insertedMirrorPayloads[1]).toMatchObject({
      account_id: 'acc-gcash',
      transfer_to_account_id: 'acc-linked',
      mirrored_from_tx_id: 'org-tx-2',
    })
  })
})
