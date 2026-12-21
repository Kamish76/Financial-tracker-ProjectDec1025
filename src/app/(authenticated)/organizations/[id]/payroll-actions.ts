'use server'

import { createAdminClient } from '@/lib/supabase/server'
import { authorizeOrgAction } from '@/lib/auth/guards'
import { getOrCreateCategory } from '@/lib/categories'
import { computeSalaryReserveByUser, type SalaryLedgerRow } from '@/lib/finance'
import { revalidateOrganizationSections } from '@/lib/revalidation'
import { normalizeTransactionAmount } from '@/lib/utils'

export type PayrollMemberOption = {
  user_id: string
  full_name: string | null
  email: string | null
  role: string | null
  accruedSalaryBalance: number
}

export type PayrollScheduleItem = {
  id: string
  member_user_id: string
  member_name: string
  monthly_amount: number
  pay_day: number
  is_active: boolean
  last_accrued_month: string | null
  accruedSalaryBalance: number
}

export type PayrollContextResult = {
  currentUserId: string
  members: PayrollMemberOption[]
  schedules: PayrollScheduleItem[]
  externalPayees: string[]
  error?: string
}

type OrgAdminClient = ReturnType<typeof createAdminClient>

async function verifyOrgMemberOrOwner(
  admin: OrgAdminClient,
  organizationId: string,
  userId: string
): Promise<boolean> {
  const [{ data: org }, { data: member }] = await Promise.all([
    admin
      .from('organizations')
      .select('owner_id')
      .eq('id', organizationId)
      .eq('owner_id', userId)
      .maybeSingle(),
    admin
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle(),
  ])
  return Boolean(org || member)
}

// shortcut: defaults to Asia/Manila; add an organizations.timezone column when multi-region orgs use monthly schedules
function getBusinessDateParts(now = new Date()): { yearMonth: string; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? String(now.getUTCFullYear())
  const month = parts.find((p) => p.type === 'month')?.value ?? String(now.getUTCMonth() + 1).padStart(2, '0')
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? now.getUTCDate())
  return { yearMonth: `${year}-${month}`, day }
}

export async function getPayrollContext(organizationId: string): Promise<PayrollContextResult> {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin', 'member'],
    'You do not have access to this organization'
  )
  if ('error' in auth) {
    return {
      currentUserId: '',
      members: [],
      schedules: [],
      externalPayees: [],
      error: auth.error,
    }
  }

  const admin = createAdminClient()

  // Idempotently process any due monthly salary accruals for this org
  const { error: accrualError } = await admin.rpc('process_due_salary_accruals', {
    p_org_id: organizationId,
  })
  if (accrualError) {
    console.warn('[PAYROLL] process_due_salary_accruals warning:', accrualError.message)
  }

  const [membersRes, emailsRes, schedulesRes, ledgerRes] = await Promise.all([
    admin
      .from('organization_members')
      .select('user_id, role, is_active, profiles!organization_members_user_id_fkey(full_name)')
      .eq('organization_id', organizationId)
      .eq('is_active', true),
    admin.rpc('get_org_member_emails', { p_org_id: organizationId }),
    admin
      .from('salary_schedules')
      .select('id, member_user_id, monthly_amount, pay_day, is_active, last_accrued_month')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true }),
    admin
      .from('salary_ledger')
      .select('entry_type, recipient_user_id, recipient_name, amount, applies_to_accrual')
      .eq('organization_id', organizationId)
      .limit(10000),
  ])

  const emailByUserId: Record<string, string | null> = {}
  if (!emailsRes.error && Array.isArray(emailsRes.data)) {
    for (const row of emailsRes.data as Array<{ user_id: string; email: string | null }>) {
      emailByUserId[row.user_id] = row.email
    }
  }

  const ledgerRows = (ledgerRes.error ? [] : ledgerRes.data || []) as Array<
    SalaryLedgerRow & { recipient_name?: string | null }
  >
  const reserveByUser = computeSalaryReserveByUser(ledgerRows)

  const externalNameSet = new Set<string>()
  for (const row of ledgerRows) {
    if (!row.recipient_user_id && row.recipient_name?.trim()) {
      externalNameSet.add(row.recipient_name.trim())
    }
  }

  const rawMembers = (membersRes.data || []) as Array<{
    user_id: string
    role: string | null
    profiles?: { full_name?: string | null } | Array<{ full_name?: string | null }> | null
  }>

  const members: PayrollMemberOption[] = rawMembers.map((m) => {
    const profileEntry = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles
    return {
      user_id: m.user_id,
      full_name: profileEntry?.full_name ?? null,
      email: emailByUserId[m.user_id] ?? null,
      role: m.role ?? null,
      accruedSalaryBalance: reserveByUser[m.user_id] ?? 0,
    }
  })

  const memberNameById = new Map(
    members.map((m) => [m.user_id, m.full_name || m.email || m.user_id])
  )

  const rawSchedules = (schedulesRes.error ? [] : schedulesRes.data || []) as Array<{
    id: string
    member_user_id: string
    monthly_amount: number | string
    pay_day: number
    is_active: boolean
    last_accrued_month: string | null
  }>

  const schedules: PayrollScheduleItem[] = rawSchedules.map((s) => ({
    id: s.id,
    member_user_id: s.member_user_id,
    member_name: memberNameById.get(s.member_user_id) ?? s.member_user_id,
    monthly_amount: Number(s.monthly_amount ?? 0),
    pay_day: Number(s.pay_day ?? 1),
    is_active: Boolean(s.is_active),
    last_accrued_month: s.last_accrued_month ?? null,
    accruedSalaryBalance: reserveByUser[s.member_user_id] ?? 0,
  }))

  return {
    currentUserId: auth.user.id,
    members,
    schedules,
    externalPayees: Array.from(externalNameSet).sort((a, b) => a.localeCompare(b)),
  }
}

