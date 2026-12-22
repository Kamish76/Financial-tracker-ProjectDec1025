export type ScheduleKind = 'income' | 'bill'
export type BillMode = 'fixed_auto' | 'variable_prompt'
export type ScheduleFrequency = 'weekly' | 'biweekly' | 'semi_monthly' | 'monthly' | 'yearly'
export type ScheduleRunStatus = 'posted' | 'pending_confirmation' | 'skipped'
export type NotificationType =
  | 'income_received'
  | 'income_due_prompt'
  | 'bill_auto_paid'
  | 'bill_due_prompt'
  | 'utang_overdue'
export type UtangDirection = 'lent' | 'borrowed'
export type UtangStatus = 'open' | 'partial' | 'settled'

export interface WalletSchedule {
  id: string
  organization_id: string
  user_id: string
  kind: ScheduleKind
  bill_mode: BillMode
  title: string
  amount: number | null
  account_id: string | null
  account_name?: string | null
  category_id: string | null
  category: string | null
  notes: string | null
  frequency: ScheduleFrequency
  day_of_month: number | null
  second_day_of_month: number | null
  month_of_year: number | null
  next_due_date: string
  is_active: boolean
  last_processed_date: string | null
  created_at: string
  updated_at: string
}

export interface WalletScheduleRun {
  id: string
  schedule_id: string
  organization_id: string
  due_date: string
  status: ScheduleRunStatus
  expected_amount: number | null
  posted_amount: number | null
  transaction_id: string | null
  processed_at: string
  schedule_title?: string
  schedule_kind?: ScheduleKind
  schedule_account_id?: string | null
  schedule_account_name?: string | null
  schedule_category?: string | null
}

export interface WalletNotification {
  id: string
  organization_id: string
  user_id: string
  type: NotificationType
  title: string
  body: string
  action_url: string | null
  schedule_run_id: string | null
  utang_id: string | null
  is_read: boolean
  created_at: string
}

export interface WalletUtangPayment {
  id: string
  utang_id: string
  organization_id: string
  amount: number
  paid_at: string
  account_id: string | null
  account_name?: string | null
  transaction_id: string | null
  notes: string | null
  created_at: string
}

export interface WalletUtang {
  id: string
  organization_id: string
  user_id: string
  direction: UtangDirection
  person_name: string
  principal_amount: number
  paid_amount: number
  status: UtangStatus
  occurred_date: string
  due_date: string | null
  account_id: string | null
  account_name?: string | null
  initial_transaction_id: string | null
  notes: string | null
  created_at: string
  updated_at: string
  payments: WalletUtangPayment[]
}

export interface UtangSummary {
  totalOwedToMe: number
  totalIOwe: number
  netPosition: number
  openLentCount: number
  openBorrowedCount: number
  overdueCount: number
}

export type UtangHistoryEntryKind =
  | 'utang_lent'
  | 'utang_borrowed'
  | 'repayment_received'
  | 'repayment_paid'
  | 'legacy_tx'

export interface UtangHistoryEntry {
  id: string
  kind: UtangHistoryEntryKind
  amount: number
  signedDelta: number
  occurredAt: string
  title: string
  subtitle: string | null
  accountName: string | null
  sourceLabel: string
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function getManilaTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > getDaysInMonth(year, month)) {
    return null
  }
  return { year, month, day }
}

export function addDaysIso(iso: string, days: number): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return iso
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days))
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

/**
 * Mirrors SQL `compute_next_schedule_date` for client previews and unit tests.
 */
export function computeNextScheduleDate(
  currentIso: string,
  frequency: ScheduleFrequency,
  dayOfMonth?: number | null,
  secondDayOfMonth?: number | null,
  monthOfYear?: number | null
): string {
  const cur = parseIsoDate(currentIso)
  if (!cur) return currentIso

  if (frequency === 'weekly') {
    return addDaysIso(currentIso, 7)
  }
  if (frequency === 'biweekly') {
    return addDaysIso(currentIso, 14)
  }
  if (frequency === 'monthly') {
    const nextMonth = cur.month === 12 ? 1 : cur.month + 1
    const nextYear = cur.month === 12 ? cur.year + 1 : cur.year
    const targetDay = dayOfMonth ?? cur.day
    const clamped = Math.min(targetDay, getDaysInMonth(nextYear, nextMonth))
    return formatIsoDate(nextYear, nextMonth, clamped)
  }
  if (frequency === 'semi_monthly') {
    const raw1 = dayOfMonth ?? 15
    const raw2 = secondDayOfMonth ?? 30
    const d1 = Math.min(raw1, raw2)
    let d2 = Math.max(raw1, raw2)
    if (d1 === d2) {
      d2 = Math.min(d1 + 15, 31)
    }
    const lastDayCur = getDaysInMonth(cur.year, cur.month)
    const clampedD2 = Math.min(d2, lastDayCur)
    if (cur.day < clampedD2) {
      return formatIsoDate(cur.year, cur.month, clampedD2)
    }
    const nextMonth = cur.month === 12 ? 1 : cur.month + 1
    const nextYear = cur.month === 12 ? cur.year + 1 : cur.year
    const clampedD1 = Math.min(d1, getDaysInMonth(nextYear, nextMonth))
    return formatIsoDate(nextYear, nextMonth, clampedD1)
  }
  // yearly
  const targetYear = cur.year + 1
  const targetMonth = monthOfYear ?? cur.month
  const targetDay = dayOfMonth ?? cur.day
  const clamped = Math.min(targetDay, getDaysInMonth(targetYear, targetMonth))
  return formatIsoDate(targetYear, targetMonth, clamped)
}

