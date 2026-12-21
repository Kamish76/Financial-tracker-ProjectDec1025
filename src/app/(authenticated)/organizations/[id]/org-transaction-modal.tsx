'use client'

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  X,
  Check,
  Building2,
  User,
  Tag,
  Delete,
  Calendar,
  Clock,
  RefreshCw,
  Plus,
  AlertCircle,
  Briefcase,
  Settings2,
  Wallet,
  ChevronDown,
} from 'lucide-react'

import { addIncome, addExpense, createRefund } from './actions'
import { getUserMirrorableWalletAccounts } from '@/lib/wallet-accounts'
import type { MirrorWalletContext } from '@/lib/wallet-types'
import { ManageCategoriesDialog } from './settings/manage-categories-dialog'
import { getOrganizationCategoriesByType } from '@/lib/categories'
import {
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/lib/category-constants'
import { isWalletOrganization } from '@/lib/wallet'
import { supabase } from '@/lib/supabaseClient'
import { formatCurrency, evaluateMathExpression, formatLocalDateInput } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type OrgTransactionTab = 'income' | 'expense' | 'refund'

type OrgTransactionModalProps = {
  isOpen: boolean
  onClose: () => void
  organizationId: string
  organizationDescription?: string | null
  currency?: string
  initialTab?: OrgTransactionTab
  initialCategories?: {
    income: string[]
    expense: string[]
  }
  initialMirrorContext?: MirrorWalletContext | null
  onTransactionAdded?: () => void
}

function resolveCategories(initial?: { income: string[]; expense: string[] }) {
  return {
    income: initial?.income && initial.income.length > 0 ? initial.income : DEFAULT_INCOME_CATEGORIES,
    expense: initial?.expense && initial.expense.length > 0 ? initial.expense : DEFAULT_EXPENSE_CATEGORIES,
  }
}

function readStoredMirrorAccountId(
  organizationId: string,
  ctx: MirrorWalletContext | null
): string {
  if (!ctx) return ''
  try {
    const stored = localStorage.getItem(`org_mirror_wallet_${organizationId}`)
    if (stored && ctx.accounts.some((acc) => acc.id === stored)) {
      return stored
    }
  } catch {
    // Ignore storage access errors
  }
  return ''
}

export function OrgTransactionModal({
  isOpen,
  onClose,
  organizationId,
  organizationDescription,
  currency,
  initialTab = 'expense',
  initialCategories,
  initialMirrorContext,
  onTransactionAdded,
}: OrgTransactionModalProps) {
  const router = useRouter()
  const modalRef = useRef<HTMLDivElement>(null)
  const previousFocusedElementRef = useRef<HTMLElement | null>(null)
  const hasUserSelectedCategoryRef = useRef<boolean>(false)
  const isWallet = isWalletOrganization(organizationDescription)

  const [activeTab, setActiveTab] = useState<OrgTransactionTab>(initialTab)
  const activeTabRef = useRef<OrgTransactionTab>(activeTab)
  const [fundedByType, setFundedByType] = useState<'business' | 'personal'>('business')
  const [fundedByUserId, setFundedByUserId] = useState<string | null>(null)
  const [expenseType, setExpenseType] = useState<'business' | 'personal'>(
    isWallet ? 'personal' : 'business'
  )

  const [orgCategories, setOrgCategories] = useState<{
    income: string[]
    expense: string[]
  }>(() => resolveCategories(initialCategories))
  const [category, setCategory] = useState<string>(() => {
    const resolved = resolveCategories(initialCategories)
    return initialTab === 'income'
      ? resolved.income[0] || 'Salary'
      : resolved.expense[0] || 'Food & Dining'
  })
  const [customCategoryInput, setCustomCategoryInput] = useState<string>('')

  const [categoryMenuOpen, setCategoryMenuOpen] = useState<boolean>(false)
  const [mirrorContext, setMirrorContext] = useState<MirrorWalletContext | null>(
    () => initialMirrorContext ?? null
  )
  const [mirrorWalletAccountId, setMirrorWalletAccountId] = useState<string>('')
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState<boolean>(false)
  const [notes, setNotes] = useState<string>('')
  const [displayExpr, setDisplayExpr] = useState<string>('0')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [showRefundConfirm, setShowRefundConfirm] = useState<boolean>(false)

  const [txDate, setTxDate] = useState<string>(
    () => formatLocalDateInput(new Date().toISOString())
  )
  const [txTime, setTxTime] = useState<string>(
    () => new Date().toTimeString().split(' ')[0].substring(0, 5)
  )

  // Lock body scroll and manage focus when modal is open
  useEffect(() => {
    if (!isOpen) return

    previousFocusedElementRef.current = document.activeElement as HTMLElement | null
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const timer = setTimeout(() => {
      if (modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
        )
        if (focusable.length > 0) {
          focusable[0].focus()
        } else {
          modalRef.current.focus()
        }
      }
    }, 0)

    return () => {
      clearTimeout(timer)
      document.body.style.overflow = originalOverflow
      if (
        previousFocusedElementRef.current &&
        typeof previousFocusedElementRef.current.focus === 'function'
      ) {
        previousFocusedElementRef.current.focus()
      }
    }
  }, [isOpen])

  useEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  // Sync server-prefetched props when router.refresh() updates them while modal is closed
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isOpen && initialCategories) {
      setOrgCategories(resolveCategories(initialCategories))
    }
  }, [isOpen, initialCategories])

  useEffect(() => {
    if (!isOpen && initialMirrorContext !== undefined) {
      setMirrorContext(initialMirrorContext)
    }
  }, [isOpen, initialMirrorContext])
  /* eslint-enable react-hooks/set-state-in-effect */

  const applyFetchedCategories = useCallback(
    (
      res: {
        income: Array<{ display_name?: string; normalized_name: string }>
        expense: Array<{ display_name?: string; normalized_name: string }>
      },
      fallbackIfMissing = false
    ) => {
      const incomeNames = res.income.map((c) => c.display_name || c.normalized_name)
      const expenseNames = res.expense.map((c) => c.display_name || c.normalized_name)
      const nextCategories = {
        income: incomeNames.length > 0 ? incomeNames : DEFAULT_INCOME_CATEGORIES,
        expense: expenseNames.length > 0 ? expenseNames : DEFAULT_EXPENSE_CATEGORIES,
      }
      setOrgCategories(nextCategories)

      const tab = activeTabRef.current
      if (tab === 'income') {
        setCategory((prev) =>
          !hasUserSelectedCategoryRef.current ||
          (fallbackIfMissing && !nextCategories.income.includes(prev))
            ? nextCategories.income[0] || 'Salary'
            : prev
        )
      } else if (tab === 'expense') {
        setCategory((prev) =>
          !hasUserSelectedCategoryRef.current ||
          (fallbackIfMissing && !nextCategories.expense.includes(prev))
            ? nextCategories.expense[0] || 'Food & Dining'
            : prev
        )
      }
    },
    []
  )

  const refreshCategories = useCallback(async () => {
    if (!organizationId) return
    try {
      const res = await getOrganizationCategoriesByType(organizationId)
      applyFetchedCategories(res, true)
    } catch {
      // Ignore transient fetch errors
    }
  }, [organizationId, applyFetchedCategories])

  // Refresh current user, organization categories, and optional wallet mirror targets when modal opens
  useEffect(() => {
    if (!isOpen || !organizationId) return
    let isMounted = true

    supabase.auth.getUser().then(({ data }) => {
      if (isMounted && data.user?.id) {
        setFundedByUserId((prev) => prev ?? data.user!.id)
      }
    })

    getOrganizationCategoriesByType(organizationId)
      .then((res) => {
        if (!isMounted) return
        applyFetchedCategories(res)
      })
      .catch(() => {})

    if (!isWallet) {
      getUserMirrorableWalletAccounts(organizationId)
        .then((ctx) => {
          if (!isMounted) return
          setMirrorContext(ctx)
          setMirrorWalletAccountId((prev) => {
            if (!ctx) return ''
            if (prev && ctx.accounts.some((acc) => acc.id === prev)) return prev
            return readStoredMirrorAccountId(organizationId, ctx)
          })
        })
        .catch(() => {})
    }

    return () => {
      isMounted = false
    }
  }, [isOpen, organizationId, isWallet, applyFetchedCategories])

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), 30000)
    return () => clearTimeout(timer)
  }, [error])

  // Reset form when modal opens
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!isOpen) return
    hasUserSelectedCategoryRef.current = false
    setDisplayExpr('0')
    setNotes('')
    setError(null)
    setCategoryMenuOpen(false)
    setShowRefundConfirm(false)
    setCustomCategoryInput('')
    setFundedByType('business')
    setExpenseType(isWallet ? 'personal' : 'business')
    const tab = isWallet && initialTab === 'refund' ? 'expense' : initialTab
    setActiveTab(tab)
    activeTabRef.current = tab
    if (tab === 'income') {
      setCategory(orgCategories.income[0] || 'Salary')
    } else if (tab === 'expense') {
      setCategory(orgCategories.expense[0] || 'Food & Dining')
    }
    setMirrorWalletAccountId(readStoredMirrorAccountId(organizationId, mirrorContext))
    setTxDate(formatLocalDateInput(new Date().toISOString()))
    setTxTime(new Date().toTimeString().split(' ')[0].substring(0, 5))
  }, [isOpen, initialTab, isWallet, organizationId])
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  const currentCategoriesList = useMemo(() => {
    return activeTab === 'income' ? orgCategories.income : orgCategories.expense
  }, [activeTab, orgCategories])

  const canMirror = Boolean(
    !isWallet &&
      mirrorContext &&
      mirrorContext.accounts.length > 0 &&
      ((activeTab === 'income' && fundedByType === 'business') ||
        (activeTab === 'expense' && expenseType === 'business'))
  )

  const selectedMirrorAccount = useMemo(
    () => mirrorContext?.accounts.find((acc) => acc.id === mirrorWalletAccountId) ?? null,
    [mirrorContext, mirrorWalletAccountId]
  )

  const selectMirrorAccount = (nextAccountId: string) => {
    setMirrorWalletAccountId(nextAccountId)
    try {
      if (nextAccountId) {
        localStorage.setItem(`org_mirror_wallet_${organizationId}`, nextAccountId)
      } else {
        localStorage.removeItem(`org_mirror_wallet_${organizationId}`)
      }
    } catch {
      // Ignore storage access errors
    }
  }

  const switchTab = (nextTab: OrgTransactionTab) => {
    hasUserSelectedCategoryRef.current = false
    activeTabRef.current = nextTab
    setActiveTab(nextTab)
    setError(null)
    setCategoryMenuOpen(false)
    if (nextTab === 'income') {
      setCategory(orgCategories.income[0] || 'Salary')
    } else if (nextTab === 'expense') {
      setCategory(orgCategories.expense[0] || 'Food & Dining')
    }
  }

  const evaluatedAmount = useMemo(() => evaluateMathExpression(displayExpr), [displayExpr])
  const isAmountValid = evaluatedAmount !== 0

  const handleKeypadPress = useCallback(
    (key: string) => {
      setError(null)
      if (key === '=') {
        const val = evaluateMathExpression(displayExpr)
        if (val === 0) {
          setError('Calculated amount cannot be 0.')
          setDisplayExpr('0')
        } else {
          setDisplayExpr(String(val))
        }
        return
      }

      if (key === 'BACKSPACE') {
        setDisplayExpr(displayExpr.length <= 1 ? '0' : displayExpr.slice(0, -1))
        return
      }

      if (displayExpr === '0') {
        if ('0123456789'.includes(key)) {
          setDisplayExpr(key)
        } else if (key === '-') {
          setDisplayExpr('-')
        } else {
          setDisplayExpr('0' + key)
        }
      } else if (displayExpr === '-') {
        if ('+-×÷'.includes(key)) return
        setDisplayExpr(key === '.' ? '-0.' : '-' + key)
      } else {
        const lastChar = displayExpr.slice(-1)
        const isOp = '+-×÷.'.includes(key)
        const lastIsOp = '+-×÷.'.includes(lastChar)
        setDisplayExpr(
          isOp && lastIsOp ? displayExpr.slice(0, -1) + key : displayExpr + key
        )
      }
    },
    [displayExpr]
  )

  const executeRefund = useCallback(async () => {
    setShowRefundConfirm(false)
    setIsSubmitting(true)
    setError(null)

    const result = await createRefund({
      organizationId,
      amount: Math.abs(evaluatedAmount),
      description: notes.trim() || undefined,
    })

    setIsSubmitting(false)

    if (result && 'error' in result) {
      setError(result.error ?? 'Unable to record refund')
      return
    }

    onTransactionAdded?.()
    router.refresh()
    onClose()
  }, [
    organizationId,
    evaluatedAmount,
    notes,
    onTransactionAdded,
    router,
    onClose,
  ])

  const handleSave = useCallback(async () => {
    setError(null)
    if (!isAmountValid) {
      setError('Transaction amount cannot be 0.')
      return
    }

    const amount = Math.abs(evaluatedAmount)

    if (activeTab === 'refund') {
      setShowRefundConfirm(true)
      return
    }

    setIsSubmitting(true)
    const now = new Date()
    const sec = String(now.getSeconds()).padStart(2, '0')
    const ms = String(now.getMilliseconds()).padStart(3, '0')
    const fullDate = new Date(`${txDate}T${txTime}:${sec}.${ms}`).toISOString()

    const mirrorAccount =
      canMirror && mirrorWalletAccountId ? mirrorWalletAccountId : undefined

    const result =
      activeTab === 'income'
        ? await addIncome({
            organizationId,
            amount,
            category: category.trim() || undefined,
            description: notes.trim() || undefined,
            occurredAt: fullDate,
            fundedByType,
            fundedByUserId: fundedByUserId || undefined,
            mirrorWalletAccountId: mirrorAccount,
          })
        : await addExpense({
            organizationId,
            amount,
            category: category.trim() || undefined,
            description: notes.trim() || undefined,
            occurredAt: fullDate,
            expenseType: isWallet ? 'personal' : expenseType,
            mirrorWalletAccountId: mirrorAccount,
          })

    setIsSubmitting(false)

    if (result && 'error' in result) {
      setError(result.error ?? 'Unable to save transaction')
      return
    }

    onTransactionAdded?.()
    router.refresh()
    onClose()
  }, [
    isAmountValid,
    evaluatedAmount,
    activeTab,
    txDate,
    txTime,
    organizationId,
    category,
    notes,
    fundedByType,
    fundedByUserId,
    isWallet,
    expenseType,
    canMirror,
    mirrorWalletAccountId,
    onTransactionAdded,
    router,
    onClose,
  ])

  // Keyboard support (Escape, Tab trap, calculator keys, Enter)
  useEffect(() => {
    if (!isOpen || showRefundConfirm || manageCategoriesOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // Let open Radix Select/DropdownMenu poppers handle Escape and keyboard nav first
      if (document.querySelector('[data-radix-popper-content-wrapper]')) {
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'Tab') {
        if (!modalRef.current) return
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
          )
        ).filter((el) => el.offsetParent !== null || el.offsetWidth > 0 || el.offsetHeight > 0)

        if (focusable.length === 0) {
          e.preventDefault()
          return
        }

        const first = focusable[0]
        const last = focusable[focusable.length - 1]

        if (e.shiftKey) {
          if (document.activeElement === first || !modalRef.current.contains(document.activeElement)) {
            e.preventDefault()
            last.focus()
          }
        } else if (
          document.activeElement === last ||
          !modalRef.current.contains(document.activeElement)
        ) {
          e.preventDefault()
          first.focus()
        }
        return
      }

      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return
      }

      if (e.key === 'Enter') {
        e.preventDefault()
        const isEvaluated = !/[+\-×÷]/.test(displayExpr.replace(/^-/, ''))
        if (isEvaluated && isAmountValid && !isSubmitting) {
          handleSave()
        } else {
          handleKeypadPress('=')
        }
        return
      }

      if (e.key === 'Backspace') {
        e.preventDefault()
        handleKeypadPress('BACKSPACE')
        return
      }

      const keyMap: Record<string, string> = {
        '*': '×',
        x: '×',
        X: '×',
        '/': '÷',
        '+': '+',
        '-': '-',
        '.': '.',
      }

      if (keyMap[e.key]) {
        e.preventDefault()
        handleKeypadPress(keyMap[e.key])
        return
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault()
        handleKeypadPress(e.key)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [
    isOpen,
    showRefundConfirm,
    manageCategoriesOpen,
    displayExpr,
    isAmountValid,
    isSubmitting,
    handleSave,
    handleKeypadPress,
    onClose,
  ])

  if (!isOpen) return null

  const accentText =
    activeTab === 'income'
      ? 'text-emerald-700 dark:text-emerald-400'
      : activeTab === 'expense'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-amber-700 dark:text-amber-400'

  const accentBadgeBg =
    activeTab === 'income'
      ? 'bg-emerald-600 text-white'
      : activeTab === 'expense'
      ? 'bg-rose-600 text-white'
      : 'bg-amber-600 text-white'

  const accentButtonBg =
    activeTab === 'income'
      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
      : activeTab === 'expense'
      ? 'bg-rose-600 text-white hover:bg-rose-500'
      : 'bg-amber-600 text-white hover:bg-amber-500'

  const accentDropdownActive =
    activeTab === 'income'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
      : activeTab === 'expense'
      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
      : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'

  const addCustomCategory = () => {
    const trimmed = customCategoryInput.trim()
    if (!trimmed) return
    hasUserSelectedCategoryRef.current = true
    setCategory(trimmed)
    setCustomCategoryInput('')
    setCategoryMenuOpen(false)
  }

  return (
    <>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Add Organization Transaction"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-md text-foreground animate-in fade-in-0 duration-200 overflow-y-auto outline-none"
      >
        {/* Top Header Bar */}
        <div className="border-b border-border bg-card/90 backdrop-blur-sm">
          <div className="max-w-lg w-full mx-auto flex items-center justify-between px-6 py-4">
            <h2 className="text-sm font-semibold text-foreground">
              {activeTab === 'income'
                ? 'Record Income'
                : activeTab === 'expense'
                ? 'Record Expense'
                : 'Record Refund'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close transaction modal"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="flex-1 max-w-lg w-full mx-auto flex flex-col justify-between p-6 space-y-5">
          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="text-destructive/80 hover:text-destructive font-bold ml-2"
              >
                ✕
              </button>
            </div>
          )}

          {/* Segmented Control (INCOME | EXPENSE | REFUND) */}
          <div
            role="tablist"
            aria-label="Transaction type"
            className="flex items-center justify-center space-x-6 text-sm font-medium tracking-wide"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'income'}
              onClick={() => switchTab('income')}
              className={`flex items-center gap-1.5 pb-1 transition-colors ${
                activeTab === 'income'
                  ? `${accentText} font-bold`
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {activeTab === 'income' && (
                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${accentBadgeBg}`}>
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              )}
              <span>INCOME</span>
            </button>

            <span className="text-border" aria-hidden="true">|</span>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'expense'}
              onClick={() => switchTab('expense')}
              className={`flex items-center gap-1.5 pb-1 transition-colors ${
                activeTab === 'expense'
                  ? `${accentText} font-bold`
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {activeTab === 'expense' && (
                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${accentBadgeBg}`}>
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              )}
              <span>EXPENSE</span>
            </button>

            {!isWallet && (
              <>
                <span className="text-border" aria-hidden="true">|</span>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'refund'}
                  onClick={() => switchTab('refund')}
                  className={`flex items-center gap-1.5 pb-1 transition-colors ${
                    activeTab === 'refund'
                      ? `${accentText} font-bold`
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {activeTab === 'refund' && (
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full ${accentBadgeBg}`}>
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                  <span>REFUND</span>
                </button>
              </>
            )}
          </div>

          {/* Two-Selector Row (mirrors Wallet Account | Category grid) */}
          {activeTab === 'refund' ? (
            <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center justify-center gap-2.5 text-sm font-medium text-muted-foreground shadow-sm">
              <RefreshCw className={`h-4 w-4 shrink-0 ${accentText}`} />
              <span>Deducts from your outstanding personal contributions</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {/* LEFT SELECTOR: Received Into (Income) or Expense Type (Expense) */}
              <div>
                <label
                  htmlFor="org-tx-fund-type"
                  className="block text-xs font-medium text-muted-foreground text-center mb-1"
                >
                  {activeTab === 'income' ? 'Received Into' : 'Expense Type'}
                </label>
                <Select
                  value={activeTab === 'income' ? fundedByType : expenseType}
                  onValueChange={(val) => {
                    const next = val as 'business' | 'personal'
                    if (activeTab === 'income') setFundedByType(next)
                    else setExpenseType(next)
                  }}
                  disabled={activeTab === 'expense' && isWallet}
                >
                  <SelectTrigger
                    id="org-tx-fund-type"
                    className="h-11 rounded-xl bg-card font-semibold text-sm shadow-sm"
                  >
                    <div className="flex items-center gap-2 truncate">
                      {activeTab === 'income' ? (
                        fundedByType === 'business' ? (
                          <Building2 className={`h-4 w-4 shrink-0 ${accentText}`} />
                        ) : (
                          <User className={`h-4 w-4 shrink-0 ${accentText}`} />
                        )
                      ) : expenseType === 'business' ? (
                        <Briefcase className={`h-4 w-4 shrink-0 ${accentText}`} />
                      ) : (
                        <User className={`h-4 w-4 shrink-0 ${accentText}`} />
                      )}
                      <SelectValue />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="business">
                      {activeTab === 'income' ? 'Organization' : 'Business'}
                    </SelectItem>
                    <SelectItem value="personal">Personal</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* RIGHT SELECTOR: Category */}
              <div>
                <span className="block text-xs font-medium text-muted-foreground text-center mb-1">
                  Category
                </span>
                <DropdownMenu open={categoryMenuOpen} onOpenChange={setCategoryMenuOpen}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Category: ${category || 'Select category'}`}
                      className="w-full h-11 flex items-center justify-between gap-2 px-3 rounded-xl border border-input bg-card hover:bg-muted text-foreground font-semibold text-sm transition-colors shadow-sm"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Tag className={`h-4 w-4 shrink-0 ${accentText}`} />
                        <span className="truncate">{category || 'Category'}</span>
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-64 max-h-72 overflow-y-auto p-2 space-y-1"
                  >
                    <div
                      className="flex items-center gap-1.5 pb-1.5 border-b border-border mb-1"
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        aria-label="New category name"
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation()
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            addCustomCategory()
                          }
                        }}
                        placeholder="New category..."
                        className="w-full bg-background border border-input rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="button"
                        aria-label="Add custom category"
                        onClick={addCustomCategory}
                        className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors ${accentButtonBg}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {currentCategoriesList.map((cat) => (
                      <DropdownMenuItem
                        key={cat}
                        onSelect={() => {
                          hasUserSelectedCategoryRef.current = true
                          setCategory(cat)
                          setCategoryMenuOpen(false)
                        }}
                        className={cat === category ? `${accentDropdownActive} font-semibold` : ''}
                      >
                        {cat}
                      </DropdownMenuItem>
                    ))}

                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => {
                        setCategoryMenuOpen(false)
                        setManageCategoriesOpen(true)
                      }}
                      className="text-xs font-semibold text-muted-foreground"
                    >
                      <Settings2 className="mr-2 h-3.5 w-3.5" />
                      Manage &amp; unify categories
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          )}

          {/* Optional Auto-Mirror to Personal Wallet Sub-Account */}
          {canMirror && mirrorContext && (
            <div>
              <div className="flex items-center justify-between mb-1 px-0.5">
                <label
                  htmlFor="org-tx-mirror-account"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Mirror to {mirrorContext.walletOrgName} (Optional)
                </label>
                {selectedMirrorAccount && (
                  <button
                    type="button"
                    onClick={() => selectMirrorAccount('')}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
              <Select
                value={mirrorWalletAccountId || '__none__'}
                onValueChange={(val) => selectMirrorAccount(val === '__none__' ? '' : val)}
              >
                <SelectTrigger
                  id="org-tx-mirror-account"
                  className="h-11 rounded-xl bg-card text-sm shadow-sm"
                >
                  <div className="flex items-center gap-2 min-w-0 truncate">
                    <Wallet
                      className={`h-4 w-4 shrink-0 ${
                        selectedMirrorAccount ? accentText : 'text-muted-foreground'
                      }`}
                    />
                    <SelectValue placeholder="Don't mirror (Org only)" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Don&apos;t mirror (Org only)</SelectItem>
                  {mirrorContext.accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name} ({formatCurrency(acc.current_balance, currency)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Notes Textarea */}
          <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
            <textarea
              aria-label="Transaction notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes"
              rows={2}
              className="w-full bg-transparent text-foreground placeholder:text-muted-foreground text-sm focus:outline-none resize-none"
            />
          </div>

          {/* Large Amount Display Area */}
          <div className="space-y-1">
            <div className="rounded-2xl border border-border bg-card px-6 py-4 flex items-center justify-between shadow-sm">
              <div className="flex-1 overflow-x-auto text-right pr-4">
                <span className={`text-4xl font-light tracking-tight tabular-nums ${accentText}`}>
                  {displayExpr}
                </span>
                {displayExpr !== '-' && displayExpr.match(/[+\-×÷]/) && (
                  <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                    = {formatCurrency(evaluatedAmount, currency)}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleKeypadPress('BACKSPACE')}
                className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title="Backspace"
                aria-label="Backspace"
              >
                <Delete className="h-6 w-6" />
              </button>
            </div>

            {evaluatedAmount === 0 && displayExpr !== '0' && displayExpr !== '-' && (
              <div className="flex items-center gap-1.5 text-xs text-destructive px-2">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Amount cannot be 0</span>
              </div>
            )}
            {evaluatedAmount < 0 && (
              <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 px-2 mt-1">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Negative result will be recorded as a positive value</span>
              </div>
            )}
          </div>

          {/* 4x4 Interactive Calculator Keypad */}
          <div className="grid grid-cols-4 gap-2.5">
            {[
              ['+', '7', '8', '9'],
              ['-', '4', '5', '6'],
              ['×', '1', '2', '3'],
              ['÷', '0', '.', '='],
            ].map((row) =>
              row.map((key) => {
                const isOp = ['+', '-', '×', '÷'].includes(key)
                const isEq = key === '='
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadPress(key)}
                    className={
                      isEq
                        ? `h-14 rounded-xl font-bold text-xl transition-colors shadow-sm ${accentButtonBg}`
                        : isOp
                        ? 'h-14 rounded-xl bg-secondary/80 text-secondary-foreground font-medium text-xl hover:bg-secondary transition-colors border border-border/50 shadow-sm'
                        : 'h-14 rounded-xl bg-card text-foreground font-medium text-xl hover:bg-muted transition-colors border border-border/50 shadow-sm'
                    }
                  >
                    {key}
                  </button>
                )
              })
            )}
          </div>

          {/* Visible Safari-Safe Date & Time Controls */}
          {activeTab !== 'refund' ? (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="space-y-1">
                <label
                  htmlFor="org-tx-date"
                  className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
                >
                  <Calendar className={`h-3.5 w-3.5 ${accentText}`} />
                  <span>Date</span>
                </label>
                <input
                  id="org-tx-date"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full h-10 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="org-tx-time"
                  className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
                >
                  <Clock className={`h-3.5 w-3.5 ${accentText}`} />
                  <span>Time</span>
                </label>
                <input
                  id="org-tx-time"
                  type="time"
                  value={txTime}
                  onChange={(e) => setTxTime(e.target.value)}
                  className="w-full h-10 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-border text-center text-xs font-medium text-muted-foreground">
              Refunds are recorded with the current timestamp
            </div>
          )}

          {/* Bottom Action Bar (Thumb-Reachable on Mobile, Compact on Desktop) */}
          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 h-11"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={!isAmountValid || isSubmitting}
              className={`flex-[2] h-11 gap-2 font-semibold ${accentButtonBg} disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none`}
            >
              <Check className="h-4 w-4" />
              <span>{isSubmitting ? 'Saving...' : 'Save Transaction'}</span>
            </Button>
          </div>
        </div>
      </div>

      <ManageCategoriesDialog
        open={manageCategoriesOpen}
        onOpenChange={setManageCategoriesOpen}
        organizationId={organizationId}
        onCategoriesChanged={refreshCategories}
      />

      <Dialog open={showRefundConfirm} onOpenChange={setShowRefundConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Refund</DialogTitle>
            <DialogDescription>
              Are you sure you want to record a refund of{' '}
              <span className="font-semibold text-foreground">
                {formatCurrency(Math.abs(evaluatedAmount), currency)}
              </span>
              ? This will deduct from your outstanding personal contributions.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRefundConfirm(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={executeRefund}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Recording...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
