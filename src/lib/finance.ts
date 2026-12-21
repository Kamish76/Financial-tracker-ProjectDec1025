import { createAdminClient } from '@/lib/supabase/server'

export type Totals = {
  totalIncome: number
  totalExpensesBusiness: number
  totalExpensesPersonal: number
  expensesCapital: number
  actualExpensesWithoutCapital: number
  cashOnHand: number
  actualExpensesVsIncome: number
  totalAccruedSalary: number
}

export type MemberBalance = {
  user_id: string
  full_name?: string | null
  email?: string | null
  role?: string | null
  is_active?: boolean
  businessHeld: number
  capitalContributed: number
  equitySharePct: number
  contributedPersonal: number
  reimbursementsPaid: number
  outstandingReimbursable: number
  accruedSalaryBalance: number
}

export type OrganizationStats = {
  totals: Totals
  members: MemberBalance[]
}

export type FinanceTransactionRow = {
  type: string
  amount: number | string | null
  category: string | null
  funded_by_type: string | null
  funded_by_user_id: string | null
  is_capital?: boolean | null
}

type MemberRow = {
  user_id: string
  role: string | null
  is_active: boolean | null
  profiles?: { full_name?: string | null } | Array<{ full_name?: string | null }> | null
}

type ReimbursementRow = {
  from_user_id: string
  amount: number | string | null
}

export type SalaryLedgerRow = {
  entry_type: 'accrual' | 'payout' | string
  recipient_user_id: string | null
  amount: number | string | null
  applies_to_accrual?: boolean | null
}

export function isCapitalTransaction(tx: Pick<FinanceTransactionRow, 'category' | 'is_capital'>): boolean {
  if (tx.is_capital === true) return true
  return (tx.category ?? '').trim().toLowerCase() === 'capital'
}

export function computeSalaryReserveByUser(entries: SalaryLedgerRow[]): Record<string, number> {
  const accrued: Record<string, number> = {}
  const claimed: Record<string, number> = {}

  for (const entry of entries) {
    const uid = entry.recipient_user_id
    if (!uid) continue
    const amount = Number(entry.amount ?? 0)
    if (!Number.isFinite(amount) || amount <= 0) continue

    if (entry.entry_type === 'accrual') {
      accrued[uid] = (accrued[uid] ?? 0) + amount
    } else if (entry.entry_type === 'payout' && entry.applies_to_accrual === true) {
      claimed[uid] = (claimed[uid] ?? 0) + amount
    }
  }

  const reserveByUser: Record<string, number> = {}
  for (const uid of Object.keys(accrued)) {
    reserveByUser[uid] = Math.max((accrued[uid] ?? 0) - (claimed[uid] ?? 0), 0)
  }
  return reserveByUser
}

/**
 * Computes organization-level totals and per-member balances.
 * Uses the admin client after membership verification upstream.
 */
