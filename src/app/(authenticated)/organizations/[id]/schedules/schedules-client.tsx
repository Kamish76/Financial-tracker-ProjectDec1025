'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  SkipForward,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatCurrency } from '@/lib/utils'
import {
  confirmVariableBillRun,
  deleteWalletSchedule,
  saveWalletSchedule,
  skipVariableBillRun,
  toggleWalletScheduleActive,
} from '@/lib/wallet-schedules'
import {
  formatFrequencyLabel,
  formatShortDate,
  getManilaTodayIso,
  type BillMode,
  type ScheduleFrequency,
  type ScheduleKind,
  type WalletMonthlyBaseline,
  type WalletSchedule,
  type WalletScheduleRun,
} from '@/lib/wallet-schedules-utils'

interface SchedulesClientProps {
  organizationId: string
  currency?: string
  canManage: boolean
  schemaReady: boolean
  initialSchedules: WalletSchedule[]
  initialPendingRuns: WalletScheduleRun[]
  initialRecentRuns: WalletScheduleRun[]
  monthlyBaseline: WalletMonthlyBaseline | null
  accounts: { id: string; name: string }[]
  categories: { income: string[]; expense: string[] }
}

const FREQUENCY_OPTIONS: { value: ScheduleFrequency; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Bi-weekly (Every 2 weeks)' },
  { value: 'semi_monthly', label: 'Semi-monthly (e.g. 15th & 30th)' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

export function SchedulesClient({
  organizationId,
  currency,
  canManage,
  schemaReady,
  initialSchedules,
  initialPendingRuns,
  initialRecentRuns,
  monthlyBaseline,
  accounts,
  categories,
}: SchedulesClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Add / Edit modal state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [kind, setKind] = useState<ScheduleKind>('income')
  const [billMode, setBillMode] = useState<BillMode>('fixed_auto')
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [category, setCategory] = useState('')
  const [frequency, setFrequency] = useState<ScheduleFrequency>('monthly')
  const [dayOfMonth, setDayOfMonth] = useState('15')
  const [secondDayOfMonth, setSecondDayOfMonth] = useState('30')
  const [nextDueDate, setNextDueDate] = useState(getManilaTodayIso())
  const [notes, setNotes] = useState('')

  // Confirm variable bill modal state
  const [confirmRun, setConfirmRun] = useState<WalletScheduleRun | null>(null)
  const [actualAmount, setActualAmount] = useState('')
  const [confirmAccountId, setConfirmAccountId] = useState(accounts[0]?.id ?? '')
  const [confirmNotes, setConfirmNotes] = useState('')

  const openCreateDialog = (presetKind: ScheduleKind) => {
    setErrorMsg(null)
    setEditingId(null)
    setKind(presetKind)
    setBillMode(presetKind === 'income' ? 'fixed_auto' : 'fixed_auto')
    setTitle('')
    setAmount('')
    setAccountId(accounts[0]?.id ?? '')
    setCategory(presetKind === 'income' ? 'Salary' : 'Bills')
    setFrequency('monthly')
    const today = getManilaTodayIso()
    setNextDueDate(today)
    setDayOfMonth(String(Number(today.split('-')[2] || 15)))
    setSecondDayOfMonth('30')
    setNotes('')
    setDialogOpen(true)
  }

  const openEditDialog = (sched: WalletSchedule) => {
    setErrorMsg(null)
    setEditingId(sched.id)
    setKind(sched.kind)
    setBillMode(sched.bill_mode)
    setTitle(sched.title)
    setAmount(sched.amount !== null ? String(sched.amount) : '')
    setAccountId(sched.account_id ?? '')
    setCategory(sched.category ?? '')
    setFrequency(sched.frequency)
    setDayOfMonth(String(sched.day_of_month ?? 15))
    setSecondDayOfMonth(String(sched.second_day_of_month ?? 30))
    setNextDueDate(sched.next_due_date)
    setNotes(sched.notes ?? '')
    setDialogOpen(true)
  }

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    const effectiveBillMode: BillMode = billMode
    const parsedAmount = amount.trim() ? Number(amount) : null

    if (effectiveBillMode === 'fixed_auto' && (!parsedAmount || parsedAmount <= 0)) {
      setErrorMsg('Please enter an amount greater than 0.')
      return
    }
    if (effectiveBillMode === 'fixed_auto' && !accountId) {
      setErrorMsg('Please select a sub-account for auto-posted schedules.')
      return
    }

    startTransition(async () => {
      const res = await saveWalletSchedule({
        organizationId,
        scheduleId: editingId ?? undefined,
        kind,
        billMode: effectiveBillMode,
        title,
        amount: parsedAmount,
        accountId: accountId || null,
        category: category.trim() || null,
        notes: notes.trim() || null,
        frequency,
        dayOfMonth: frequency === 'semi_monthly' ? Number(dayOfMonth) || 15 : undefined,
        secondDayOfMonth: frequency === 'semi_monthly' ? Number(secondDayOfMonth) || 30 : null,
        nextDueDate,
      })

      if (res.error) {
        setErrorMsg(res.error)
        return
      }
      setDialogOpen(false)
      router.refresh()
    })
  }

  const handleToggleActive = (sched: WalletSchedule) => {
    startTransition(async () => {
      await toggleWalletScheduleActive(organizationId, sched.id, !sched.is_active)
      router.refresh()
    })
  }

  const handleDelete = (sched: WalletSchedule) => {
    if (!window.confirm(`Delete scheduled ${sched.kind} "${sched.title}"? Past posted transactions will not be deleted.`)) {
      return
    }
    startTransition(async () => {
      await deleteWalletSchedule(organizationId, sched.id)
      router.refresh()
    })
  }

  const openConfirmModal = (run: WalletScheduleRun) => {
    setErrorMsg(null)
    setConfirmRun(run)
    setActualAmount(run.expected_amount ? String(run.expected_amount) : '')
    setConfirmAccountId(run.schedule_account_id || accounts[0]?.id || '')
    setConfirmNotes('')
  }

  const handleConfirmBill = (e: React.FormEvent) => {
    e.preventDefault()
    if (!confirmRun) return
    setErrorMsg(null)

    const parsed = Number(actualAmount)
    if (!parsed || parsed <= 0) {
      setErrorMsg('Please enter the actual bill amount.')
      return
    }

    startTransition(async () => {
      const res = await confirmVariableBillRun({
        organizationId,
        runId: confirmRun.id,
        actualAmount: parsed,
        accountId: confirmAccountId,
        notes: confirmNotes.trim() || null,
      })
      if (res.error) {
        setErrorMsg(res.error)
        return
      }
      setConfirmRun(null)
      router.refresh()
    })
  }

  const handleSkipRun = (run: WalletScheduleRun) => {
    startTransition(async () => {
      await skipVariableBillRun(organizationId, run.id)
      router.refresh()
    })
  }

  if (!schemaReady) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Database Migration Required</CardTitle>
          <CardDescription>
            Apply <code>supabase/migrations/025_wallet_schedules_notifications_utang.sql</code> to your Supabase database to enable Scheduled Income, Bills, and Notifications.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const incomeSchedules = initialSchedules.filter((s) => s.kind === 'income')
  const billSchedules = initialSchedules.filter((s) => s.kind === 'bill')

  const renderScheduleList = (list: WalletSchedule[], emptyText: string) => {
    if (list.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {emptyText}
        </div>
      )
    }

    return (
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((sched) => {
          const isIncome = sched.kind === 'income'
          const isVariable = sched.bill_mode === 'variable_prompt'
          return (
            <Card key={sched.id} className={!sched.is_active ? 'opacity-65' : ''}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-base truncate">{sched.title}</CardTitle>
                      {isIncome ? (
                        isVariable ? (
                          <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            Income (Confirm First)
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            Auto Income
                          </span>
                        )
                      ) : isVariable ? (
                        <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          Variable Bill (Prompt)
                        </span>
                      ) : (
                        <span className="rounded-full bg-sky-100 dark:bg-sky-950/60 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                          Auto-Deduct Bill
                        </span>
                      )}
                      {!sched.is_active && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          Paused
                        </span>
                      )}
                    </div>
                    <CardDescription className="text-xs">
                      {formatFrequencyLabel(sched)} • {sched.account_name || 'Choose on confirm'}
                      {sched.category ? ` • ${sched.category}` : ''}
                    </CardDescription>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-base font-semibold ${
                        isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {sched.amount !== null
                        ? `${isIncome ? '+' : '-'} ${formatCurrency(sched.amount, currency)}`
                        : 'Variable'}
                    </p>
                    {isVariable && sched.amount !== null && (
                      <p className="text-[11px] text-muted-foreground">est.</p>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">
                  Next due: <strong className="text-foreground">{formatShortDate(sched.next_due_date)}</strong>
                </span>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2"
                      disabled={isPending}
                      onClick={() => handleToggleActive(sched)}
                      title={sched.is_active ? 'Pause schedule' : 'Resume schedule'}
                    >
                      {sched.is_active ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2"
                      disabled={isPending}
                      onClick={() => openEditDialog(sched)}
                      title="Edit schedule"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-destructive hover:text-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(sched)}
                      title="Delete schedule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Monthly Cashflow Baseline KPI Strip */}
      {monthlyBaseline && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Min. Monthly Earn</CardDescription>
              <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatCurrency(monthlyBaseline.minMonthlyEarn, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground">
              From {monthlyBaseline.activeIncomeCount}{' '}
              {monthlyBaseline.activeIncomeCount === 1 ? 'active income schedule' : 'active income schedules'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Min. Monthly Spend (Bills)</CardDescription>
              <CardTitle className="text-2xl text-rose-600 dark:text-rose-400 tabular-nums">
                {formatCurrency(monthlyBaseline.minMonthlySpend, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground">
              {monthlyBaseline.estMonthlyVariableBills > 0
                ? `Fixed ${formatCurrency(monthlyBaseline.minMonthlyFixedBills, currency)} · Est. variable ${formatCurrency(monthlyBaseline.estMonthlyVariableBills, currency)}`
                : `From ${monthlyBaseline.activeBillCount} ${monthlyBaseline.activeBillCount === 1 ? 'active bill' : 'active bills'}`}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Avg. Monthly Spending</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {formatCurrency(monthlyBaseline.avgMonthlySpend, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground">
              {monthlyBaseline.monthsSampled > 0
                ? `Actual avg across last ${monthlyBaseline.monthsSampled} ${monthlyBaseline.monthsSampled === 1 ? 'month' : 'months'}`
                : 'No expense history in last 6 months'}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Action Bar */}
      {canManage && (
        <div className="flex flex-wrap gap-2.5">
          <Button type="button" onClick={() => openCreateDialog('income')} disabled={accounts.length === 0}>
            <TrendingUp className="h-4 w-4 mr-2" />
            Add Scheduled Income
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => openCreateDialog('bill')}
            disabled={accounts.length === 0}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Scheduled Bill
          </Button>
        </div>
      )}

      {accounts.length === 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-sm">
          Create at least one manual (non-linked) Wallet Sub-Account before adding schedules.
        </div>
      )}

      {/* Pending Confirmation Queue (Confirm-First Income & Variable Bills) */}
      {initialPendingRuns.length > 0 && (
        <Card className="border-amber-500/50 bg-amber-50/40 dark:bg-amber-950/20">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <CardTitle className="text-lg">Awaiting Your Confirmation</CardTitle>
            </div>
            <CardDescription>
              Confirm received allowances/incomes or enter actual amounts for variable bills before they update your balance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {initialPendingRuns.map((run) => {
              const isIncomeRun = run.schedule_kind === 'income'
              return (
                <div
                  key={run.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border bg-card p-3.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm">{run.schedule_title}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          isIncomeRun
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {isIncomeRun ? 'Did you receive this?' : 'Variable Bill'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Due {formatShortDate(run.due_date)}
                      {run.schedule_account_name ? ` • ${run.schedule_account_name}` : ''}
                      {run.expected_amount
                        ? ` • ${isIncomeRun ? 'Expected' : 'Est.'} ${formatCurrency(run.expected_amount, currency)}`
                        : ''}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() => openConfirmModal(run)}
                      >
                        <Zap className="h-3.5 w-3.5 mr-1.5" />
                        {isIncomeRun ? 'Confirm Received' : 'Enter Amount & Pay'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => handleSkipRun(run)}
                      >
                        <SkipForward className="h-3.5 w-3.5 mr-1" />
                        Skip
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Schedules Tabs */}
      <Tabs defaultValue="all" className="w-full">
        <TabsList>
          <TabsTrigger value="all">All ({initialSchedules.length})</TabsTrigger>
          <TabsTrigger value="income">Income ({incomeSchedules.length})</TabsTrigger>
          <TabsTrigger value="bills">Bills ({billSchedules.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="all" className="mt-4">
          {renderScheduleList(
            initialSchedules,
            'No scheduled income or bills yet. Add your salary, subscriptions, or utility reminders above.'
          )}
        </TabsContent>
        <TabsContent value="income" className="mt-4">
          {renderScheduleList(
            incomeSchedules,
            'No scheduled income yet. Add recurring salary or allowance to auto-credit your sub-account.'
          )}
        </TabsContent>
        <TabsContent value="bills" className="mt-4">
          {renderScheduleList(
            billSchedules,
            'No scheduled bills yet. Add fixed subscriptions (auto-deduct) or variable utilities (prompt).'
          )}
        </TabsContent>
      </Tabs>

      {/* Recent Execution History */}
      {initialRecentRuns.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Recent Schedule Activity</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border/60">
            {initialRecentRuns.map((run) => (
              <div key={run.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">{run.schedule_title}</p>
                  <p className="text-xs text-muted-foreground">
                    Due {formatShortDate(run.due_date)} •{' '}
                    {run.status === 'posted' ? 'Posted' : 'Skipped'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {run.status === 'posted' && run.posted_amount !== null ? (
                    <span
                      className={`font-semibold ${
                        run.schedule_kind === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {run.schedule_kind === 'income' ? '+' : '-'}{' '}
                      {formatCurrency(run.posted_amount, currency)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Skipped</span>
                  )}
                  {run.status === 'posted' && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Schedule Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId
                ? `Edit Scheduled ${kind === 'income' ? 'Income' : 'Bill'}`
                : `New Scheduled ${kind === 'income' ? 'Income' : 'Bill'}`}
            </DialogTitle>
            <DialogDescription>
              {kind === 'income'
                ? 'Automatically adds income to your sub-account on each due date and sends an in-app notification.'
                : 'Choose Auto-Deduct for fixed subscriptions or Variable Prompt for bills like electricity and water.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSchedule} className="space-y-4">
            {errorMsg && (
              <p role="alert" className="text-sm text-destructive">
                {errorMsg}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={kind === 'income' ? 'default' : 'outline'}
                onClick={() => setKind('income')}
              >
                Scheduled Income
              </Button>
              <Button
                type="button"
                variant={kind === 'bill' ? 'default' : 'outline'}
                onClick={() => setKind('bill')}
              >
                Scheduled Bill
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label>{kind === 'income' ? 'Confirmation Mode' : 'Bill Type'}</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBillMode('fixed_auto')
                    if (!accountId && accounts[0]?.id) setAccountId(accounts[0].id)
                  }}
                  className={`rounded-md border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                    billMode === 'fixed_auto'
                      ? 'border-accent-strong bg-muted font-medium'
                      : 'border-border hover:bg-muted/50'
                  }`}
                >
                  <p className="font-semibold text-sm">
                    {kind === 'income' ? 'Auto-Add' : 'Fixed Subscription'}
                  </p>
                  <p className="text-muted-foreground mt-0.5">
                    {kind === 'income'
                      ? 'Adds to balance automatically on due date'
                      : 'Auto-deducts exact amount'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setBillMode('variable_prompt')}
                  className={`rounded-md border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                    billMode === 'variable_prompt'
                      ? 'border-accent-strong bg-muted font-medium'
                      : 'border-border hover:bg-muted/50'
                  }`}
                >
                  <p className="font-semibold text-sm">
                    {kind === 'income' ? 'Ask Before Adding' : 'Variable Utility Bill'}
                  </p>
                  <p className="text-muted-foreground mt-0.5">
                    {kind === 'income'
                      ? 'Notifies you & waits for confirmation'
                      : 'Prompts you for actual amount'}
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sched-title">Title</Label>
              <Input
                id="sched-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'income'
                    ? 'e.g. Monthly Salary, Freelance Retainer'
                    : billMode === 'variable_prompt'
                    ? 'e.g. Meralco Electricity, Water Bill'
                    : 'e.g. Netflix, Spotify, Fiber Internet'
                }
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-amount">
                  {billMode === 'variable_prompt'
                    ? kind === 'income'
                      ? 'Expected Amount (Optional)'
                      : 'Estimated Amount (Optional)'
                    : 'Amount'}
                </Label>
                <Input
                  id="sched-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required={billMode === 'fixed_auto'}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-account">
                  {billMode === 'variable_prompt'
                    ? 'Wallet Sub-Account (Optional)'
                    : 'Wallet Sub-Account'}
                </Label>
                <select
                  id="sched-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  required={billMode === 'fixed_auto'}
                >
                  {billMode === 'variable_prompt' && (
                    <option value="">Not set — choose when confirming</option>
                  )}
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-freq">Frequency</Label>
                <select
                  id="sched-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as ScheduleFrequency)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-due">Next Due Date</Label>
                <Input
                  id="sched-due"
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  required
                />
              </div>
            </div>

            {frequency === 'semi_monthly' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sched-d1">1st Day of Month</Label>
                  <Input
                    id="sched-d1"
                    type="number"
                    min={1}
                    max={31}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sched-d2">2nd Day of Month</Label>
                  <Input
                    id="sched-d2"
                    type="number"
                    min={1}
                    max={31}
                    value={secondDayOfMonth}
                    onChange={(e) => setSecondDayOfMonth(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-category">Category</Label>
                <Input
                  id="sched-category"
                  list="sched-category-list"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={kind === 'income' ? 'Salary' : 'Bills'}
                />
                <datalist id="sched-category-list">
                  {(kind === 'income' ? categories.income : categories.expense).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-notes">Notes (Optional)</Label>
                <Input
                  id="sched-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : editingId ? 'Save Changes' : 'Create Schedule'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Pending Income / Variable Bill Dialog */}
      <Dialog open={Boolean(confirmRun)} onOpenChange={(o) => !o && setConfirmRun(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmRun?.schedule_kind === 'income'
                ? 'Confirm Income Received'
                : 'Confirm Bill Payment'}
            </DialogTitle>
            <DialogDescription>
              {confirmRun?.schedule_kind === 'income' ? (
                <>
                  Confirm the amount received for <strong>{confirmRun?.schedule_title}</strong> (due{' '}
                  {confirmRun ? formatShortDate(confirmRun.due_date) : ''}) to add it to your balance.
                </>
              ) : (
                <>
                  Enter the actual amount for <strong>{confirmRun?.schedule_title}</strong> (due{' '}
                  {confirmRun ? formatShortDate(confirmRun.due_date) : ''}).
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmBill} className="space-y-4">
            {errorMsg && (
              <p role="alert" className="text-sm text-destructive">
                {errorMsg}
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="confirm-amount">
                {confirmRun?.schedule_kind === 'income' ? 'Amount Received' : 'Actual Bill Amount'}
              </Label>
              <Input
                id="confirm-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={actualAmount}
                onChange={(e) => setActualAmount(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-account">
                {confirmRun?.schedule_kind === 'income'
                  ? 'Add To Sub-Account'
                  : 'Pay From Sub-Account'}
              </Label>
              <select
                id="confirm-account"
                value={confirmAccountId}
                onChange={(e) => setConfirmAccountId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                required
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-notes">Notes (Optional)</Label>
              <Input
                id="confirm-notes"
                value={confirmNotes}
                onChange={(e) => setConfirmNotes(e.target.value)}
                placeholder={
                  confirmRun?.schedule_kind === 'income'
                    ? 'e.g. Sent via GCash'
                    : 'e.g. Receipt # or meter reading'
                }
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirmRun(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? 'Saving...'
                  : confirmRun?.schedule_kind === 'income'
                  ? 'Confirm & Add to Balance'
                  : 'Record Payment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
