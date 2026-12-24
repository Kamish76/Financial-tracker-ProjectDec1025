'use server'

import { authorizeOrgAction, requireOrgMembership } from '@/lib/auth/guards'
import { getOrCreateCategory } from '@/lib/categories'
import { revalidateOrganizationSections } from '@/lib/revalidation'
import { createAdminClient } from '@/lib/supabase/server'
import { normalizeTransactionAmount } from '@/lib/utils'
import {
  computeAvgMonthlySpending,
  computeMonthlyScheduleBaseline,
  isMissingSchemaError,
  parseIsoDate,
  type BillMode,
  type ScheduleFrequency,
  type ScheduleKind,
  type WalletMonthlyBaseline,
  type WalletSchedule,
  type WalletScheduleRun,
} from '@/lib/wallet-schedules-utils'

export async function syncDueWalletSchedules(organizationId: string): Promise<{
  processedCount: number
  schemaReady: boolean
}> {
  try {
    const adminClient = createAdminClient()
    const { data, error } = await adminClient.rpc('process_due_wallet_schedules', {
      p_org_id: organizationId,
    })

    if (error) {
      if (isMissingSchemaError(error)) {
        return { processedCount: 0, schemaReady: false }
      }
      console.warn('[syncDueWalletSchedules] RPC warning:', error.message)
      return { processedCount: 0, schemaReady: true }
    }

    const row = Array.isArray(data) ? data[0] : data
    return {
      processedCount: Number(row?.processed_count ?? 0),
      schemaReady: true,
    }
  } catch (err) {
    console.warn('[syncDueWalletSchedules] Unexpected error:', err)
    return { processedCount: 0, schemaReady: true }
  }
}

export async function getWalletSchedulesData(organizationId: string): Promise<{
  schedules: WalletSchedule[]
  pendingRuns: WalletScheduleRun[]
  recentRuns: WalletScheduleRun[]
  schemaReady: boolean
}> {
  await requireOrgMembership(organizationId)
  const adminClient = createAdminClient()

  const [schedulesRes, runsRes] = await Promise.all([
    adminClient
      .from('wallet_schedules')
      .select('*, account:wallet_accounts(name)')
      .eq('organization_id', organizationId)
      .order('is_active', { ascending: false })
      .order('next_due_date', { ascending: true }),
    adminClient
      .from('wallet_schedule_runs')
      .select('*, schedule:wallet_schedules(title, kind, account_id, category, account:wallet_accounts(name))')
      .eq('organization_id', organizationId)
      .order('due_date', { ascending: false })
      .limit(40),
  ])

  if (isMissingSchemaError(schedulesRes.error) || isMissingSchemaError(runsRes.error)) {
    return { schedules: [], pendingRuns: [], recentRuns: [], schemaReady: false }
  }

  const schedules: WalletSchedule[] = (schedulesRes.data || []).map((row) => {
    const acc = Array.isArray(row.account) ? row.account[0] : row.account
    return {
      id: row.id,
      organization_id: row.organization_id,
      user_id: row.user_id,
      kind: row.kind as ScheduleKind,
      bill_mode: row.bill_mode as BillMode,
      title: row.title,
      amount: row.amount !== null ? Number(row.amount) : null,
      account_id: row.account_id,
      account_name: acc?.name ?? null,
      category_id: row.category_id,
      category: row.category,
      notes: row.notes,
      frequency: row.frequency as ScheduleFrequency,
      day_of_month: row.day_of_month,
      second_day_of_month: row.second_day_of_month,
      month_of_year: row.month_of_year,
      next_due_date: row.next_due_date,
      is_active: Boolean(row.is_active),
      last_processed_date: row.last_processed_date,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }
  })

  const mappedRuns: WalletScheduleRun[] = (runsRes.data || []).map((row) => {
    const sched = Array.isArray(row.schedule) ? row.schedule[0] : row.schedule
    const acc = sched?.account
      ? Array.isArray(sched.account)
        ? sched.account[0]
        : sched.account
      : null
    return {
      id: row.id,
      schedule_id: row.schedule_id,
      organization_id: row.organization_id,
      due_date: row.due_date,
      status: row.status,
      expected_amount: row.expected_amount !== null ? Number(row.expected_amount) : null,
      posted_amount: row.posted_amount !== null ? Number(row.posted_amount) : null,
      transaction_id: row.transaction_id,
      processed_at: row.processed_at,
      schedule_title: sched?.title ?? 'Scheduled item',
      schedule_kind: sched?.kind as ScheduleKind | undefined,
      schedule_account_id: sched?.account_id,
      schedule_account_name: acc?.name ?? null,
      schedule_category: sched?.category ?? null,
    }
  })

  return {
    schedules,
    pendingRuns: mappedRuns.filter((r) => r.status === 'pending_confirmation'),
    recentRuns: mappedRuns.filter((r) => r.status !== 'pending_confirmation').slice(0, 15),
    schemaReady: true,
  }
}

