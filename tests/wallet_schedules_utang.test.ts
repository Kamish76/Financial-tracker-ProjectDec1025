import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as guards from '@/lib/auth/guards'
import * as revalidation from '@/lib/revalidation'
import * as supabaseServer from '@/lib/supabase/server'
import {
  confirmVariableBillRun,
  saveWalletSchedule,
} from '@/lib/wallet-schedules'
import {
  computeAvgMonthlySpending,
  computeMonthlyScheduleBaseline,
  computeNextScheduleDate,
  computeUtangSummary,
  formatFrequencyLabel,
  parseIsoDate,
} from '@/lib/wallet-schedules-utils'
import { getPersonUtangHistory, recordUtangPayment } from '@/lib/wallet-utang'

describe('wallet schedules date stepping', () => {
  it('advances weekly and biweekly schedules by exact 7 and 14 days', () => {
    expect(computeNextScheduleDate('2026-01-10', 'weekly')).toBe('2026-01-17')
    expect(computeNextScheduleDate('2026-01-25', 'weekly')).toBe('2026-02-01')
    expect(computeNextScheduleDate('2026-01-10', 'biweekly')).toBe('2026-01-24')
    expect(computeNextScheduleDate('2026-02-20', 'biweekly')).toBe('2026-03-06')
  })

  it('clamps monthly day 31 to end of shorter months and February', () => {
    expect(computeNextScheduleDate('2026-01-31', 'monthly', 31)).toBe('2026-02-28')
    expect(computeNextScheduleDate('2026-02-28', 'monthly', 31)).toBe('2026-03-31')
    expect(computeNextScheduleDate('2028-01-31', 'monthly', 31)).toBe('2028-02-29')
    expect(computeNextScheduleDate('2026-03-31', 'monthly', 31)).toBe('2026-04-30')
  })

  it('alternates semi-monthly dates (15 & 30) cleanly across February and year rollover', () => {
    expect(computeNextScheduleDate('2026-01-15', 'semi_monthly', 15, 30)).toBe('2026-01-30')
    expect(computeNextScheduleDate('2026-01-30', 'semi_monthly', 15, 30)).toBe('2026-02-15')
    expect(computeNextScheduleDate('2026-02-15', 'semi_monthly', 15, 30)).toBe('2026-02-28')
    expect(computeNextScheduleDate('2026-02-28', 'semi_monthly', 15, 30)).toBe('2026-03-15')
    expect(computeNextScheduleDate('2026-12-30', 'semi_monthly', 15, 30)).toBe('2027-01-15')
  })

  it('handles yearly leap-day clamping safely', () => {
    expect(computeNextScheduleDate('2024-02-29', 'yearly', 29, null, 2)).toBe('2025-02-28')
    expect(computeNextScheduleDate('2027-02-28', 'yearly', 29, null, 2)).toBe('2028-02-29')
  })

  it('validates ISO dates strictly', () => {
    expect(parseIsoDate('2026-02-28')).toEqual({ year: 2026, month: 2, day: 28 })
    expect(parseIsoDate('2026-02-29')).toBeNull()
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 })
    expect(parseIsoDate('not-a-date')).toBeNull()
  })

  it('formats frequency labels cleanly', () => {
    expect(formatFrequencyLabel({ frequency: 'semi_monthly', day_of_month: 30, second_day_of_month: 15 })).toBe(
      'Semi-monthly (15 & 30)'
    )
    expect(formatFrequencyLabel({ frequency: 'monthly', day_of_month: 5 })).toBe('Monthly (Day 5)')
  })
})

describe('computeUtangSummary', () => {
  it('computes open lent, open borrowed, net position, and overdue counts while excluding settled records', () => {
    const summary = computeUtangSummary(
      [
        {
          direction: 'lent',
          principal_amount: 1000,
          paid_amount: 250,
          status: 'partial',
          due_date: '2026-12-20',
        },
        {
          direction: 'lent',
          principal_amount: 500,
          paid_amount: 500,
          status: 'settled',
          due_date: '2026-12-01',
        },
        {
          direction: 'borrowed',
          principal_amount: 400,
          paid_amount: 100,
          status: 'partial',
          due_date: '2026-12-30',
        },
        {
          direction: 'borrowed',
          principal_amount: 200,
          paid_amount: 0,
          status: 'open',
          due_date: null,
        },
      ],
      '2026-12-22'
    )

    expect(summary.totalOwedToMe).toBe(750)
    expect(summary.totalIOwe).toBe(500)
    expect(summary.netPosition).toBe(250)
    expect(summary.openLentCount).toBe(1)
    expect(summary.openBorrowedCount).toBe(2)
    expect(summary.overdueCount).toBe(1)
  })
})

