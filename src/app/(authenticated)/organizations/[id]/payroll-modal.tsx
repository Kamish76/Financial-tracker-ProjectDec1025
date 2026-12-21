'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Banknote,
  CalendarClock,
  Check,
  Pause,
  Play,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatCurrency, formatLocalDateInput } from '@/lib/utils'
import {
  deleteSalarySchedule,
  getPayrollContext,
  recordSalaryPayout,
  toggleSalarySchedule,
  upsertSalarySchedule,
  type PayrollMemberOption,
  type PayrollScheduleItem,
} from './payroll-actions'

type PayrollModalProps = {
  isOpen: boolean
  onClose: () => void
  organizationId: string
  currency?: string
}

export function PayrollModal({
  isOpen,
  onClose,
  organizationId,
  currency,
}: PayrollModalProps) {
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<'payout' | 'schedules'>('payout')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [currentUserId, setCurrentUserId] = useState('')
  const [members, setMembers] = useState<PayrollMemberOption[]>([])
  const [schedules, setSchedules] = useState<PayrollScheduleItem[]>([])
  const [externalPayees, setExternalPayees] = useState<string[]>([])

  // Payout form state
  const [recipientType, setRecipientType] = useState<'member' | 'external'>('member')
  const [recipientUserId, setRecipientUserId] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [fundedByUserId, setFundedByUserId] = useState('')
  const [amount, setAmount] = useState('')
  const [occurredAt, setOccurredAt] = useState(() => formatLocalDateInput(new Date().toISOString()))
  const [appliesToAccrual, setAppliesToAccrual] = useState(false)
  const [notes, setNotes] = useState('')

  // Schedule form state
  const [schedMemberId, setSchedMemberId] = useState('')
  const [schedAmount, setSchedAmount] = useState('')
  const [schedPayDay, setSchedPayDay] = useState('1')

  const loadContext = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const ctx = await getPayrollContext(organizationId)
      if (ctx.error) {
        setError(ctx.error)
        return
      }
      setCurrentUserId(ctx.currentUserId)
      setMembers(ctx.members)
      setSchedules(ctx.schedules)
      setExternalPayees(ctx.externalPayees)

      setRecipientUserId((prev) => prev || ctx.currentUserId || ctx.members[0]?.user_id || '')
      setFundedByUserId((prev) => prev || ctx.currentUserId || ctx.members[0]?.user_id || '')
      setSchedMemberId((prev) => prev || ctx.currentUserId || ctx.members[0]?.user_id || '')
    } catch {
      setError('Failed to load payroll data')
    } finally {
      setLoading(false)
    }
  }, [organizationId])

  useEffect(() => {
    if (isOpen) {
      setError(null)
      setSuccessMsg(null)
      setOccurredAt(formatLocalDateInput(new Date().toISOString()))
      void loadContext()
    }
  }, [isOpen, loadContext])

  const selectedMember = useMemo(
    () => members.find((m) => m.user_id === recipientUserId) ?? null,
    [members, recipientUserId]
  )

  const selectedAccruedBalance = selectedMember?.accruedSalaryBalance ?? 0

  useEffect(() => {
    if (recipientType !== 'member' || selectedAccruedBalance <= 0) {
      setAppliesToAccrual(false)
    }
  }, [recipientType, selectedAccruedBalance])

  const handlePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid salary amount greater than 0')
      return
    }

    if (recipientType === 'member' && appliesToAccrual && parsedAmount > selectedAccruedBalance) {
      setError(
        `Amount exceeds accrued reserve (${formatCurrency(selectedAccruedBalance, currency)}). Uncheck "Deduct from reserve" for an extra/ad-hoc payout.`
      )
      return
    }

    setSubmitting(true)
    try {
      const res = await recordSalaryPayout({
        organizationId,
        recipientType,
        recipientUserId: recipientType === 'member' ? recipientUserId : null,
        recipientName: recipientType === 'external' ? recipientName : null,
        fundedByUserId: fundedByUserId || currentUserId,
        amount: parsedAmount,
        occurredAt: `${occurredAt}T12:00:00`,
        appliesToAccrual: recipientType === 'member' ? appliesToAccrual : false,
        notes,
      })

      if ('error' in res && res.error) {
        setError(res.error)
        return
      }

      setAmount('')
      setNotes('')
      setRecipientName('')
      setAppliesToAccrual(false)
      setSuccessMsg('Salary recorded under operating expenses (Salary).')
      router.refresh()
      await loadContext()
    } finally {
      setSubmitting(false)
    }
  }

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    const parsedAmount = Number(schedAmount)
    const parsedDay = Number(schedPayDay)
    if (!schedMemberId) {
      setError('Select a member for the monthly schedule')
      return
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid monthly salary amount')
      return
    }

    setSubmitting(true)
    try {
      const res = await upsertSalarySchedule({
        organizationId,
        memberUserId: schedMemberId,
        monthlyAmount: parsedAmount,
        payDay: parsedDay,
        isActive: true,
      })
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      setSchedAmount('')
      setSuccessMsg('Monthly salary schedule saved. Accruals stay in reserve until claimed.')
      router.refresh()
      await loadContext()
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleSchedule = async (schedule: PayrollScheduleItem) => {
    setError(null)
    setSuccessMsg(null)
    setSubmitting(true)
    try {
      const res = await toggleSalarySchedule(organizationId, schedule.id, !schedule.is_active)
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      router.refresh()
      await loadContext()
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteSchedule = async (schedule: PayrollScheduleItem) => {
    setError(null)
    setSuccessMsg(null)
    setSubmitting(true)
    try {
      const res = await deleteSalarySchedule(organizationId, schedule.id)
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      router.refresh()
      await loadContext()
    } finally {
      setSubmitting(false)
    }
  }

  const jumpToClaimReserve = (memberId: string, reserveAmount: number) => {
    setRecipientType('member')
    setRecipientUserId(memberId)
    setAppliesToAccrual(true)
    setAmount(String(reserveAmount))
    setNotes('Claimed from accrued salary reserve')
    setError(null)
    setSuccessMsg(null)
    setActiveTab('payout')
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Payroll &amp; Salary
          </DialogTitle>
          <DialogDescription>
            Record event or monthly salary as a business expense without touching partner capital.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
            <Check className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as 'payout' | 'schedules')
            setError(null)
            setSuccessMsg(null)
          }}
        >
          <TabsList className="grid w-full grid-cols-2 h-10 p-1 bg-muted/70 border border-border/60">
            <TabsTrigger
              value="payout"
              className="gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              <Banknote className="h-4 w-4" />
              Pay Salary
            </TabsTrigger>
            <TabsTrigger
              value="schedules"
              className="gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              <CalendarClock className="h-4 w-4" />
              Monthly Schedules
            </TabsTrigger>
          </TabsList>

          <TabsContent value="payout" className="space-y-4 pt-3">
            <form onSubmit={handlePayoutSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Who is receiving this salary?</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={recipientType === 'member' ? 'default' : 'outline'}
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setRecipientType('member')}
                  >
                    <Users className="h-4 w-4" />
                    Org Member
                  </Button>
                  <Button
                    type="button"
                    variant={recipientType === 'external' ? 'default' : 'outline'}
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setRecipientType('external')}
                  >
                    <UserPlus className="h-4 w-4" />
                    External / One-Off Hire
                  </Button>
                </div>
              </div>

              {recipientType === 'member' ? (
                <div className="space-y-2">
                  <Label htmlFor="salary-member">Member</Label>
                  <Select
                    value={recipientUserId}
                    onValueChange={setRecipientUserId}
                    disabled={loading || members.length === 0}
                  >
                    <SelectTrigger id="salary-member">
                      <SelectValue placeholder={loading ? 'Loading members...' : 'Select member'} />
                    </SelectTrigger>
                    <SelectContent>
                      {members.map((m) => (
                        <SelectItem key={m.user_id} value={m.user_id}>
                          {m.full_name || m.email || m.user_id}
                          {m.accruedSalaryBalance > 0
                            ? ` (Reserve: ${formatCurrency(m.accruedSalaryBalance, currency)})`
                            : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {selectedAccruedBalance > 0 && (
                    <div className="rounded-lg border border-amber-300/60 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-amber-900 dark:text-amber-200">
                          Accrued Salary Reserve: {formatCurrency(selectedAccruedBalance, currency)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => {
                            setAppliesToAccrual(true)
                            setAmount(String(selectedAccruedBalance))
                          }}
                        >
                          Claim full
                        </Button>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          className="rounded border-border"
                          checked={appliesToAccrual}
                          onChange={(e) => setAppliesToAccrual(e.target.checked)}
                        />
                        <span>Deduct this payout from accrued salary reserve</span>
                      </label>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="salary-external-name">Hire / Recipient Name</Label>
                  <Input
                    id="salary-external-name"
                    placeholder="e.g., Jake, Kyla, Rojan..."
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    required
                  />
                  {externalPayees.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {externalPayees.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setRecipientName(name)}
                          className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs text-foreground hover:bg-muted transition-colors"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="salary-amount">Amount</Label>
                  <Input
                    id="salary-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="salary-date">Date</Label>
                  <Input
                    id="salary-date"
                    type="date"
                    value={occurredAt}
                    onChange={(e) => setOccurredAt(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="salary-paid-by">Paid From (Business Cash Holder)</Label>
                <Select
                  value={fundedByUserId}
                  onValueChange={setFundedByUserId}
                  disabled={loading || members.length === 0}
                >
                  <SelectTrigger id="salary-paid-by">
                    <SelectValue placeholder="Select who handed out business cash" />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.full_name || m.email || m.user_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="salary-notes">Notes / Event (Optional)</Label>
                <Input
                  id="salary-notes"
                  placeholder="e.g., Weekender pop-up handler, delivery, monthly pay"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                  Close
                </Button>
                <Button type="submit" disabled={submitting || loading}>
                  {submitting ? 'Recording...' : 'Record Salary Expense'}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="schedules" className="space-y-4 pt-3">
            <div className="rounded-lg border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
              Scheduled salaries accrue into each member&apos;s <strong>Salary Reserve</strong> each month.
              They do <strong>not</strong> deduct from Cash on Hand until claimed, and can be paused anytime.
            </div>

            {schedules.length > 0 && (
              <div className="space-y-2">
                {schedules.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col gap-2 rounded-lg border border-border/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-foreground">{s.member_name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            s.is_active
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {s.is_active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatCurrency(s.monthly_amount, currency)} / month · Day {s.pay_day}
                        {s.accruedSalaryBalance > 0 && (
                          <span className="ml-2 font-medium text-amber-700 dark:text-amber-400">
                            · Reserve: {formatCurrency(s.accruedSalaryBalance, currency)}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {s.accruedSalaryBalance > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-7 px-2 text-xs"
                          onClick={() => jumpToClaimReserve(s.member_user_id, s.accruedSalaryBalance)}
                        >
                          Claim
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs gap-1"
                        disabled={submitting}
                        onClick={() => handleToggleSchedule(s)}
                      >
                        {s.is_active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        {s.is_active ? 'Pause' : 'Enable'}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={submitting}
                        aria-label={`Delete schedule for ${s.member_name}`}
                        onClick={() => handleDeleteSchedule(s)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleScheduleSubmit} className="space-y-3 rounded-lg border p-3">
              <p className="text-xs font-medium text-foreground">Add or Update Monthly Schedule</p>
              <div className="space-y-2">
                <Label htmlFor="sched-member">Member</Label>
                <Select value={schedMemberId} onValueChange={setSchedMemberId} disabled={loading}>
                  <SelectTrigger id="sched-member">
                    <SelectValue placeholder="Select member" />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.full_name || m.email || m.user_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="sched-amount">Monthly Amount</Label>
                  <Input
                    id="sched-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="e.g., 5000"
                    value={schedAmount}
                    onChange={(e) => setSchedAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sched-day">Accrual Day (1–28)</Label>
                  <Input
                    id="sched-day"
                    type="number"
                    min="1"
                    max="28"
                    value={schedPayDay}
                    onChange={(e) => setSchedPayDay(e.target.value)}
                    required
                  />
                </div>
              </div>

              <Button type="submit" size="sm" className="w-full" disabled={submitting || loading}>
                {submitting ? 'Saving...' : 'Save Monthly Schedule'}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
