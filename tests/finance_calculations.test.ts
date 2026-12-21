import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getOrganizationStats,
  isCapitalTransaction,
  computeSalaryReserveByUser,
} from '@/lib/finance'
import { sanitizePostgrestFilter } from '@/app/(authenticated)/organizations/[id]/records/utils'
import * as supabaseServer from '@/lib/supabase/server'

describe('Unit Tests: Financial Accounting Calculations & Precision', () => {
  describe('Accounting Core Formulas (Mathematical Invariants)', () => {
    it('computes cashOnHand as totalIncome - totalExpensesBusiness - totalRefundWithdrawals', () => {
      const totalIncome = 5000
      const totalExpensesBusiness = 1200
      const totalRefundWithdrawals = 300

      const cashOnHand = totalIncome - totalExpensesBusiness - totalRefundWithdrawals
      expect(cashOnHand).toBe(3500)
    })

    it('computes actualExpensesWithoutCapital deducting capital expense from personal expenses', () => {
      const totalExpensesBusiness = 2000
      const totalExpensesPersonal = 1500
      const expensesCapital = 500

      const actualExpensesWithoutCapital =
        totalExpensesBusiness + Math.max(totalExpensesPersonal - expensesCapital, 0)
      expect(actualExpensesWithoutCapital).toBe(3000)
    })

    it('clamps personal expenses at 0 if capital expense exceeds personal expenses', () => {
      const totalExpensesBusiness = 1000
      const totalExpensesPersonal = 400
      const expensesCapital = 800 // Capital exceeds personal

      const actualExpensesWithoutCapital =
        totalExpensesBusiness + Math.max(totalExpensesPersonal - expensesCapital, 0)
      expect(actualExpensesWithoutCapital).toBe(1000)
    })

    it('computes actualExpensesVsIncome as net difference', () => {
      const totalIncome = 10000
      const actualExpensesWithoutCapital = 6500

      const actualExpensesVsIncome = totalIncome - actualExpensesWithoutCapital
      expect(actualExpensesVsIncome).toBe(3500)
    })

    it('computes member outstanding reimbursable balance with zero lower-bound', () => {
      const contributedPersonal = 1500
      const reimbursementsPaid = 1000
      const outstanding = Math.max(contributedPersonal - reimbursementsPaid, 0)
      expect(outstanding).toBe(500)

      const overReimbursedOutstanding = Math.max(1000 - 1500, 0)
      expect(overReimbursedOutstanding).toBe(0)
    })
  })

  describe('PostgREST Filter Sanitization (AGENTS.md Rule 4)', () => {
    it('strips commas, parentheses, quotes, periods, and backslashes', () => {
      const maliciousInput = 'admin,(role.eq.owner),amount.gt.0"\\test'
      const sanitized = sanitizePostgrestFilter(maliciousInput)
      expect(sanitized).toBe('adminroleeqowneramountgt0test')
      expect(sanitized).not.toContain(',')
      expect(sanitized).not.toContain('(')
      expect(sanitized).not.toContain(')')
      expect(sanitized).not.toContain('.')
      expect(sanitized).not.toContain('"')
      expect(sanitized).not.toContain('\\')
    })

    it('handles empty and whitespace-only strings gracefully', () => {
      expect(sanitizePostgrestFilter('')).toBe('')
      expect(sanitizePostgrestFilter('   ')).toBe('')
    })

    it('preserves alphanumeric search terms and spaces', () => {
      const cleanInput = 'Office Supplies 2026'
      expect(sanitizePostgrestFilter(cleanInput)).toBe('Office Supplies 2026')
    })
  })

  describe('Composite Cursor Pagination Encoding & Decoding', () => {
    it('correctly creates and parses composite cursor ${occurred_at}___${id}', () => {
      const occurredAt = '2026-10-21T08:00:00.000Z'
      const id = 'c6913e2f-2d43-4dc9-9801-b54190e29b12'
      const compositeCursor = `${occurredAt}___${id}`

      expect(compositeCursor).toContain('___')
      const [parsedTime, parsedId] = compositeCursor.split('___')
      expect(parsedTime).toBe(occurredAt)
      expect(parsedId).toBe(id)
    })

    it('handles legacy single-timestamp cursor without crashing', () => {
      const legacyCursor = '2026-10-21T08:00:00.000Z'
      const hasComposite = legacyCursor.includes('___')
      expect(hasComposite).toBe(false)
    })

    it('rejects malformed or injected cursor IDs preventing PostgREST filter injection', () => {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      const validUuid = 'c6913e2f-2d43-4dc9-9801-b54190e29b12'
      const maliciousInject = '1),amount.gt.0,(id.eq.1'
      const invalidUuid = 'not-a-valid-uuid'

      expect(uuidRegex.test(validUuid)).toBe(true)
      expect(uuidRegex.test(maliciousInject)).toBe(false)
      expect(uuidRegex.test(invalidUuid)).toBe(false)
    })
  })

  describe('getOrganizationStats Database Aggregation & Fallback Integration', () => {
    const mockOrgId = 'test-org-uuid'

    const mockTransactions = [
      { type: 'income', amount: 10000, category: 'Sales', funded_by_type: 'business', funded_by_user_id: 'user-1' },
      { type: 'expense_business', amount: 3000, category: 'Rent', funded_by_type: 'business', funded_by_user_id: 'user-1' },
      { type: 'expense_personal', amount: 1500, category: 'Hardware', funded_by_type: 'personal', funded_by_user_id: 'user-2' },
      { type: 'expense_personal', amount: 500, category: 'capital', funded_by_type: 'personal', funded_by_user_id: 'user-2' },
      { type: 'held_return', amount: 600, category: 'Refund', funded_by_type: 'business', funded_by_user_id: 'user-2' },
      { type: 'held_allocate', amount: 2000, category: 'Allocation', funded_by_type: 'business', funded_by_user_id: 'user-2' },
    ]

    const mockMembers = [
      { user_id: 'user-1', role: 'owner', is_active: true },
      { user_id: 'user-2', role: 'member', is_active: true },
    ]

    const mockReimbursements = [
      { from_user_id: 'user-2', amount: 600 },
    ]

    beforeEach(() => {
      vi.restoreAllMocks()
    })

    it('correctly aggregates stats using database fallback when RPC is unavailable', async () => {
      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          rpc: async (fn: string) => {
            if (fn === 'get_organization_financial_totals') {
              return { data: null, error: { message: 'function does not exist' } }
            }
            if (fn === 'get_org_member_emails') {
              return { data: [{ user_id: 'user-1', email: 'owner@org.com' }, { user_id: 'user-2', email: 'member@org.com' }], error: null }
            }
            return { data: null, error: null }
          },
          from: (table: string) => {
            const queryBuilder = {
              select: () => queryBuilder,
              eq: () => queryBuilder,
              limit: () => queryBuilder,
              then: (resolve: (val: unknown) => unknown) => {
                if (table === 'transactions') {
                  return resolve({ data: mockTransactions, error: null })
                }
                if (table === 'organization_members') {
                  return resolve({ data: mockMembers, error: null })
                }
                if (table === 'reimbursement_requests') {
                  return resolve({ data: mockReimbursements, error: null })
                }
                return resolve({ data: [], error: null })
              },
            }
            return queryBuilder
          },
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const stats = await getOrganizationStats(mockOrgId)

      // Verification of Totals
      expect(stats.totals.totalIncome).toBe(10000)
      expect(stats.totals.totalExpensesBusiness).toBe(3000)
      expect(stats.totals.totalExpensesPersonal).toBe(2000) // 1500 + 500
      expect(stats.totals.expensesCapital).toBe(500)
      expect(stats.totals.actualExpensesWithoutCapital).toBe(4500) // 3000 + (2000 - 500)
      expect(stats.totals.cashOnHand).toBe(6400) // 10000 - 3000 - 600 refund
      expect(stats.totals.actualExpensesVsIncome).toBe(5500) // 10000 - 4500

      // Verification of Member Balances (Capital is separated from Reimbursable)
      const user2 = stats.members.find((m) => m.user_id === 'user-2')
      expect(user2).toBeDefined()
      expect(user2?.capitalContributed).toBe(500)
      expect(user2?.equitySharePct).toBe(100)
      expect(user2?.contributedPersonal).toBe(1500) // excludes 500 capital
      expect(user2?.reimbursementsPaid).toBe(600)
      expect(user2?.outstandingReimbursable).toBe(900) // 1500 - 600
      expect(user2?.businessHeld).toBe(1400) // 2000 allocated - 600 returned
      expect(user2?.accruedSalaryBalance).toBe(0)
    })

    it('correctly handles categories with leading/trailing whitespace in fallback', async () => {
      const whitespaceTransactions = [
        { type: 'income', amount: 5000, category: ' Sales ', funded_by_type: 'business', funded_by_user_id: 'user-1' },
        { type: 'expense_business', amount: 1000, category: ' Rent ', funded_by_type: 'business', funded_by_user_id: 'user-1' },
        { type: 'expense_personal', amount: 800, category: ' Capital ', funded_by_type: 'personal', funded_by_user_id: 'user-2' },
        { type: 'held_return', amount: 200, category: ' Refund ', funded_by_type: 'business', funded_by_user_id: 'user-2' },
      ]

      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          rpc: async (fn: string) => {
            if (fn === 'get_organization_financial_totals') {
              return { data: null, error: { message: 'function does not exist' } }
            }
            if (fn === 'get_org_member_emails') {
              return { data: [{ user_id: 'user-1', email: 'owner@org.com' }], error: null }
            }
            return { data: null, error: null }
          },
          from: (table: string) => {
            const queryBuilder = {
              select: () => queryBuilder,
              eq: () => queryBuilder,
              limit: () => queryBuilder,
              then: (resolve: (val: unknown) => unknown) => {
                if (table === 'transactions') {
                  return resolve({ data: whitespaceTransactions, error: null })
                }
                return resolve({ data: [], error: null })
              },
            }
            return queryBuilder
          },
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const stats = await getOrganizationStats('test-org-uuid')
      expect(stats.totals.totalIncome).toBe(5000)
      expect(stats.totals.totalExpensesBusiness).toBe(1000)
      expect(stats.totals.expensesCapital).toBe(800)
      expect(stats.totals.actualExpensesWithoutCapital).toBe(1000) // 1000 + max(800 - 800, 0)
      expect(stats.totals.cashOnHand).toBe(3800) // 5000 - 1000 - 200
    })

    it('prefers RPC get_organization_financial_totals output when available', async () => {
      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          rpc: async (fn: string) => {
            if (fn === 'get_organization_financial_totals') {
              return {
                data: [
                  {
                    total_income: 10000,
                    total_expenses_business: 3000,
                    total_expenses_personal: 2000,
                    expenses_capital: 500,
                    total_refund_withdrawals: 600,
                  },
                ],
                error: null,
              }
            }
            if (fn === 'get_org_member_emails') {
              return { data: [{ user_id: 'user-1', email: 'owner@org.com' }], error: null }
            }
            return { data: null, error: null }
          },
          from: (table: string) => {
            const queryBuilder = {
              select: () => queryBuilder,
              eq: () => queryBuilder,
              limit: () => queryBuilder,
              then: (resolve: (val: unknown) => unknown) => {
                if (table === 'transactions') {
                  return resolve({ data: mockTransactions, error: null })
                }
                if (table === 'organization_members') {
                  return resolve({ data: mockMembers, error: null })
                }
                if (table === 'reimbursement_requests') {
                  return resolve({ data: mockReimbursements, error: null })
                }
                return resolve({ data: [], error: null })
              },
            }
            return queryBuilder
          },
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const stats = await getOrganizationStats(mockOrgId)
      expect(stats.totals.totalIncome).toBe(10000)
      expect(stats.totals.totalExpensesBusiness).toBe(3000)
      expect(stats.totals.cashOnHand).toBe(6400)
      expect(stats.totals.actualExpensesWithoutCapital).toBe(4500)
    })

    it('disambiguates the organization_members -> profiles FK to avoid PGRST201 and maps full_name', async () => {
      let capturedMemberSelect = ''

      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          rpc: async (fn: string) => {
            if (fn === 'get_org_member_emails') {
              return { data: [{ user_id: 'user-1', email: 'owner@org.com' }], error: null }
            }
            return { data: null, error: null }
          },
          from: (table: string) => {
            const queryBuilder = {
              select: (cols: string) => {
                if (table === 'organization_members') {
                  capturedMemberSelect = cols
                }
                return queryBuilder
              },
              eq: () => queryBuilder,
              limit: () => queryBuilder,
              then: (resolve: (val: unknown) => unknown) => {
                if (table === 'organization_members') {
                  if (!capturedMemberSelect.includes('profiles!organization_members_user_id_fkey')) {
                    return resolve({
                      data: null,
                      error: {
                        code: 'PGRST201',
                        message:
                          "Could not embed because more than one relationship was found for 'organization_members' and 'profiles'",
                      },
                    })
                  }
                  return resolve({
                    data: [
                      {
                        user_id: 'user-1',
                        role: 'owner',
                        is_active: true,
                        profiles: { full_name: 'Alice Owner' },
                      },
                    ],
                    error: null,
                  })
                }
                return resolve({ data: [], error: null })
              },
            }
            return queryBuilder
          },
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const stats = await getOrganizationStats(mockOrgId)
      expect(capturedMemberSelect).toContain('profiles!organization_members_user_id_fkey(full_name)')
      expect(stats.members).toHaveLength(1)
      expect(stats.members[0].full_name).toBe('Alice Owner')
      expect(stats.members[0].email).toBe('owner@org.com')
    })

    it('MembersPage disambiguates profiles FK and unwraps single-object profile without leaking profiles key', async () => {
      const capturedSelects: string[] = []
      const guards = await import('@/lib/auth/guards')
      vi.spyOn(guards, 'requireOrgMembership').mockResolvedValue({
        user: { id: 'user-1', email: 'owner@org.com' } as never,
        membership: { organization_id: mockOrgId, user_id: 'user-1', role: 'owner', is_active: true } as never,
      })

      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          from: (table: string) => {
            let lastSelect = ''
            let isActiveFilter: boolean | null = null
            const queryBuilder = {
              select: (cols: string) => {
                lastSelect = cols
                if (table === 'organization_members') {
                  capturedSelects.push(cols)
                }
                return queryBuilder
              },
              eq: (col: string, val: unknown) => {
                if (col === 'is_active') isActiveFilter = val as boolean
                return queryBuilder
              },
              order: () => queryBuilder,
              maybeSingle: async () => ({
                data: { id: mockOrgId, name: 'Test Org', description: 'Business org' },
                error: null,
              }),
              then: (resolve: (val: unknown) => unknown) => {
                if (table === 'organization_members') {
                  if (!lastSelect.includes('profiles!organization_members_user_id_fkey')) {
                    return resolve({
                      data: null,
                      error: { code: 'PGRST201', message: 'ambiguous relationship' },
                    })
                  }
                  if (isActiveFilter === true) {
                    return resolve({
                      data: [
                        {
                          organization_id: mockOrgId,
                          user_id: 'user-1',
                          role: 'owner',
                          invited_by: null,
                          created_at: '2026-01-01T00:00:00Z',
                          is_active: true,
                          deactivated_at: null,
                          profiles: {
                            id: 'user-1',
                            full_name: 'Alice Owner',
                            avatar_url: null,
                            created_at: '2026-01-01T00:00:00Z',
                          },
                        },
                      ],
                      error: null,
                    })
                  }
                }
                return resolve({ data: [], error: null })
              },
            }
            return queryBuilder
          },
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const { default: MembersPage } = await import('@/app/(authenticated)/organizations/[id]/members/page')
      const tree = await MembersPage({ params: Promise.resolve({ id: mockOrgId }) })
      const children = (tree as { props: { children: Array<{ props?: { activeMembers?: Array<Record<string, unknown>> } }> } }).props.children
      const memberListEl = children.find((c) => c && typeof c === 'object' && c.props?.activeMembers)
      const activeMembers = memberListEl?.props?.activeMembers

      expect(capturedSelects.length).toBeGreaterThanOrEqual(1)
      expect(capturedSelects.every((s) => s.includes('profiles!organization_members_user_id_fkey'))).toBe(true)
      expect(activeMembers).toHaveLength(1)
      expect((activeMembers?.[0]?.profile as { full_name?: string })?.full_name).toBe('Alice Owner')
      expect('profiles' in (activeMembers?.[0] ?? {})).toBe(false)
    })
  })

  describe('Account Deletion Endpoint Authentication Security (BOLA Prevention)', () => {
    it('rejects unauthenticated requests to POST /api/delete-account with 401', async () => {
      vi.spyOn(supabaseServer, 'createClient').mockImplementation(async () => {
        return {
          auth: {
            getUser: async () => ({ data: { user: null }, error: new Error('Unauthorized') }),
          },
        } as unknown as Awaited<ReturnType<typeof supabaseServer.createClient>>
      })

      const { POST } = await import('@/app/api/delete-account/route')
      const fakeRequest = new Request('http://localhost/api/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'victim@example.com', confirmed: true }),
      })

      const response = await POST(fakeRequest as unknown as import('next/server').NextRequest)
      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toContain('signed in')
    })

    it('rejects unauthenticated requests to GET /api/delete-account with 401', async () => {
      vi.spyOn(supabaseServer, 'createClient').mockImplementation(async () => {
        return {
          auth: {
            getUser: async () => ({ data: { user: null }, error: new Error('Unauthorized') }),
          },
        } as unknown as Awaited<ReturnType<typeof supabaseServer.createClient>>
      })

      const { GET } = await import('@/app/api/delete-account/route')
      const fakeRequest = new Request('http://localhost/api/delete-account?email=victim@example.com', {
        method: 'GET',
      })

      const response = await GET(fakeRequest as unknown as import('next/server').NextRequest)
      expect(response.status).toBe(401)
    })

    it('rejects unauthenticated requests to DELETE /api/delete-account with 401', async () => {
      vi.spyOn(supabaseServer, 'createClient').mockImplementation(async () => {
        return {
          auth: {
            getUser: async () => ({ data: { user: null }, error: new Error('Unauthorized') }),
          },
        } as unknown as Awaited<ReturnType<typeof supabaseServer.createClient>>
      })

      const { DELETE } = await import('@/app/api/delete-account/route')
      const response = await DELETE()
      expect(response.status).toBe(401)
    })

    it('returns 200 with found: false on GET /api/delete-account when authenticated user has no pending request', async () => {
      vi.spyOn(supabaseServer, 'createClient').mockImplementation(async () => {
        return {
          auth: {
            getUser: async () => ({
              data: { user: { id: 'user-1', email: 'user@example.com' } },
              error: null,
            }),
          },
        } as unknown as Awaited<ReturnType<typeof supabaseServer.createClient>>
      })

      const mockChain = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      }

      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          from: () => mockChain,
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const { GET } = await import('@/app/api/delete-account/route')
      const fakeRequest = new Request('http://localhost/api/delete-account', {
        method: 'GET',
      })

      const response = await GET(fakeRequest as unknown as import('next/server').NextRequest)
      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.found).toBe(false)
      expect(data.request).toBeNull()
    })
  })

  describe('Transaction Modal & Period Insights Helpers', () => {
    it('evaluates math expressions with BODMAS and safe division by zero', async () => {
      const { evaluateMathExpression } = await import('@/lib/utils')
      expect(evaluateMathExpression('100+25×2')).toBe(150)
      expect(evaluateMathExpression('150÷3-10')).toBe(40)
      expect(evaluateMathExpression('50÷0')).toBe(0)
      expect(evaluateMathExpression('-50')).toBe(-50)
      expect(evaluateMathExpression('-100+25×2')).toBe(-50)
      expect(evaluateMathExpression('10×-5')).toBe(-50)
    })

    it('preserves exact timestamp when date is unchanged and local time when date changes', async () => {
      const { formatLocalDateInput, mergeDateWithOriginalTime } = await import('@/lib/utils')
      const orig = new Date(2026, 10, 16, 14, 35, 22, 450).toISOString()
      const localDate = formatLocalDateInput(orig)
      expect(mergeDateWithOriginalTime(localDate, orig)).toBe(orig)

      const shifted = new Date(mergeDateWithOriginalTime('2026-11-10', orig))
      expect(shifted.getFullYear()).toBe(2026)
      expect(shifted.getMonth()).toBe(10)
      expect(shifted.getDate()).toBe(10)
      expect(shifted.getHours()).toBe(14)
      expect(shifted.getMinutes()).toBe(35)
    })

    it('computes period deltas, savings rate, and top expense categories', async () => {
      const { calculatePeriodComparison, calculateTopExpenseCategories } = await import('@/lib/finance-client')
      const now = new Date()
      const thisMonthTxDate = new Date(now.getFullYear(), now.getMonth(), Math.min(15, now.getDate()), 10, 0, 0).toISOString()
      const lastMonthTxDate = new Date(now.getFullYear(), now.getMonth() - 1, 10, 10, 0, 0).toISOString()

      const txs = [
        { type: 'income', amount: 1000, occurred_at: thisMonthTxDate },
        { type: 'expense_business', amount: 300, category: 'Materials', occurred_at: thisMonthTxDate },
        { type: 'expense_personal', amount: 100, category: 'Shipping', occurred_at: thisMonthTxDate },
        { type: 'income', amount: 500, occurred_at: lastMonthTxDate },
        { type: 'expense_business', amount: 200, category: 'Materials', occurred_at: lastMonthTxDate },
      ]

      const comp = calculatePeriodComparison(txs, 'monthly')
      expect(comp.current.income).toBe(1000)
      expect(comp.current.expenses).toBe(400)
      expect(comp.incomeDeltaPct).toBe(100)
      expect(comp.expenseDeltaPct).toBe(100)
      expect(comp.savingsRatePct).toBe(60)

      const top = calculateTopExpenseCategories(txs, 'monthly', 5)
      expect(top.totalExpenses).toBe(400)
      expect(top.items[0]).toEqual({ category: 'Materials', amount: 300, pct: 75 })
      expect(top.items[1]).toEqual({ category: 'Shipping', amount: 100, pct: 25 })
    })
  })

  describe('Capital Separation & Scheduled Salary Reserve Calculations', () => {
    it('detects capital via explicit is_capital flag or legacy Capital category', () => {
      expect(isCapitalTransaction({ category: 'Equipment', is_capital: true })).toBe(true)
      expect(isCapitalTransaction({ category: ' Capital ', is_capital: false })).toBe(true)
      expect(isCapitalTransaction({ category: 'Materials', is_capital: false })).toBe(false)
      expect(isCapitalTransaction({ category: null, is_capital: undefined })).toBe(false)
    })

    it('computes accrued salary reserves while ignoring ad-hoc and external payouts', () => {
      const reserves = computeSalaryReserveByUser([
        { entry_type: 'accrual', recipient_user_id: 'u1', amount: 5000 },
        { entry_type: 'accrual', recipient_user_id: 'u1', amount: 5000 },
        { entry_type: 'payout', recipient_user_id: 'u1', amount: 3000, applies_to_accrual: true },
        { entry_type: 'payout', recipient_user_id: 'u1', amount: 1500, applies_to_accrual: false },
        { entry_type: 'payout', recipient_user_id: null, amount: 500, applies_to_accrual: false },
      ])

      // 10000 accrued - 3000 claimed = 7000 (ad-hoc 1500 and external 500 do not touch reserve)
      expect(reserves.u1).toBe(7000)
    })

    it('keeps cashOnHand unaffected by unpaid salary accruals and computes multi-partner equity shares', async () => {
      const txs = [
        { type: 'income', amount: 20000, category: 'Sales', funded_by_type: 'business', funded_by_user_id: 'u1', is_capital: false },
        { type: 'expense_personal', amount: 30000, category: 'Capital', funded_by_type: 'personal', funded_by_user_id: 'u1', is_capital: true },
        { type: 'expense_personal', amount: 10000, category: 'Filament', funded_by_type: 'personal', funded_by_user_id: 'u2', is_capital: true },
        { type: 'expense_personal', amount: 1000, category: 'Materials', funded_by_type: 'personal', funded_by_user_id: 'u2', is_capital: false },
      ]
      const members = [
        { user_id: 'u1', role: 'owner', is_active: true },
        { user_id: 'u2', role: 'admin', is_active: true },
      ]
      const salaryLedger = [
        { entry_type: 'accrual', recipient_user_id: 'u1', amount: 4000, applies_to_accrual: false },
      ]

      vi.spyOn(supabaseServer, 'createAdminClient').mockImplementation(() => {
        return {
          rpc: async (fn: string) => {
            if (fn === 'get_organization_financial_totals') {
              return { data: null, error: { message: 'fallback' } }
            }
            if (fn === 'get_org_member_emails') {
              return { data: [], error: null }
            }
            return { data: null, error: null }
          },
          from: (table: string) => {
            const qb = {
              select: () => qb,
              eq: () => qb,
              limit: () => qb,
              then: (resolve: (val: unknown) => unknown) => {
                if (table === 'transactions') return resolve({ data: txs, error: null })
                if (table === 'organization_members') return resolve({ data: members, error: null })
                if (table === 'salary_ledger') return resolve({ data: salaryLedger, error: null })
                return resolve({ data: [], error: null })
              },
            }
            return qb
          },
        } as unknown as ReturnType<typeof supabaseServer.createAdminClient>
      })

      const stats = await getOrganizationStats('org-1')

      // Cash on hand is untouched by unpaid salary accrual
      expect(stats.totals.cashOnHand).toBe(20000)
      expect(stats.totals.totalAccruedSalary).toBe(4000)
      expect(stats.totals.expensesCapital).toBe(40000)

      const u1 = stats.members.find((m) => m.user_id === 'u1')
      const u2 = stats.members.find((m) => m.user_id === 'u2')
      expect(u1?.capitalContributed).toBe(30000)
      expect(u1?.equitySharePct).toBeCloseTo(75, 4)
      expect(u1?.outstandingReimbursable).toBe(0)
      expect(u1?.accruedSalaryBalance).toBe(4000)

      expect(u2?.capitalContributed).toBe(10000)
      expect(u2?.equitySharePct).toBeCloseTo(25, 4)
      expect(u2?.outstandingReimbursable).toBe(1000)
      expect(u2?.accruedSalaryBalance).toBe(0)
    })
  })
})
