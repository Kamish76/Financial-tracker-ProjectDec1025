import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as guards from '@/lib/auth/guards'
import * as categories from '@/lib/categories'
import * as revalidation from '@/lib/revalidation'
import * as supabaseServer from '@/lib/supabase/server'
import {
  recordSalaryPayout,
  upsertSalarySchedule,
} from '@/app/(authenticated)/organizations/[id]/payroll-actions'

describe('Payroll Server Actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(revalidation, 'revalidateOrganizationSections').mockImplementation(() => {})
    vi.spyOn(categories, 'getOrCreateCategory').mockResolvedValue('cat-salary-id')
  })

  it('rejects salary payout when user lacks owner/admin permission', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: false,
      error: "You don't have permission to record salary payouts",
    })

    const res = await recordSalaryPayout({
      organizationId: 'org-1',
      recipientType: 'external',
      recipientName: 'Jake',
      amount: 500,
      occurredAt: '2026-12-21T12:00:00Z',
    })

    expect(res).toMatchObject({ error: "You don't have permission to record salary payouts" })
  })

  it('rejects cross-organization recipientUserId before invoking RPC', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'owner-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const rpcSpy = vi.fn()
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: () => {
        const qb = {
          select: () => qb,
          eq: () => qb,
          maybeSingle: async () => ({ data: null, error: null }),
        }
        return qb
      },
      rpc: rpcSpy,
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const res = await recordSalaryPayout({
      organizationId: 'org-1',
      recipientType: 'member',
      recipientUserId: 'outsider-user',
      amount: 1000,
      occurredAt: '2026-12-21T12:00:00Z',
    })

    expect(res).toEqual({ error: 'Selected recipient is not an active member of this organization' })
    expect(rpcSpy).not.toHaveBeenCalled()
  })

  it('records external one-off hire payout with applies_to_accrual forced false', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'owner-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const rpcSpy = vi.fn().mockResolvedValue({
      data: { success: true, transaction_id: 'tx-123' },
      error: null,
    })

    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      rpc: rpcSpy,
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const res = await recordSalaryPayout({
      organizationId: 'org-1',
      recipientType: 'external',
      recipientName: '  Jake  ',
      amount: 750,
      occurredAt: '2026-12-21T12:00:00Z',
      appliesToAccrual: true, // should be ignored for external hires
      notes: 'Delivery run',
    })

    expect(res).toEqual({ success: true, transactionId: 'tx-123' })
    expect(rpcSpy).toHaveBeenCalledWith(
      'record_salary_payout',
      expect.objectContaining({
        p_org_id: 'org-1',
        p_recipient_user_id: null,
        p_recipient_name: 'Jake',
        p_amount: 750,
        p_applies_to_accrual: false,
        p_notes: 'Delivery run',
      })
    )
  })

  it('rejects cross-organization memberUserId in upsertSalarySchedule', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'owner-1' } as never,
      membership: { role: 'owner' } as never,
    })

    const upsertSpy = vi.fn()
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: () => {
        const qb = {
          select: () => qb,
          eq: () => qb,
          maybeSingle: async () => ({ data: null, error: null }),
          upsert: upsertSpy,
        }
        return qb
      },
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const res = await upsertSalarySchedule({
      organizationId: 'org-1',
      memberUserId: 'outsider-user',
      monthlyAmount: 5000,
      payDay: 1,
    })

    expect(res).toEqual({ error: 'Selected member is not an active member of this organization' })
    expect(upsertSpy).not.toHaveBeenCalled()
  })

  it('marks current month as skipped when creating a new schedule on or after its pay day', async () => {
    vi.spyOn(guards, 'authorizeOrgAction').mockResolvedValue({
      ok: true,
      user: { id: 'owner-1' } as never,
      membership: { role: 'owner' } as never,
    })

    let capturedPayload: Record<string, unknown> | null = null
    vi.spyOn(supabaseServer, 'createAdminClient').mockReturnValue({
      from: (table: string) => {
        const qb = {
          select: () => qb,
          eq: () => qb,
          maybeSingle: async () => {
            if (table === 'organizations') return { data: { owner_id: 'owner-1' }, error: null }
            return { data: null, error: null }
          },
          upsert: async (payload: Record<string, unknown>) => {
            capturedPayload = payload
            return { error: null }
          },
        }
        return qb
      },
    } as unknown as ReturnType<typeof supabaseServer.createAdminClient>)

    const res = await upsertSalarySchedule({
      organizationId: 'org-1',
      memberUserId: 'owner-1',
      monthlyAmount: 3000,
      payDay: 1, // always <= current business day (1..31)
    })

    expect(res).toEqual({ success: true })
    expect(capturedPayload).not.toBeNull()
    expect(capturedPayload!.last_accrued_month).toMatch(/^\d{4}-\d{2}$/)
  })
})