export async function getOrganizationStats(organizationId: string): Promise<OrganizationStats> {
  const admin = createAdminClient()

  const [totalsRpcResult, transactionsResult, membersResult, reimbursementsResult, salaryLedgerResult] =
    await Promise.all([
      admin.rpc('get_organization_financial_totals', { p_org_id: organizationId }),
      admin
        .from('transactions')
        .select('type, amount, category, funded_by_type, funded_by_user_id, is_capital')
        .eq('organization_id', organizationId)
        .limit(10000),
      admin
        .from('organization_members')
        .select('user_id, role, is_active, profiles!organization_members_user_id_fkey(full_name)')
        .eq('organization_id', organizationId),
      admin
        .from('reimbursement_requests')
        .select('from_user_id, amount')
        .eq('organization_id', organizationId)
        .eq('status', 'paid')
        .limit(10000),
      admin
        .from('salary_ledger')
        .select('entry_type, recipient_user_id, amount, applies_to_accrual')
        .eq('organization_id', organizationId)
        .limit(10000),
    ])

  // Graceful fallback if migration 023 hasn't added `is_capital` yet
  let transactions = (transactionsResult.data || []) as FinanceTransactionRow[]
  if (transactionsResult.error) {
    if (transactionsResult.error.message?.includes('is_capital')) {
      const legacyTx = await admin
        .from('transactions')
        .select('type, amount, category, funded_by_type, funded_by_user_id')
        .eq('organization_id', organizationId)
        .limit(10000)
      transactions = (legacyTx.data || []) as FinanceTransactionRow[]
    } else {
      console.error('[finance] transactions aggregate error', {
        organizationId,
        error: transactionsResult.error.message,
      })
    }
  }

  if (membersResult.error) {
    console.error('[finance] members error', { organizationId, error: membersResult.error.message })
  }

  if (reimbursementsResult.error) {
    console.error('[finance] reimbursements error', {
      organizationId,
      error: reimbursementsResult.error.message,
    })
  }

  // Graceful ignore if `salary_ledger` table does not exist yet before migration 023
  const salaryLedgerRows: SalaryLedgerRow[] = salaryLedgerResult.error
    ? []
    : ((salaryLedgerResult.data || []) as SalaryLedgerRow[])

  const members = (membersResult.data || []) as MemberRow[]
  const reimbursementRows = (reimbursementsResult.data || []) as ReimbursementRow[]

  let totalIncome = 0
  let totalExpensesBusiness = 0
  let totalExpensesPersonal = 0
  let expensesCapital = 0
  let totalRefundWithdrawals = 0

  const rpcData = totalsRpcResult.data as Record<string, unknown>[] | Record<string, unknown> | null
  const rpcRow = Array.isArray(rpcData) ? rpcData[0] : rpcData

  if (rpcRow && !totalsRpcResult.error) {
    totalIncome = Number(rpcRow.total_income ?? 0)
    totalExpensesBusiness = Number(rpcRow.total_expenses_business ?? 0)
    totalExpensesPersonal = Number(rpcRow.total_expenses_personal ?? 0)
    expensesCapital = Number(rpcRow.expenses_capital ?? 0)
    totalRefundWithdrawals = Number(rpcRow.total_refund_withdrawals ?? 0)
  } else {
    // Fallback if RPC is unavailable
    for (const transaction of transactions) {
      const amount = Number(transaction.amount ?? 0)
      const type = transaction.type
      const category = (transaction.category ?? '').trim()

      if (type === 'income') totalIncome += amount
      if (type === 'expense_business') totalExpensesBusiness += amount
      if (type === 'expense_personal') totalExpensesPersonal += amount
      if (type === 'held_return' && category.toLowerCase() === 'refund') totalRefundWithdrawals += amount
      if (isCapitalTransaction(transaction)) expensesCapital += amount
    }
  }

  const salaryReserveByUser = computeSalaryReserveByUser(salaryLedgerRows)
  const totalAccruedSalary = Object.values(salaryReserveByUser).reduce((sum, v) => sum + v, 0)

  const actualExpensesWithoutCapital =
    totalExpensesBusiness + Math.max(totalExpensesPersonal - expensesCapital, 0)
  const cashOnHand = totalIncome - totalExpensesBusiness - totalRefundWithdrawals
  const actualExpensesVsIncome = totalIncome - actualExpensesWithoutCapital

  const totals: Totals = {
    totalIncome,
    totalExpensesBusiness,
    totalExpensesPersonal,
    expensesCapital,
    actualExpensesWithoutCapital,
    cashOnHand,
    actualExpensesVsIncome,
    totalAccruedSalary,
  }

  const userIds = members.map((member) => member.user_id)
  const emailByUserId: Record<string, string | null> = {}

  if (userIds.length > 0) {
    try {
      const { data, error } = await admin.rpc('get_org_member_emails', { p_org_id: organizationId })

      if (error) {
        console.error('[finance] Failed to fetch user emails via RPC:', error)
      } else if (data) {
        for (const user of data) {
          emailByUserId[user.user_id] = user.email
        }
      }
    } catch (error) {
      console.error('[finance] Failed to fetch user emails:', error)
    }
  }

  // Separate partner Capital (Equity) from out-of-pocket Reimbursable personal expenses
  const capitalByUser: Record<string, number> = {}
  const reimbursableByUser: Record<string, number> = {}

  for (const transaction of transactions) {
    const amount = Number(transaction.amount ?? 0)
    if (
      transaction.funded_by_type === 'personal' &&
      typeof transaction.funded_by_user_id === 'string' &&
      transaction.type === 'expense_personal'
    ) {
      if (isCapitalTransaction(transaction)) {
        capitalByUser[transaction.funded_by_user_id] =
          (capitalByUser[transaction.funded_by_user_id] ?? 0) + amount
      } else {
        reimbursableByUser[transaction.funded_by_user_id] =
          (reimbursableByUser[transaction.funded_by_user_id] ?? 0) + amount
      }
    }
  }

  const totalMemberCapital = Object.values(capitalByUser).reduce((sum, v) => sum + v, 0)

  const businessHeldByUser: Record<string, number> = {}
  for (const transaction of transactions) {
    const holder = transaction.funded_by_user_id
    if (!holder) continue

    const amount = Number(transaction.amount ?? 0)

    if (transaction.type === 'held_allocate') {
      businessHeldByUser[holder] = (businessHeldByUser[holder] ?? 0) + amount
    } else if (transaction.type === 'held_return') {
      businessHeldByUser[holder] = (businessHeldByUser[holder] ?? 0) - amount
    } else if (transaction.funded_by_type === 'business') {
      if (transaction.type === 'income') {
        businessHeldByUser[holder] = (businessHeldByUser[holder] ?? 0) + amount
      } else if (transaction.type === 'expense_business') {
        businessHeldByUser[holder] = (businessHeldByUser[holder] ?? 0) - amount
      }
    }
  }

  const reimbByUser: Record<string, number> = {}
  for (const reimbursement of reimbursementRows) {
    reimbByUser[reimbursement.from_user_id] =
      (reimbByUser[reimbursement.from_user_id] ?? 0) + Number(reimbursement.amount ?? 0)
  }

  const memberBalances: MemberBalance[] = members.map((member) => {
    const capitalContributed = capitalByUser[member.user_id] ?? 0
    const equitySharePct =
      totalMemberCapital > 0 ? (capitalContributed / totalMemberCapital) * 100 : 0
    const contributedPersonal = reimbursableByUser[member.user_id] ?? 0
    const reimbursementsPaid = reimbByUser[member.user_id] ?? 0
    const profileEntry = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles

    return {
      user_id: member.user_id,
      full_name: profileEntry?.full_name ?? null,
      email: emailByUserId[member.user_id] ?? null,
      role: member.role ?? null,
      is_active: member.is_active ?? true,
      businessHeld: businessHeldByUser[member.user_id] ?? 0,
      capitalContributed,
      equitySharePct,
      contributedPersonal,
      reimbursementsPaid,
      outstandingReimbursable: Math.max(contributedPersonal - reimbursementsPaid, 0),
      accruedSalaryBalance: salaryReserveByUser[member.user_id] ?? 0,
    }
  })

  return {
    totals,
    members: memberBalances,
  }
}