export function formatFrequencyLabel(schedule: {
  frequency: ScheduleFrequency
  day_of_month?: number | null
  second_day_of_month?: number | null
}): string {
  switch (schedule.frequency) {
    case 'weekly':
      return 'Weekly'
    case 'biweekly':
      return 'Every 2 weeks'
    case 'semi_monthly': {
      const d1 = schedule.day_of_month ?? 15
      const d2 = schedule.second_day_of_month ?? 30
      return `Semi-monthly (${Math.min(d1, d2)} & ${Math.max(d1, d2)})`
    }
    case 'monthly':
      return schedule.day_of_month ? `Monthly (Day ${schedule.day_of_month})` : 'Monthly'
    case 'yearly':
      return 'Yearly'
  }
}

export function computeUtangSummary(
  items: Pick<WalletUtang, 'direction' | 'principal_amount' | 'paid_amount' | 'status' | 'due_date'>[],
  todayIso: string = getManilaTodayIso()
): UtangSummary {
  let totalOwedToMe = 0
  let totalIOwe = 0
  let openLentCount = 0
  let openBorrowedCount = 0
  let overdueCount = 0

  for (const item of items) {
    if (item.status === 'settled') continue
    const remaining = Math.max(0, Math.round((item.principal_amount - item.paid_amount) * 100) / 100)
    if (remaining <= 0) continue

    if (item.direction === 'lent') {
      totalOwedToMe += remaining
      openLentCount += 1
    } else {
      totalIOwe += remaining
      openBorrowedCount += 1
    }

    if (item.due_date && item.due_date <= todayIso) {
      overdueCount += 1
    }
  }

  totalOwedToMe = Math.round(totalOwedToMe * 100) / 100
  totalIOwe = Math.round(totalIOwe * 100) / 100

  return {
    totalOwedToMe,
    totalIOwe,
    netPosition: Math.round((totalOwedToMe - totalIOwe) * 100) / 100,
    openLentCount,
    openBorrowedCount,
    overdueCount,
  }
}

export function isMissingSchemaError(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false
  return (
    err.code === '42P01' ||
    err.code === '42883' ||
    err.code === 'PGRST202' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('does not exist')) ||
    Boolean(err.message?.includes('Could not find the table')) ||
    Boolean(err.message?.includes('Could not find the function'))
  )
}

export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export interface WalletMonthlyBaseline {
  minMonthlyEarn: number
  minMonthlyFixedBills: number
  estMonthlyVariableBills: number
  minMonthlySpend: number
  activeIncomeCount: number
  activeBillCount: number
  avgMonthlySpend: number
  monthsSampled: number
}

export function toMonthlyEquivalent(amount: number, frequency: ScheduleFrequency): number {
  switch (frequency) {
    case 'weekly':
      return (amount * 52) / 12
    case 'biweekly':
      return (amount * 26) / 12
    case 'semi_monthly':
      return amount * 2
    case 'monthly':
      return amount
    case 'yearly':
      return amount / 12
  }
}

export function computeMonthlyScheduleBaseline(
  schedules: Pick<WalletSchedule, 'kind' | 'bill_mode' | 'amount' | 'frequency' | 'is_active'>[]
): Omit<WalletMonthlyBaseline, 'avgMonthlySpend' | 'monthsSampled'> {
  let minMonthlyEarn = 0
  let minMonthlyFixedBills = 0
  let estMonthlyVariableBills = 0
  let activeIncomeCount = 0
  let activeBillCount = 0

  for (const s of schedules) {
    if (!s.is_active) continue
    const amt = s.amount && s.amount > 0 ? toMonthlyEquivalent(s.amount, s.frequency) : 0

    if (s.kind === 'income') {
      activeIncomeCount += 1
      minMonthlyEarn += amt
    } else {
      activeBillCount += 1
      if (s.bill_mode === 'fixed_auto') {
        minMonthlyFixedBills += amt
      } else {
        estMonthlyVariableBills += amt
      }
    }
  }

  minMonthlyEarn = Math.round(minMonthlyEarn * 100) / 100
  minMonthlyFixedBills = Math.round(minMonthlyFixedBills * 100) / 100
  estMonthlyVariableBills = Math.round(estMonthlyVariableBills * 100) / 100

  return {
    minMonthlyEarn,
    minMonthlyFixedBills,
    estMonthlyVariableBills,
    minMonthlySpend: Math.round((minMonthlyFixedBills + estMonthlyVariableBills) * 100) / 100,
    activeIncomeCount,
    activeBillCount,
  }
}

export function computeAvgMonthlySpending(
  expenses: { amount: number | null; occurred_at: string | null; created_at?: string | null }[]
): { avgMonthlySpend: number; monthsSampled: number } {
  const byMonth = new Map<string, number>()

  for (const row of expenses) {
    const amt = Number(row.amount ?? 0)
    if (!Number.isFinite(amt) || amt <= 0) continue
    const ts = row.occurred_at || row.created_at
    if (!ts) continue
    const d = new Date(ts)
    if (Number.isNaN(d.getTime())) continue
    const monthKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
    }).format(d)
    byMonth.set(monthKey, (byMonth.get(monthKey) ?? 0) + amt)
  }

  const monthsSampled = byMonth.size
  if (monthsSampled === 0) {
    return { avgMonthlySpend: 0, monthsSampled: 0 }
  }

  let total = 0
  for (const val of byMonth.values()) {
    total += val
  }

  return {
    avgMonthlySpend: Math.round((total / monthsSampled) * 100) / 100,
    monthsSampled,
  }
}
