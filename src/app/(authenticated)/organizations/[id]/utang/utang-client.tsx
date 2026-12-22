'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HandCoins,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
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
  createWalletUtang,
  deleteWalletUtang,
  getPersonUtangHistory,
  recordUtangPayment,
  updateWalletUtang,
} from '@/lib/wallet-utang'
import {
  computeUtangSummary,
  formatShortDate,
  getManilaTodayIso,
  type UtangDirection,
  type UtangHistoryEntry,
  type WalletUtang,
} from '@/lib/wallet-schedules-utils'

interface UtangClientProps {
  organizationId: string
  currency?: string
  canManage: boolean
  schemaReady: boolean
  initialItems: WalletUtang[]
  accounts: { id: string; name: string }[]
}

const REASON_TAGS = ['Rent', 'Food', 'Load', 'Split Bill', 'Emergency', 'Bills', 'Shopping']

export function UtangClient({
  organizationId,
  currency,
  canManage,
  schemaReady,
  initialItems,
  accounts,
}: UtangClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Lazy-loaded full history state for the selected person pill
  const [historyEntries, setHistoryEntries] = useState<UtangHistoryEntry[]>([])
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyLoading, setHistoryLoading] = useState(false)
  const historySentinelRef = useRef<HTMLDivElement | null>(null)
  const historyReqIdRef = useRef(0)

  // Add Utang dialog
  const [addOpen, setAddOpen] = useState(false)
  const [direction, setDirection] = useState<UtangDirection>('lent')
  const [personName, setPersonName] = useState('')
  const [amount, setAmount] = useState('')
  const [occurredDate, setOccurredDate] = useState(getManilaTodayIso())
  const [dueDate, setDueDate] = useState('')
  const [syncToWallet, setSyncToWallet] = useState(accounts.length > 0)
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [notes, setNotes] = useState('')

  // Record Payment dialog
  const [payItem, setPayItem] = useState<WalletUtang | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [paySyncToWallet, setPaySyncToWallet] = useState(accounts.length > 0)
  const [payAccountId, setPayAccountId] = useState(accounts[0]?.id ?? '')
  const [payNotes, setPayNotes] = useState('')

  // Edit Utang dialog
  const [editItem, setEditItem] = useState<WalletUtang | null>(null)
  const [editPerson, setEditPerson] = useState('')
  const [editDueDate, setEditDueDate] = useState('')
  const [editNotes, setEditNotes] = useState('')

  const todayIso = getManilaTodayIso()
  const summary = useMemo(() => computeUtangSummary(initialItems, todayIso), [initialItems, todayIso])

  const existingNames = useMemo(() => {
    const set = new Set<string>()
    for (const item of initialItems) set.add(item.person_name)
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [initialItems])

  const personChips = useMemo(() => {
    const map = new Map<
      string,
      { name: string; netOpen: number; openCount: number; totalCount: number; primaryDirection: UtangDirection }
    >()
    for (const item of initialItems) {
      const key = item.person_name.trim().toLowerCase()
      const remaining =
        item.status === 'settled'
          ? 0
          : Math.max(0, Math.round((item.principal_amount - item.paid_amount) * 100) / 100)
      const signed = item.direction === 'lent' ? remaining : -remaining
      const prev = map.get(key)
      if (prev) {
        prev.netOpen = Math.round((prev.netOpen + signed) * 100) / 100
        prev.openCount += remaining > 0 ? 1 : 0
        prev.totalCount += 1
      } else {
        map.set(key, {
          name: item.person_name.trim(),
          netOpen: signed,
          openCount: remaining > 0 ? 1 : 0,
          totalCount: 1,
          primaryDirection: item.direction,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.openCount > 0 && b.openCount === 0) return -1
      if (a.openCount === 0 && b.openCount > 0) return 1
      return Math.abs(b.netOpen) - Math.abs(a.netOpen)
    })
  }, [initialItems])

  const loadPersonHistoryPage = useCallback(
    async (person: string, offset: number, append: boolean) => {
      const reqId = ++historyReqIdRef.current
      setHistoryLoading(true)
      try {
        const res = await getPersonUtangHistory({
          organizationId,
          personName: person,
          offset,
          limit: 5,
        })
        if (reqId !== historyReqIdRef.current) return
        setHistoryEntries((prev) => (append ? [...prev, ...res.entries] : res.entries))
        setHistoryHasMore(res.hasMore)
        setHistoryTotal(res.totalCount)
      } finally {
        if (reqId === historyReqIdRef.current) {
          setHistoryLoading(false)
        }
      }
    },
    [organizationId]
  )

  useEffect(() => {
    if (!selectedPerson) {
      historyReqIdRef.current += 1
      setHistoryEntries([])
      setHistoryHasMore(false)
      setHistoryTotal(0)
      setHistoryLoading(false)
      return
    }
    void loadPersonHistoryPage(selectedPerson, 0, false)
  }, [selectedPerson, initialItems, loadPersonHistoryPage])

  useEffect(() => {
    if (!selectedPerson || !historyHasMore || historyLoading) return
    const sentinel = historySentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadPersonHistoryPage(selectedPerson, historyEntries.length, true)
        }
      },
      { rootMargin: '120px' }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [selectedPerson, historyHasMore, historyLoading, historyEntries.length, loadPersonHistoryPage])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const personKey = selectedPerson?.trim().toLowerCase() ?? null
    return initialItems.filter((i) => {
      if (personKey && i.person_name.trim().toLowerCase() !== personKey) {
        return false
      }
      if (!q) return true
      return (
        i.person_name.toLowerCase().includes(q) ||
        (i.notes ?? '').toLowerCase().includes(q)
      )
    })
  }, [initialItems, searchQuery, selectedPerson])

  const openLent = filteredItems.filter((i) => i.direction === 'lent' && i.status !== 'settled')
  const openBorrowed = filteredItems.filter((i) => i.direction === 'borrowed' && i.status !== 'settled')
  const settledItems = filteredItems.filter((i) => i.status === 'settled')

  const openAddDialog = (presetDirection: UtangDirection, presetPerson?: string) => {
    setErrorMsg(null)
    setDirection(presetDirection)
    setPersonName(presetPerson ?? '')
    setAmount('')
    setOccurredDate(getManilaTodayIso())
    setDueDate('')
    setSyncToWallet(accounts.length > 0)
    setAccountId(accounts[0]?.id ?? '')
    setNotes('')
    setAddOpen(true)
  }

  const toggleReasonTag = (tag: string) => {
    setNotes((prev) => {
      const parts = prev
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const idx = parts.findIndex((p) => p.toLowerCase() === tag.toLowerCase())
      if (idx >= 0) {
        parts.splice(idx, 1)
      } else {
        parts.push(tag)
      }
      return parts.join(', ')
    })
  }

  const handleCreateUtang = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    const parsedAmount = Number(amount)
    if (!personName.trim()) {
      setErrorMsg('Please enter the person’s name.')
      return
    }
    if (!parsedAmount || parsedAmount <= 0) {
      setErrorMsg('Amount must be greater than 0.')
      return
    }
    if (syncToWallet && !accountId) {
      setErrorMsg('Please select a sub-account or turn off Wallet Sync.')
      return
    }

    startTransition(async () => {
      const res = await createWalletUtang({
        organizationId,
        direction,
        personName,
        amount: parsedAmount,
        occurredDate,
        dueDate: dueDate || null,
        syncToWallet,
        accountId: syncToWallet ? accountId : null,
        notes: notes.trim() || null,
      })
      if (res.error) {
        setErrorMsg(res.error)
        return
      }
      setAddOpen(false)
      router.refresh()
    })
  }

  const openPayDialog = (item: WalletUtang) => {
    const remaining = Math.max(0, Math.round((item.principal_amount - item.paid_amount) * 100) / 100)
    setErrorMsg(null)
    setPayItem(item)
    setPayAmount(String(remaining))
    setPaySyncToWallet(accounts.length > 0)
    setPayAccountId(item.account_id || accounts[0]?.id || '')
    setPayNotes('')
  }

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payItem) return
    setErrorMsg(null)

    const parsed = Number(payAmount)
    if (!parsed || parsed <= 0) {
      setErrorMsg('Payment amount must be greater than 0.')
      return
    }
    if (paySyncToWallet && !payAccountId) {
      setErrorMsg('Please select a sub-account or turn off Wallet Sync.')
      return
    }

    startTransition(async () => {
      const res = await recordUtangPayment({
        organizationId,
        utangId: payItem.id,
        amount: parsed,
        syncToWallet: paySyncToWallet,
        accountId: paySyncToWallet ? payAccountId : null,
        notes: payNotes.trim() || null,
      })
      if (res.error) {
        setErrorMsg(res.error)
        return
      }
      setPayItem(null)
      router.refresh()
    })
  }

  const openEditDialog = (item: WalletUtang) => {
    setErrorMsg(null)
    setEditItem(item)
    setEditPerson(item.person_name)
    setEditDueDate(item.due_date ?? '')
    setEditNotes(item.notes ?? '')
  }

  const handleUpdateUtang = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editItem) return
    setErrorMsg(null)

    startTransition(async () => {
      const res = await updateWalletUtang({
        organizationId,
        utangId: editItem.id,
        personName: editPerson,
        dueDate: editDueDate || null,
        notes: editNotes.trim() || null,
      })
      if (res.error) {
        setErrorMsg(res.error)
        return
      }
      setEditItem(null)
      router.refresh()
    })
  }

  const handleDeleteUtang = (item: WalletUtang) => {
    if (
      !window.confirm(
        `Delete utang record for "${item.person_name}"? Any wallet transactions already posted will remain in your transaction history.`
      )
    ) {
      return
    }
    startTransition(async () => {
      await deleteWalletUtang(organizationId, item.id)
      router.refresh()
    })
  }

  if (!schemaReady) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Database Migration Required</CardTitle>
          <CardDescription>
            Apply <code>supabase/migrations/025_wallet_schedules_notifications_utang.sql</code> to your Supabase database to enable the Utang Tracker.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const renderCards = (list: WalletUtang[], emptyText: string) => {
    if (list.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {emptyText}
        </div>
      )
    }

    return (
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((item) => {
          const remaining = Math.max(
            0,
            Math.round((item.principal_amount - item.paid_amount) * 100) / 100
          )
          const pct = Math.min(100, Math.round((item.paid_amount / item.principal_amount) * 100))
          const isOverdue =
            item.status !== 'settled' && Boolean(item.due_date && item.due_date <= todayIso)
          const isExpanded = Boolean(expandedIds[item.id])

          return (
            <Card key={item.id} className={item.status === 'settled' ? 'opacity-75' : ''}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-base truncate">{item.person_name}</CardTitle>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          item.direction === 'lent'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {item.direction === 'lent' ? 'Owes you' : 'You owe'}
                      </span>
                      {item.status === 'settled' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          Settled
                        </span>
                      )}
                      {isOverdue && (
                        <span className="rounded-full bg-rose-100 dark:bg-rose-950/70 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          Overdue
                        </span>
                      )}
                    </div>
                    <CardDescription className="text-xs">
                      Date: {formatShortDate(item.occurred_date)}
                      {item.due_date ? ` • Due: ${formatShortDate(item.due_date)}` : ''}
                      {item.account_name ? ` • ${item.account_name}` : ' • Tracker only'}
                    </CardDescription>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-base font-semibold ${
                        item.status === 'settled'
                          ? 'text-muted-foreground line-through'
                          : item.direction === 'lent'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatCurrency(item.status === 'settled' ? item.principal_amount : remaining, currency)}
                    </p>
                    {item.paid_amount > 0 && item.status !== 'settled' && (
                      <p className="text-[11px] text-muted-foreground">
                        of {formatCurrency(item.principal_amount, currency)}
                      </p>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-0 space-y-3">
                {/* Repayment Progress Bar */}
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        item.direction === 'lent' ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>Paid: {formatCurrency(item.paid_amount, currency)}</span>
                    <span>{pct}%</span>
                  </div>
                </div>

                {item.notes && (
                  <p className="text-xs text-muted-foreground bg-muted/40 rounded-md px-2.5 py-1.5">
                    {item.notes}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="flex items-center gap-1.5">
                    {canManage && item.status !== 'settled' && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() => openPayDialog(item)}
                      >
                        <HandCoins className="h-3.5 w-3.5 mr-1.5" />
                        Record Payment
                      </Button>
                    )}
                    {item.payments.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-xs"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                      >
                        {item.payments.length}{' '}
                        {item.payments.length === 1 ? 'payment' : 'payments'}
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5 ml-1" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 ml-1" />
                        )}
                      </Button>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2"
                        disabled={isPending}
                        onClick={() => openAddDialog(item.direction, item.person_name)}
                        title={`Add another utang for ${item.person_name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2"
                        disabled={isPending}
                        onClick={() => openEditDialog(item)}
                        title="Edit utang"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-destructive hover:text-destructive"
                        disabled={isPending}
                        onClick={() => handleDeleteUtang(item)}
                        title="Delete utang"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                {isExpanded && item.payments.length > 0 && (
                  <div className="border-t pt-2.5 space-y-1.5">
                    {item.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
                      >
                        <span className="truncate">
                          {new Date(p.paid_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {p.account_name ? ` • ${p.account_name}` : ''}
                          {p.notes ? ` • ${p.notes}` : ''}
                        </span>
                        <span className="font-medium text-foreground shrink-0">
                          {formatCurrency(p.amount, currency)}
                        </span>
                      </div>
                    ))}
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
      {/* KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Owed to Me (Lent)</CardDescription>
            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.totalOwedToMe, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            {summary.openLentCount} active {summary.openLentCount === 1 ? 'record' : 'records'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>I Owe (Borrowed)</CardDescription>
            <CardTitle className="text-2xl text-rose-600 dark:text-rose-400">
              {formatCurrency(summary.totalIOwe, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            {summary.openBorrowedCount} active {summary.openBorrowedCount === 1 ? 'record' : 'records'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Utang Position</CardDescription>
            <CardTitle className="text-2xl">
              {summary.netPosition >= 0 ? '+' : ''}
              {formatCurrency(summary.netPosition, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            {summary.overdueCount > 0
              ? `${summary.overdueCount} overdue`
              : 'All due dates on track'}
          </CardContent>
        </Card>
      </div>

      {/* Action & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => openAddDialog('lent')}>
              <ArrowUpRight className="h-4 w-4 mr-1.5" />
              Someone Borrowed From Me
            </Button>
            <Button type="button" variant="outline" onClick={() => openAddDialog('borrowed')}>
              <ArrowDownLeft className="h-4 w-4 mr-1.5" />
              I Borrowed Money
            </Button>
          </div>
        )}

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by person or note..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Clickable Person Chips */}
      {personChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedPerson(null)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              selectedPerson === null
                ? 'border-accent-strong bg-accent-strong text-white'
                : 'border-border bg-card text-foreground hover:bg-muted'
            }`}
          >
            All People
          </button>
          {personChips.map((chip) => {
            const isSelected = selectedPerson?.toLowerCase() === chip.name.toLowerCase()
            const isPositive = chip.netOpen >= 0
            return (
              <button
                key={chip.name}
                type="button"
                onClick={() => setSelectedPerson(isSelected ? null : chip.name)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-accent-strong bg-accent-strong text-white'
                    : 'border-border bg-card text-foreground hover:bg-muted'
                }`}
              >
                <span>{chip.name}</span>
                <span
                  className={
                    isSelected
                      ? 'text-white/90'
                      : chip.openCount === 0
                      ? 'text-muted-foreground'
                      : isPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {chip.openCount === 0
                    ? 'Settled'
                    : formatCurrency(Math.abs(chip.netOpen), currency)}
                </span>
              </button>
            )
          })}
          {canManage && selectedPerson && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 rounded-full px-2.5 text-xs"
              onClick={() => {
                const chip = personChips.find(
                  (c) => c.name.toLowerCase() === selectedPerson.toLowerCase()
                )
                openAddDialog(chip?.primaryDirection ?? 'lent', selectedPerson)
              }}
            >
              <Plus className="h-3 w-3 mr-1" />
              Add for {selectedPerson}
            </Button>
          )}
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="lent" className="w-full">
        <TabsList>
          <TabsTrigger value="lent">Owed to Me ({openLent.length})</TabsTrigger>
          <TabsTrigger value="borrowed">I Owe ({openBorrowed.length})</TabsTrigger>
          <TabsTrigger value="settled">Settled ({settledItems.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="lent" className="mt-4">
          {renderCards(openLent, 'Nobody owes you money right now.')}
        </TabsContent>
        <TabsContent value="borrowed" className="mt-4">
          {renderCards(openBorrowed, 'You have no open borrowed balances.')}
        </TabsContent>
        <TabsContent value="settled" className="mt-4">
          {renderCards(settledItems, 'No settled utang records yet.')}
        </TabsContent>
      </Tabs>

      {/* Lazy-Loaded Full History for Selected Person Pill */}
      {selectedPerson && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-accent-strong" />
                <CardTitle className="text-base">{selectedPerson}&apos;s Full Utang History</CardTitle>
              </div>
              <span className="text-xs text-muted-foreground">
                Showing {historyEntries.length} of {historyTotal}
              </span>
            </div>
            <CardDescription className="text-xs">
              Includes utang records, repayments, and historical sub-account transactions. Scroll down to load more.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {historyEntries.length === 0 && !historyLoading ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No transactions found for {selectedPerson}.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {historyEntries.map((entry) => {
                  const isPositive = entry.signedDelta >= 0
                  return (
                    <div
                      key={entry.id}
                      className="py-3 flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium truncate">{entry.title}</p>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {entry.sourceLabel}
                          </span>
                        </div>
                        {entry.subtitle && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {entry.subtitle}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(entry.occurredAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {entry.accountName && entry.kind !== 'legacy_tx'
                            ? ` • ${entry.accountName}`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`font-semibold shrink-0 ${
                          entry.kind === 'repayment_received'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : entry.kind === 'repayment_paid'
                            ? 'text-rose-600 dark:text-rose-400'
                            : isPositive
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isPositive ? '+' : '-'} {formatCurrency(entry.amount, currency)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Infinite-scroll sentinel + manual fallback */}
            <div ref={historySentinelRef} className="pt-3 flex items-center justify-center">
              {historyLoading ? (
                <div className="inline-flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading more history...
                </div>
              ) : historyHasMore ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs"
                  onClick={() =>
                    void loadPersonHistoryPage(selectedPerson, historyEntries.length, true)
                  }
                >
                  Load 5 more
                </Button>
              ) : historyEntries.length > 0 ? (
                <p className="text-[11px] text-muted-foreground py-1">End of history</p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Add Utang Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record New Utang</DialogTitle>
            <DialogDescription>
              Keep track of who owes you or who you owe, with optional wallet balance sync.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateUtang} className="space-y-4">
            {errorMsg && (
              <p role="alert" className="text-sm text-destructive">
                {errorMsg}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={direction === 'lent' ? 'default' : 'outline'}
                onClick={() => setDirection('lent')}
              >
                <Plus className="h-4 w-4 mr-1" />
                Lent (Owes Me)
              </Button>
              <Button
                type="button"
                variant={direction === 'borrowed' ? 'default' : 'outline'}
                onClick={() => setDirection('borrowed')}
              >
                Borrowed (I Owe)
              </Button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="utang-person">Person Name</Label>
                <Input
                  id="utang-person"
                  list="utang-person-list"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="e.g. Juan, Maria"
                  required
                />
                <datalist id="utang-person-list">
                  {existingNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="utang-amount">Amount</Label>
                <Input
                  id="utang-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="utang-date">Date</Label>
                <Input
                  id="utang-date"
                  type="date"
                  value={occurredDate}
                  onChange={(e) => setOccurredDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="utang-due">Due Date (Optional)</Label>
                <Input
                  id="utang-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-lg border p-3 space-y-3 bg-muted/30">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToWallet}
                  onChange={(e) => setSyncToWallet(e.target.checked)}
                  disabled={accounts.length === 0}
                  className="mt-1 h-4 w-4 rounded border-border"
                />
                <span className="text-sm">
                  <span className="font-medium block">Update Wallet Sub-Account Balance</span>
                  <span className="text-xs text-muted-foreground">
                    {direction === 'lent'
                      ? 'Deducts from the selected sub-account now. Turn OFF if logging an existing/past utang.'
                      : 'Adds to the selected sub-account now. Turn OFF if logging an existing/past debt.'}
                  </span>
                </span>
              </label>

              {syncToWallet && accounts.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="utang-account">Sub-Account</Label>
                  <select
                    id="utang-account"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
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
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="utang-notes">Reason / Notes (Optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {REASON_TAGS.map((tag) => {
                  const active = notes
                    .split(',')
                    .map((s) => s.trim().toLowerCase())
                    .includes(tag.toLowerCase())
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleReasonTag(tag)}
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-accent-strong bg-accent-strong text-white'
                          : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                      }`}
                    >
                      {tag}
                    </button>
                  )
                })}
              </div>
              <Input
                id="utang-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tap tags above or type a note..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : 'Save Utang'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Repayment Dialog */}
      <Dialog open={Boolean(payItem)} onOpenChange={(o) => !o && setPayItem(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              {payItem?.direction === 'lent'
                ? `Payment received from ${payItem.person_name}.`
                : `Payment made to ${payItem?.person_name}.`}
            </DialogDescription>
          </DialogHeader>

          {payItem && (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              {errorMsg && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMsg}
                </p>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pay-amount">Payment Amount</Label>
                  <button
                    type="button"
                    className="text-xs text-accent-strong hover:underline cursor-pointer"
                    onClick={() =>
                      setPayAmount(
                        String(
                          Math.max(
                            0,
                            Math.round((payItem.principal_amount - payItem.paid_amount) * 100) / 100
                          )
                        )
                      )
                    }
                  >
                    Pay full remaining (
                    {formatCurrency(
                      Math.max(0, payItem.principal_amount - payItem.paid_amount),
                      currency
                    )}
                    )
                  </button>
                </div>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={Math.max(
                    0.01,
                    Math.round((payItem.principal_amount - payItem.paid_amount) * 100) / 100
                  )}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                />
              </div>

              <div className="rounded-lg border p-3 space-y-3 bg-muted/30">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paySyncToWallet}
                    onChange={(e) => setPaySyncToWallet(e.target.checked)}
                    disabled={accounts.length === 0}
                    className="mt-1 h-4 w-4 rounded border-border"
                  />
                  <span className="text-sm">
                    <span className="font-medium block">Update Wallet Sub-Account Balance</span>
                    <span className="text-xs text-muted-foreground">
                      {payItem.direction === 'lent'
                        ? 'Adds repayment back to your sub-account.'
                        : 'Deducts repayment from your sub-account.'}
                    </span>
                  </span>
                </label>

                {paySyncToWallet && accounts.length > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-account">Sub-Account</Label>
                    <select
                      id="pay-account"
                      value={payAccountId}
                      onChange={(e) => setPayAccountId(e.target.value)}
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
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-notes">Notes (Optional)</Label>
                <Input
                  id="pay-notes"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="e.g. Partial payment via GCash"
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPayItem(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? 'Recording...' : 'Confirm Payment'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Utang Dialog */}
      <Dialog open={Boolean(editItem)} onOpenChange={(o) => !o && setEditItem(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Utang Details</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleUpdateUtang} className="space-y-4">
            {errorMsg && (
              <p role="alert" className="text-sm text-destructive">
                {errorMsg}
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="edit-person">Person Name</Label>
              <Input
                id="edit-person"
                value={editPerson}
                onChange={(e) => setEditPerson(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-due">Due Date (Optional)</Label>
              <Input
                id="edit-due"
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-notes">Notes</Label>
              <Input
                id="edit-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditItem(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