export interface UpsertWalletScheduleInput {
  organizationId: string
  scheduleId?: string
  kind: ScheduleKind
  billMode: BillMode
  title: string
  amount?: number | null
  accountId?: string | null
  category?: string | null
  notes?: string | null
  frequency: ScheduleFrequency
  dayOfMonth?: number | null
  secondDayOfMonth?: number | null
  monthOfYear?: number | null
  nextDueDate: string
}

export async function saveWalletSchedule(input: UpsertWalletScheduleInput): Promise<{
  success?: boolean
  scheduleId?: string
  error?: string
}> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ['owner', 'admin'],
    'You do not have permission to manage wallet schedules.'
  )
  if (!auth.ok) return { error: auth.error }

  const trimmedTitle = input.title.trim()
  if (!trimmedTitle) {
    return { error: 'Please enter a title.' }
  }

  const billMode: BillMode = input.billMode

  let normalizedAmount: number | null = null
  if (billMode === 'fixed_auto') {
    normalizedAmount = normalizeTransactionAmount(input.amount ?? 0)
    if (normalizedAmount === null) {
      return { error: 'Please enter an amount greater than 0.' }
    }
  } else if (input.amount !== null && input.amount !== undefined && input.amount !== 0) {
    normalizedAmount = normalizeTransactionAmount(input.amount)
  }

  const parsedDate = parseIsoDate(input.nextDueDate)
  if (!parsedDate) {
    return { error: 'Please choose a valid next due date.' }
  }

  const resolvedAccountId = input.accountId?.trim() || null

  if (billMode === 'fixed_auto' && !resolvedAccountId) {
    return { error: 'Please select an active wallet sub-account for auto-posted schedules.' }
  }

  const adminClient = createAdminClient()

  if (resolvedAccountId) {
    const { data: account } = await adminClient
      .from('wallet_accounts')
      .select('id, is_active, linked_org_id')
      .eq('id', resolvedAccountId)
      .eq('organization_id', input.organizationId)
      .maybeSingle()

    if (!account || !account.is_active) {
      return { error: 'Please select an active wallet sub-account.' }
    }
    if (account.linked_org_id) {
      return { error: 'Linked organization sub-accounts cannot be used for scheduled income or bills.' }
    }
  }

  const catType = input.kind === 'income' ? 'income' : 'expense'
  const trimmedCategory = input.category?.trim() || null
  const categoryId = trimmedCategory
    ? await getOrCreateCategory(input.organizationId, trimmedCategory, catType)
    : null

  const dayOfMonth =
    input.frequency === 'monthly' || input.frequency === 'semi_monthly' || input.frequency === 'yearly'
      ? Math.min(31, Math.max(1, Math.round(input.dayOfMonth ?? parsedDate.day)))
      : null
  const secondDayOfMonth =
    input.frequency === 'semi_monthly'
      ? Math.min(31, Math.max(1, Math.round(input.secondDayOfMonth ?? 30)))
      : null
  const monthOfYear =
    input.frequency === 'yearly'
      ? Math.min(12, Math.max(1, Math.round(input.monthOfYear ?? parsedDate.month)))
      : null

  const payload = {
    organization_id: input.organizationId,
    user_id: auth.user.id,
    kind: input.kind,
    bill_mode: billMode,
    title: trimmedTitle,
    amount: normalizedAmount,
    account_id: resolvedAccountId,
    category_id: categoryId,
    category: trimmedCategory,
    notes: input.notes?.trim() || null,
    frequency: input.frequency,
    day_of_month: dayOfMonth,
    second_day_of_month: secondDayOfMonth,
    month_of_year: monthOfYear,
    next_due_date: input.nextDueDate,
    updated_at: new Date().toISOString(),
  }

  let savedId = input.scheduleId
  if (input.scheduleId) {
    const { error } = await adminClient
      .from('wallet_schedules')
      .update(payload)
      .eq('id', input.scheduleId)
      .eq('organization_id', input.organizationId)
    if (error) {
      return { error: error.message }
    }
  } else {
    const { data, error } = await adminClient
      .from('wallet_schedules')
      .insert(payload)
      .select('id')
      .single()
    if (error) {
      return { error: error.message }
    }
    savedId = data.id
  }

  // Immediately process if next_due_date is today or earlier
  await syncDueWalletSchedules(input.organizationId)
  revalidateOrganizationSections(input.organizationId, ['schedules', 'records', 'accounts'])

  return { success: true, scheduleId: savedId }
}