describe('computeMonthlyScheduleBaseline & computeAvgMonthlySpending', () => {
  it('normalizes active schedules across frequencies and ignores paused schedules', () => {
    const stats = computeMonthlyScheduleBaseline([
      { kind: 'income', bill_mode: 'variable_prompt', amount: 10000, frequency: 'monthly', is_active: true },
      { kind: 'income', bill_mode: 'fixed_auto', amount: 2500, frequency: 'semi_monthly', is_active: true },
      { kind: 'income', bill_mode: 'fixed_auto', amount: 5000, frequency: 'monthly', is_active: false },
      { kind: 'bill', bill_mode: 'fixed_auto', amount: 1200, frequency: 'yearly', is_active: true },
      { kind: 'bill', bill_mode: 'fixed_auto', amount: 500, frequency: 'monthly', is_active: true },
      { kind: 'bill', bill_mode: 'variable_prompt', amount: 1500, frequency: 'monthly', is_active: true },
    ])

    expect(stats.minMonthlyEarn).toBe(15000)
    expect(stats.minMonthlyFixedBills).toBe(600)
    expect(stats.estMonthlyVariableBills).toBe(1500)
    expect(stats.minMonthlySpend).toBe(2100)
    expect(stats.activeIncomeCount).toBe(2)
    expect(stats.activeBillCount).toBe(3)
  })

  it('averages historical expenses by Manila month across active months', () => {
    const avg = computeAvgMonthlySpending([
      { amount: 2000, occurred_at: '2026-10-05T08:00:00Z' },
      { amount: 1000, occurred_at: '2026-10-20T08:00:00Z' },
      { amount: 5000, occurred_at: '2026-11-10T08:00:00Z' },
    ])

    expect(avg).toEqual({ avgMonthlySpend: 4000, monthsSampled: 2 })
  })
})

