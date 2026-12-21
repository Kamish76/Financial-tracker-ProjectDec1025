'use client'

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import type { WalletAccount, AccountWithBalance } from '@/lib/wallet-types'
import { addWalletTransaction } from '@/lib/wallet-transactions'
import {
  getOrganizationCategoriesByType,
} from '@/lib/categories'
import {
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/lib/category-constants'
import { formatCurrency, evaluateMathExpression, formatLocalDateInput } from '@/lib/utils'
import {
  X,
  Check,
  Wallet,
  Tag,
  Delete,
  Calendar,
  Clock,
  ArrowRightLeft,
  Plus,
  AlertCircle,
  ChevronDown,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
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
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type AddTransactionModalProps = {
  isOpen: boolean
  onClose: () => void
  organizationId: string
  accounts: (WalletAccount | AccountWithBalance)[]
  currency?: string
  onTransactionAdded?: () => void
  initialTab?: TabType
  initialAccountId?: string
}

function getDisplayBalance(acc: WalletAccount | AccountWithBalance, currency?: string): string {
  const val =
    'current_balance' in acc && typeof (acc as AccountWithBalance).current_balance === 'number'
      ? (acc as AccountWithBalance).current_balance
      : acc.starting_value

  return formatCurrency(Number(val), currency)
}

type TabType = 'income' | 'expense' | 'transfer'

export function AddTransactionModal({
  isOpen,
  onClose,
  organizationId,
  accounts,
  currency,
  onTransactionAdded,
  initialTab,
  initialAccountId,
}: AddTransactionModalProps) {
  const modalRef = useRef<HTMLDivElement>(null)
  const previousFocusedElementRef = useRef<HTMLElement | null>(null)
  const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'expense')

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
      if (previousFocusedElementRef.current && typeof previousFocusedElementRef.current.focus === 'function') {
        previousFocusedElementRef.current.focus()
      }
    }
  }, [isOpen])

  const selectableAccounts = useMemo(() => {
    if (activeTab === 'transfer') return accounts
    return accounts.filter((acc) => !acc.linked_org_id)
  }, [accounts, activeTab])

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    initialAccountId || selectableAccounts[0]?.id || accounts[0]?.id || ''
  )
  const [transferToAccountId, setTransferToAccountId] = useState<string>(
    accounts.length > 1 ? accounts[1].id : ''
  )
  const [category, setCategory] = useState<string>('Food & Dining')
  const [customCategoryInput, setCustomCategoryInput] = useState<string>('')
  const hasUserSelectedCategoryRef = useRef<boolean>(false)
  const activeTabRef = useRef<TabType>(activeTab)
  const [orgCategories, setOrgCategories] = useState<{
    income: string[]
    expense: string[]
  }>({
    income: DEFAULT_INCOME_CATEGORIES,
    expense: DEFAULT_EXPENSE_CATEGORIES,
  })

  useEffect(() => {
    activeTabRef.current = activeTab
    hasUserSelectedCategoryRef.current = false
  }, [activeTab])

  useEffect(() => {
    if (!isOpen || !organizationId) return
    let isMounted = true
    getOrganizationCategoriesByType(organizationId)
      .then((res) => {
        if (!isMounted) return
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
            !hasUserSelectedCategoryRef.current ? nextCategories.income[0] || 'Salary' : prev
          )
        } else if (tab === 'expense') {
          setCategory((prev) =>
            !hasUserSelectedCategoryRef.current ? nextCategories.expense[0] || 'Food & Dining' : prev
          )
        }
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [isOpen, organizationId])

  const currentCategoriesList = useMemo(() => {
    return activeTab === 'income' ? orgCategories.income : orgCategories.expense
  }, [activeTab, orgCategories])

  // Reset category to the top most-used category when switching tabs
  const [prevTab, setPrevTab] = useState(activeTab)
  if (prevTab !== activeTab) {
    setPrevTab(activeTab)
    if (activeTab === 'income') {
      setCategory(orgCategories.income[0] || 'Salary')
    } else if (activeTab === 'expense') {
      setCategory(orgCategories.expense[0] || 'Food & Dining')
    }
  }
  const [categoryMenuOpen, setCategoryMenuOpen] = useState<boolean>(false)
  const [notes, setNotes] = useState<string>('')
  const [displayExpr, setDisplayExpr] = useState<string>('0')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => {
      setError(null)
    }, 30000)
    return () => clearTimeout(timer)
  }, [error])

  // Date/time state
  const [txDate, setTxDate] = useState<string>(
    formatLocalDateInput(new Date().toISOString())
  )
  const [txTime, setTxTime] = useState<string>(
    new Date().toTimeString().split(' ')[0].substring(0, 5)
  )

  // Reset form values cleanly when modal opens
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => {
    if (isOpen) {
      hasUserSelectedCategoryRef.current = false
      setDisplayExpr('0')
      setNotes('')
      setError(null)
      setCategoryMenuOpen(false)
      setCustomCategoryInput('')
      const tab = initialTab || 'expense'
      setActiveTab(tab)
      const tabAccounts = tab === 'transfer' ? accounts : accounts.filter((a) => !a.linked_org_id)
      if (tab === 'expense') {
        setCategory(orgCategories.expense[0] || 'Food & Dining')
      } else if (tab === 'income') {
        setCategory(orgCategories.income[0] || 'Salary')
      }
      const nextSelectedId =
        initialAccountId && tabAccounts.some((a) => a.id === initialAccountId)
          ? initialAccountId
          : tabAccounts[0]?.id || ''
      setSelectedAccountId(nextSelectedId)
      setTransferToAccountId(accounts.find((a) => a.id !== nextSelectedId)?.id || '')
      setTxDate(formatLocalDateInput(new Date().toISOString()))
      setTxTime(new Date().toTimeString().split(' ')[0].substring(0, 5))
    }
  }, [isOpen, initialTab, initialAccountId])
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  // Derive valid selected account for the current tab without an extra render effect
  const effectiveSelectedAccountId = selectableAccounts.some((a) => a.id === selectedAccountId)
    ? selectedAccountId
    : selectableAccounts[0]?.id || ''

  // Compute evaluated amount on the fly
  const evaluatedAmount = useMemo(() => {
    return evaluateMathExpression(displayExpr)
  }, [displayExpr])

  // Check if evaluated amount is not zero
  const isAmountValid = evaluatedAmount !== 0

  const handleKeypadPress = useCallback((key: string) => {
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
      if (displayExpr.length <= 1) {
        setDisplayExpr('0')
      } else {
        setDisplayExpr(displayExpr.slice(0, -1))
      }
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
      // Prevent consecutive operators
      const lastChar = displayExpr.slice(-1)
      const isOp = '+-×÷.'.includes(key)
      const lastIsOp = '+-×÷.'.includes(lastChar)
      if (isOp && lastIsOp) {
        setDisplayExpr(displayExpr.slice(0, -1) + key)
      } else {
        setDisplayExpr(displayExpr + key)
      }
    }
  }, [displayExpr])

  const handleSave = useCallback(async () => {
    setError(null)
    if (!isAmountValid) {
      setError('Transaction amount cannot be 0.')
      return
    }

    if (!effectiveSelectedAccountId) {
      setError('Please select an account.')
      return
    }

    if (activeTab === 'transfer' && !transferToAccountId) {
      setError('Please select a destination account.')
      return
    }

    if (activeTab === 'transfer' && effectiveSelectedAccountId === transferToAccountId) {
      setError('Source and destination accounts must be different.')
      return
    }

    setIsSubmitting(true)

    // Build ISO timestamp from date and time, preserving current seconds/ms
    const now = new Date()
    const sec = String(now.getSeconds()).padStart(2, '0')
    const ms = String(now.getMilliseconds()).padStart(3, '0')
    const fullDate = new Date(`${txDate}T${txTime}:${sec}.${ms}`).toISOString()

    const typeParam =
      activeTab === 'income'
        ? 'income'
        : activeTab === 'expense'
        ? 'expense_personal'
        : 'transfer'

    const res = await addWalletTransaction({
      organizationId,
      type: typeParam,
      amount: Math.abs(evaluatedAmount),
      accountId: effectiveSelectedAccountId,
      transferToAccountId: activeTab === 'transfer' ? transferToAccountId : null,
      category: activeTab === 'transfer' ? 'Transfer' : category,
      notes: notes.trim(),
      createdAt: fullDate,
    })

    setIsSubmitting(false)

    if (res.error) {
      setError(res.error)
    } else {
      onTransactionAdded?.()
      onClose()
      // reset form
      setDisplayExpr('0')
      setNotes('')
      setError(null)
    }
  }, [
    isAmountValid,
    effectiveSelectedAccountId,
    activeTab,
    transferToAccountId,
    txDate,
    txTime,
    organizationId,
    evaluatedAmount,
    category,
    notes,
    onTransactionAdded,
    onClose,
  ])

  // Handle keyboard events for calculator
  useEffect(() => {
    if (!isOpen) return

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
        } else {
          if (document.activeElement === last || !modalRef.current.contains(document.activeElement)) {
            e.preventDefault()
            first.focus()
          }
        }
        return
      }

      // Ignore calculator keys if user is typing in an input or textarea
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return
      }

      if (e.key === 'Enter') {
        e.preventDefault()
        // Check if expression is just a number or evaluated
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
        'x': '×',
        'X': '×',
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
        return
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    isOpen,
    displayExpr,
    isAmountValid,
    isSubmitting,
    handleSave,
    handleKeypadPress,
    onClose,
  ])

  if (!isOpen) return null

  const selectedAccount = accounts.find((a) => a.id === effectiveSelectedAccountId)
  const selectedToAccount = accounts.find((a) => a.id === transferToAccountId)

  // Unified semantic colors: Income = Emerald, Expense = Rose, Transfer = Sky
  const accentText =
    activeTab === 'income'
      ? 'text-emerald-700 dark:text-emerald-400'
      : activeTab === 'expense'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-sky-700 dark:text-sky-400'

  const accentBadgeBg =
    activeTab === 'income'
      ? 'bg-emerald-600 text-white'
      : activeTab === 'expense'
      ? 'bg-rose-600 text-white'
      : 'bg-sky-600 text-white'

  const accentButtonBg =
    activeTab === 'income'
      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
      : activeTab === 'expense'
      ? 'bg-rose-600 text-white hover:bg-rose-500'
      : 'bg-sky-600 text-white hover:bg-sky-500'

  const accentDropdownActive =
    activeTab === 'income'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
      : activeTab === 'expense'
      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
      : 'bg-sky-500/15 text-sky-700 dark:text-sky-400'

  const addCustomCategory = () => {
    const trimmed = customCategoryInput.trim()
    if (!trimmed) return
    hasUserSelectedCategoryRef.current = true
    setCategory(trimmed)
    setCustomCategoryInput('')
    setCategoryMenuOpen(false)
  }

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="Add Transaction"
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
              : 'Record Transfer'}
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
        {/* Error / Alert banner */}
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

        {/* Segmented Control (INCOME | EXPENSE | TRANSFER) */}
        <div
          role="tablist"
          aria-label="Transaction type"
          className="flex items-center justify-center space-x-6 text-sm font-medium tracking-wide"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'income'}
            onClick={() => {
              setActiveTab('income')
              setError(null)
              setCategoryMenuOpen(false)
            }}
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
            onClick={() => {
              setActiveTab('expense')
              setError(null)
              setCategoryMenuOpen(false)
            }}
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

          <span className="text-border" aria-hidden="true">|</span>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'transfer'}
            onClick={() => {
              setActiveTab('transfer')
              setError(null)
              setCategoryMenuOpen(false)
            }}
            className={`flex items-center gap-1.5 pb-1 transition-colors ${
              activeTab === 'transfer'
                ? `${accentText} font-bold`
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {activeTab === 'transfer' && (
              <span className={`flex h-5 w-5 items-center justify-center rounded-full ${accentBadgeBg}`}>
                <Check className="h-3 w-3 stroke-[3]" />
              </span>
            )}
            <span>TRANSFER</span>
          </button>
        </div>

        {/* Row of two Selector Controls (Account & Category OR From & To) */}
        <div className="grid grid-cols-2 gap-3">
          {/* LEFT SELECTOR: Account (or From Account) */}
          <div>
            <label
              htmlFor="wallet-tx-from-account"
              className="block text-xs font-medium text-muted-foreground text-center mb-1"
            >
              {activeTab === 'transfer' ? 'From' : 'Account'}
            </label>
            <Select value={effectiveSelectedAccountId} onValueChange={setSelectedAccountId}>
              <SelectTrigger
                id="wallet-tx-from-account"
                className="h-11 rounded-xl bg-card font-semibold text-sm shadow-sm"
              >
                <div className="flex items-center gap-2 min-w-0 truncate">
                  <Wallet className={`h-4 w-4 shrink-0 ${accentText}`} />
                  <SelectValue placeholder="Select Account">
                    {selectedAccount?.name || 'Select Account'}
                  </SelectValue>
                </div>
              </SelectTrigger>
              <SelectContent>
                {selectableAccounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    {acc.name}
                    {acc.linked_org_id ? ' (Linked)' : ''} ({getDisplayBalance(acc, currency)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* RIGHT SELECTOR: Category OR To Account */}
          <div>
            {activeTab === 'transfer' ? (
              <>
                <label
                  htmlFor="wallet-tx-to-account"
                  className="block text-xs font-medium text-muted-foreground text-center mb-1"
                >
                  To
                </label>
                <Select value={transferToAccountId} onValueChange={setTransferToAccountId}>
                  <SelectTrigger
                    id="wallet-tx-to-account"
                    className="h-11 rounded-xl bg-card font-semibold text-sm shadow-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0 truncate">
                      <ArrowRightLeft className={`h-4 w-4 shrink-0 ${accentText}`} />
                      <SelectValue placeholder="Select To">
                        {selectedToAccount?.name || 'Select To'}
                      </SelectValue>
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((acc) => (
                      <SelectItem
                        key={acc.id}
                        value={acc.id}
                        disabled={acc.id === effectiveSelectedAccountId}
                      >
                        {acc.name} ({getDisplayBalance(acc, currency)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            ) : (
              <>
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
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>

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

        {/* Large Amount Display Area with non-negative warning */}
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
            <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 px-2 mt-1">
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
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
          <div className="space-y-1">
            <label
              htmlFor="wallet-tx-date"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <Calendar className={`h-3.5 w-3.5 ${accentText}`} />
              <span>Date</span>
            </label>
            <input
              id="wallet-tx-date"
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="w-full h-10 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="wallet-tx-time"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <Clock className={`h-3.5 w-3.5 ${accentText}`} />
              <span>Time</span>
            </label>
            <input
              id="wallet-tx-time"
              type="time"
              value={txTime}
              onChange={(e) => setTxTime(e.target.value)}
              className="w-full h-10 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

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
  )
}