export interface RecordSalaryPayoutInput {
  organizationId: string
  recipientType: 'member' | 'external'
  recipientUserId?: string | null
  recipientName?: string | null
  fundedByUserId?: string | null
  amount: number
  occurredAt: string
  appliesToAccrual?: boolean
  notes?: string
}

export async function recordSalaryPayout(input: RecordSalaryPayoutInput) {
  const {
    organizationId,
    recipientType,
    recipientUserId,
    recipientName,
    fundedByUserId,
    amount,
    occurredAt,
    appliesToAccrual = false,
    notes,
  } = input

  if (!organizationId) return { error: 'Organization is required' }

  const normalizedAmount = normalizeTransactionAmount(amount)
  if (normalizedAmount === null || normalizedAmount <= 0) {
    return { error: 'Salary amount must be greater than 0' }
  }

  const occurredDate = new Date(occurredAt)
  if (!occurredAt || Number.isNaN(occurredDate.getTime())) {
    return { error: 'Valid date is required' }
  }

  const cleanExternalName = recipientName?.trim() || null
  if (recipientType === 'member' && !recipientUserId) {
    return { error: 'Please select an organization member' }
  }
  if (recipientType === 'external' && !cleanExternalName) {
    return { error: 'Please enter the recipient name' }
  }

  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    "You don't have permission to record salary payouts"
  )
  if ('error' in auth) return auth

  const admin = createAdminClient()
  const effectiveFundedBy = fundedByUserId || auth.user.id

  if (effectiveFundedBy !== auth.user.id) {
    const validFunder = await verifyOrgMemberOrOwner(admin, organizationId, effectiveFundedBy)
    if (!validFunder) {
      return { error: 'Selected cash holder is not an active member of this organization' }
    }
  }

  if (recipientType === 'member' && recipientUserId) {
    const validRecipient = await verifyOrgMemberOrOwner(admin, organizationId, recipientUserId)
    if (!validRecipient) {
      return { error: 'Selected recipient is not an active member of this organization' }
    }
  }

  const categoryId = await getOrCreateCategory(organizationId, 'Salary', 'expense')

  const { data, error } = await admin.rpc('record_salary_payout', {
    p_org_id: organizationId,
    p_actor_user_id: auth.user.id,
    p_funded_by_user_id: effectiveFundedBy,
    p_recipient_user_id: recipientType === 'member' ? recipientUserId! : null,
    p_recipient_name: recipientType === 'external' ? cleanExternalName : null,
    p_amount: normalizedAmount,
    p_occurred_at: occurredDate.toISOString(),
    p_category_id: categoryId,
    p_applies_to_accrual: recipientType === 'member' ? Boolean(appliesToAccrual) : false,
    p_notes: notes?.trim() || null,
  })

  if (error) {
    console.error('[PAYROLL] record_salary_payout RPC error:', error.message)
    return { error: error.message || 'Unable to record salary payout right now' }
  }

  const result = data as { success?: boolean; error?: string; transaction_id?: string } | null
  if (!result?.success) {
    return { error: result?.error || 'Unable to record salary payout' }
  }

  revalidateOrganizationSections(organizationId, ['records', 'settings', 'settings/holdings'])
  return { success: true, transactionId: result.transaction_id }
}