describe('Wallet Schedules & Utang Server Action Guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(revalidation, 'revalidateOrganizationSections').mockImplementation(() => {})
  })

  it('rejects saving a schedule targeting a linked organization sub-account', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'user-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const insertSpy = vi.fn()
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: () => {
        const qb = {
          select: () => qb,
          eq: () => qb,
          maybeSingle: async () => ({
            data: { id: 'acc-linked', is_active: true, linked_org_id: 'org-biz' },
            error: null,
          }),
          insert: insertSpy,
        }
        return qb
      },
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const res = await saveWalletSchedule({
      organizationId: 'wallet-1',
      kind: 'income',
      billMode: 'fixed_auto',
      title: 'Salary',
      amount: 15000,
      accountId: 'acc-linked',
      frequency: 'monthly',
      nextDueDate: '2026-12-30',
    })

    expect(res.error).toContain('Linked organization sub-accounts')
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects fixed_auto schedule with zero amount before hitting database', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'user-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const res = await saveWalletSchedule({
      organizationId: 'wallet-1',
      kind: 'bill',
      billMode: 'fixed_auto',
      title: 'Netflix',
      amount: 0,
      accountId: 'acc-1',
      frequency: 'monthly',
      nextDueDate: '2026-12-30',
    })

    expect(res.error).toContain('greater than 0')
  })

  it('passes p_org_id to confirm_variable_bill_run RPC for cross-tenant isolation', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'user-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const rpcSpy = vi.fn().mockResolvedValue({ data: [{ transaction_id: 'tx-1' }], error: null })
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      rpc: rpcSpy,
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const res = await confirmVariableBillRun({
      organizationId: 'wallet-1',
      runId: 'run-1',
      actualAmount: 2450.5,
      accountId: 'acc-1',
    })

    expect(res).toEqual({ success: true, transactionId: 'tx-1' })
    expect(rpcSpy).toHaveBeenCalledWith(
      'confirm_variable_bill_run',
      expect.objectContaining({
        p_org_id: 'wallet-1',
        p_run_id: 'run-1',
        p_actual_amount: 2450.5,
      })
    )
  })

  it('passes p_org_id to record_utang_payment RPC and blocks unauthorized users', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValueOnce({
      ok: false,
      error: 'You do not have permission to record utang repayments.',
    })

    const denied = await recordUtangPayment({
      organizationId: 'wallet-1',
      utangId: 'utang-1',
      amount: 500,
      syncToWallet: false,
    })
    expect(denied.error).toContain('permission')

    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValueOnce({
      ok: true,
      user: { id: 'user-1' } as never,
      membership: { role: 'owner' } as never,
    })
    const rpcSpy = vi.fn().mockResolvedValue({
      data: [{ payment_id: 'pay-1', new_status: 'partial' }],
      error: null,
    })
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      rpc: rpcSpy,
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const ok = await recordUtangPayment({
      organizationId: 'wallet-1',
      utangId: 'utang-1',
      amount: 500,
      syncToWallet: false,
    })

    expect(ok).toEqual({ success: true, paymentId: 'pay-1', newStatus: 'partial' })
    expect(rpcSpy).toHaveBeenCalledWith(
      'record_utang_payment',
      expect.objectContaining({
        p_org_id: 'wallet-1',
        p_utang_id: 'utang-1',
        p_amount: 500,
        p_sync_to_wallet: false,
      })
    )
  })

  it('allows null accountId for variable_prompt schedules and rejects null for fixed_auto', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'user-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const fixedRes = await saveWalletSchedule({
      organizationId: 'wallet-1',
      kind: 'income',
      billMode: 'fixed_auto',
      title: 'Allowance',
      amount: 5000,
      accountId: null,
      frequency: 'monthly',
      nextDueDate: '2026-12-25',
    })
    expect(fixedRes.error).toContain('sub-account')

    const insertSpy = vi.fn(() => ({
      select: () => ({
        single: async () => ({ data: { id: 'sched-1' }, error: null }),
      }),
    }))
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: () => ({ insert: insertSpy }),
      rpc: vi.fn().mockResolvedValue({ data: [{ processed_count: 0 }], error: null }),
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const promptRes = await saveWalletSchedule({
      organizationId: 'wallet-1',
      kind: 'income',
      billMode: 'variable_prompt',
      title: 'Monthly Allowance',
      amount: 5000,
      accountId: null,
      frequency: 'monthly',
      nextDueDate: '2026-12-25',
    })

    expect(promptRes).toEqual({ success: true, scheduleId: 'sched-1' })
    expect(insertSpy).toHaveBeenCalledWith(expect.objectContaining({ account_id: null }))
  })

  it('matches archived utang accounts on word boundaries and paginates 5 entries per page', async () => {
    vi.spyOn(guards, 'requireOrgMembership').mockResolvedValue({
      user: { id: 'user-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const mockTransactions = Array.from({ length: 6 }, (_, i) => ({
      id: `tx-${i + 1}`,
      type: 'income',
      amount: 100 * (i + 1),
      category: 'Utang',
      description: `Entry ${i + 1}`,
      occurred_at: `2026-11-0${i + 1}T10:00:00Z`,
      created_at: `2026-11-0${i + 1}T10:00:00Z`,
      account_id: 'acc-jakez',
      transfer_to_account_id: null,
    }))

    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: (table: string) => {
        if (table === 'wallet_utang') {
          return {
            select: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }
        }
        if (table === 'wallet_accounts') {
          return {
            select: () => ({
              eq: async () => ({
                data: [
                  { id: 'acc-maya', name: 'Maya', is_active: true },
                  { id: 'acc-jakez', name: 'utang ni jakez', is_active: false },
                ],
                error: null,
              }),
            }),
          }
        }
        if (table === 'transactions') {
          return {
            select: () => ({
              eq: () => ({
                in: (col: string, ids: string[]) => ({
                  order: () => ({
                    limit: async () => ({
                      data: col === 'account_id' && ids.includes('acc-jakez') ? mockTransactions : [],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }
        }
        return {}
      },
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    // Short name "Ma" must NOT match active "Maya"
    const maRes = await getPersonUtangHistory({
      organizationId: 'wallet-1',
      personName: 'Ma',
      offset: 0,
      limit: 5,
    })
    expect(maRes.totalCount).toBe(0)

    // "Jakez" matches archived "utang ni jakez" and paginates 5 + 1
    const page1 = await getPersonUtangHistory({
      organizationId: 'wallet-1',
      personName: 'Jakez',
      offset: 0,
      limit: 5,
    })
    expect(page1.entries).toHaveLength(5)
    expect(page1.hasMore).toBe(true)
    expect(page1.totalCount).toBe(6)

    const page2 = await getPersonUtangHistory({
      organizationId: 'wallet-1',
      personName: 'Jakez',
      offset: 5,
      limit: 5,
    })
    expect(page2.entries).toHaveLength(1)
    expect(page2.hasMore).toBe(false)
  })
})

describe('Migration 028 mobile authenticated RPC security contract', () => {
  const migrationPath = resolve(
    process.cwd(),
    'supabase/migrations/028_mobile_wallet_rpc_access.sql'
  )
  const sql = readFileSync(migrationPath, 'utf8')

  it('redefines all 4 wallet RPCs with authenticated org-role guards and service_role compatibility', () => {
    const expectedFunctions = [
      'CREATE OR REPLACE FUNCTION public.process_due_wallet_schedules',
      'CREATE OR REPLACE FUNCTION public.confirm_variable_bill_run',
      'CREATE OR REPLACE FUNCTION public.create_wallet_utang',
      'CREATE OR REPLACE FUNCTION public.record_utang_payment',
    ]

    for (const fnHeader of expectedFunctions) {
      expect(sql).toContain(fnHeader)
    }

    // All 4 RPCs enforce auth.uid() IS NOT NULL guard checking owner_id OR fn_has_org_role
    const authGuardMatches = sql.match(/IF auth\.uid\(\) IS NOT NULL THEN/g) ?? []
    expect(authGuardMatches.length).toBe(4)

    const orgRoleGuardMatches =
      sql.match(
        /EXISTS \(SELECT 1 FROM public\.organizations WHERE id = p_org_id AND owner_id = auth\.uid\(\)\)[\s\S]*?OR public\.fn_has_org_role\(p_org_id, ARRAY\['owner', 'admin'\]\)/g
      ) ?? []
    expect(orgRoleGuardMatches.length).toBe(4)

    // process_due_wallet_schedules blocks authenticated callers from passing NULL p_org_id
    expect(sql).toContain(
      "IF p_org_id IS NULL THEN\n      RAISE EXCEPTION 'Organization ID is required for authenticated schedule processing.';"
    )
  })

  it('binds v_actor_id := COALESCE(auth.uid(), p_user_id) in user-scoped RPCs to block spoofing', () => {
    const actorBindMatches = sql.match(/v_actor_id UUID := COALESCE\(auth\.uid\(\), p_user_id\);/g) ?? []
    expect(actorBindMatches.length).toBe(3)
    expect(sql).not.toMatch(/VALUES\s*\([\s\S]{0,250}p_user_id/)
  })

  it('revokes PUBLIC/anon and grants EXECUTE to authenticated and service_role on all 4 RPCs', () => {
    const signatures = [
      'public.process_due_wallet_schedules(UUID)',
      'public.confirm_variable_bill_run(UUID, UUID, UUID, NUMERIC, UUID, TEXT)',
      'public.create_wallet_utang(UUID, UUID, TEXT, TEXT, NUMERIC, DATE, DATE, BOOLEAN, UUID, TEXT)',
      'public.record_utang_payment(UUID, UUID, UUID, NUMERIC, BOOLEAN, UUID, TEXT)',
    ]

    for (const sig of signatures) {
      expect(sql).toContain(`REVOKE ALL ON FUNCTION ${sig} FROM PUBLIC, anon;`)
      expect(sql).toContain(`GRANT EXECUTE ON FUNCTION ${sig} TO authenticated, service_role;`)
    }
  })

  it('adds wallet_notifications DELETE RLS policy, keeps INSERT revoked, and syncs schedule run amounts via trigger', () => {
    expect(sql).toContain('CREATE POLICY "Users can delete own wallet notifications" ON public.wallet_notifications')
    expect(sql).toContain('REVOKE INSERT ON TABLE public.wallet_notifications FROM PUBLIC, anon, authenticated;')
    expect(sql).toContain('CREATE TRIGGER trg_sync_wallet_schedule_run_amount')
    expect(sql).toContain('AFTER UPDATE OF amount ON public.transactions')
    expect(sql).toContain('UPDATE public.wallet_schedule_runs\n    SET posted_amount = NEW.amount')
  })
})