export async function toggleWalletScheduleActive(
  organizationId: string,
  scheduleId: string,
  isActive: boolean
): Promise<{ success?: boolean; error?: string }> {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    'You do not have permission to update this schedule.'
  )
  if (!auth.ok) return { error: auth.error }

  const adminClient = createAdminClient()
  const { error } = await adminClient
    .from('wallet_schedules')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', scheduleId)
    .eq('organization_id', organizationId)

  if (error) return { error: error.message }

  if (isActive) {
    await syncDueWalletSchedules(organizationId)
  }
  revalidateOrganizationSections(organizationId, ['schedules', 'records', 'accounts'])
  return { success: true }
}

export async function deleteWalletSchedule(
  organizationId: string,
  scheduleId: string
): Promise<{ success?: boolean; error?: string }> {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    'You do not have permission to delete this schedule.'
  )
  if (!auth.ok) return { error: auth.error }

  const adminClient = createAdminClient()
  const { error } = await adminClient
    .from('wallet_schedules')
    .delete()
    .eq('id', scheduleId)
    .eq('organization_id', organizationId)

  if (error) return { error: error.message }

  revalidateOrganizationSections(organizationId, ['schedules'])
  return { success: true }
}

export async function confirmVariableBillRun(input: {
  organizationId: string
  runId: string
  actualAmount: number
  accountId: string
  notes?: string | null
}): Promise<{ success?: boolean; transactionId?: string; error?: string }> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ['owner', 'admin'],
    'You do not have permission to confirm scheduled bills.'
  )
  if (!auth.ok) return { error: auth.error }

  const normalizedAmount = normalizeTransactionAmount(input.actualAmount)
  if (normalizedAmount === null) {
    return { error: 'Please enter a valid bill amount greater than 0.' }
  }

  const adminClient = createAdminClient()
  const { data, error } = await adminClient.rpc('confirm_variable_bill_run', {
    p_org_id: input.organizationId,
    p_run_id: input.runId,
    p_user_id: auth.user.id,
    p_actual_amount: normalizedAmount,
    p_account_id: input.accountId,
    p_notes: input.notes?.trim() || null,
  })

  if (error) {
    return { error: error.message }
  }

  const row = Array.isArray(data) ? data[0] : data
  revalidateOrganizationSections(input.organizationId, ['schedules', 'records', 'accounts'])
  return { success: true, transactionId: row?.transaction_id }
}

export async function skipVariableBillRun(
  organizationId: string,
  runId: string
): Promise<{ success?: boolean; error?: string }> {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    'You do not have permission to skip scheduled bills.'
  )
  if (!auth.ok) return { error: auth.error }

  const adminClient = createAdminClient()
  const { error } = await adminClient
    .from('wallet_schedule_runs')
    .update({ status: 'skipped', processed_at: new Date().toISOString() })
    .eq('id', runId)
    .eq('organization_id', organizationId)
    .eq('status', 'pending_confirmation')

  if (error) return { error: error.message }

  await adminClient
    .from('wallet_notifications')
    .update({ is_read: true })
    .eq('schedule_run_id', runId)
    .eq('user_id', auth.user.id)

  revalidateOrganizationSections(organizationId, ['schedules'])
  return { success: true }
}

export async function getWalletMonthlySpendingAverage(
  organizationId: string,
  schedules: WalletSchedule[]
): Promise<WalletMonthlyBaseline> {
  await requireOrgMembership(organizationId)
  const adminClient = createAdminClient()

  // Snap cutoff to the 1st of the month 5 months ago for an exact 6-calendar-month window
  const now = new Date()
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1))

  const { data } = await adminClient
    .from('transactions')
    .select('amount, category, occurred_at, created_at')
    .eq('organization_id', organizationId)
    .in('type', ['expense_personal', 'expense_business', 'expense'])
    .eq('is_initial', false)
    .gte('occurred_at', cutoff.toISOString())
    .limit(5000)

  // Exclude utang lending/repayment entries so receivables don't inflate monthly spending
  const spendingRows = (data || []).filter((row) => {
    const cat = (row.category || '').trim().toLowerCase()
    return cat !== 'utang (lent)' && cat !== 'utang paid'
  })

  const scheduleStats = computeMonthlyScheduleBaseline(schedules)
  const spendingStats = computeAvgMonthlySpending(spendingRows)

  return {
    ...scheduleStats,
    ...spendingStats,
  }
}