export interface UpsertSalaryScheduleInput {
  organizationId: string
  memberUserId: string
  monthlyAmount: number
  payDay: number
  isActive?: boolean
}

export async function upsertSalarySchedule(input: UpsertSalaryScheduleInput) {
  const { organizationId, memberUserId, monthlyAmount, payDay, isActive = true } = input

  if (!organizationId || !memberUserId) {
    return { error: 'Organization and member are required' }
  }

  const normalizedAmount = normalizeTransactionAmount(monthlyAmount)
  if (normalizedAmount === null || normalizedAmount <= 0) {
    return { error: 'Monthly salary must be greater than 0' }
  }

  const clampedDay = Math.trunc(payDay)
  if (!Number.isFinite(clampedDay) || clampedDay < 1 || clampedDay > 28) {
    return { error: 'Pay day must be between 1 and 28' }
  }

  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    "You don't have permission to manage salary schedules"
  )
  if ('error' in auth) return auth

  const admin = createAdminClient()

  const validMember = await verifyOrgMemberOrOwner(admin, organizationId, memberUserId)
  if (!validMember) {
    return { error: 'Selected member is not an active member of this organization' }
  }

  // Forward-only: if creating a new schedule whose pay day is today or already passed this month,
  // mark this month as skipped so it begins accruing next month without surprise same-day/retroactive accrual.
  const { data: existing } = await admin
    .from('salary_schedules')
    .select('id, last_accrued_month')
    .eq('organization_id', organizationId)
    .eq('member_user_id', memberUserId)
    .maybeSingle()

  const { yearMonth: currentMonth, day: currentDay } = getBusinessDateParts()
  const defaultLastMonth =
    !existing && clampedDay <= currentDay ? currentMonth : existing?.last_accrued_month ?? null

  const { error } = await admin.from('salary_schedules').upsert(
    {
      organization_id: organizationId,
      member_user_id: memberUserId,
      monthly_amount: normalizedAmount,
      pay_day: clampedDay,
      is_active: isActive,
      last_accrued_month: defaultLastMonth,
      created_by: auth.user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id,member_user_id' }
  )

  if (error) {
    console.error('[PAYROLL] upsertSalarySchedule error:', error.message)
    return { error: 'Unable to save salary schedule right now' }
  }

  revalidateOrganizationSections(organizationId, ['records', 'settings'])
  return { success: true }
}

export async function toggleSalarySchedule(
  organizationId: string,
  scheduleId: string,
  isActive: boolean
) {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    "You don't have permission to manage salary schedules"
  )
  if ('error' in auth) return auth

  const admin = createAdminClient()
  const { error } = await admin
    .from('salary_schedules')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', scheduleId)
    .eq('organization_id', organizationId)

  if (error) {
    console.error('[PAYROLL] toggleSalarySchedule error:', error.message)
    return { error: 'Unable to update schedule status' }
  }

  revalidateOrganizationSections(organizationId, ['records', 'settings'])
  return { success: true }
}

export async function deleteSalarySchedule(organizationId: string, scheduleId: string) {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    "You don't have permission to delete salary schedules"
  )
  if ('error' in auth) return auth

  const admin = createAdminClient()
  const { error } = await admin
    .from('salary_schedules')
    .delete()
    .eq('id', scheduleId)
    .eq('organization_id', organizationId)

  if (error) {
    console.error('[PAYROLL] deleteSalarySchedule error:', error.message)
    return { error: 'Unable to delete salary schedule' }
  }

  revalidateOrganizationSections(organizationId, ['records', 'settings'])
  return { success: true }
}
