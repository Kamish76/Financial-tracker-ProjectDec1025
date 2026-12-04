'use client'

import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Scissors,
  Sparkles,
  Tag,
  AlertTriangle,
  Wallet,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
  formatCurrency,
  formatLocalDateInput,
  mergeDateWithOriginalTime,
} from '@/lib/utils'
import { parseBulkBillText } from '@/lib/bulk-import/parser'
import {
  buildHistoryAffinityIndex,
  prepareHistorySamples,
  suggestCategory,
  tokenizeDescription,
  type CategoryRule,
} from '@/lib/bulk-import/categorizer'
import {
  extractClipboardImageFiles,
  extractTextFromImages,
  type OcrProgress,
} from '@/lib/bulk-import/ocr'
import { normalizeForOverlapCheck } from '@/lib/bulk-import/ocr-layout'
import { getOrganizationCategoriesByType } from '@/lib/categories'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '@/lib/category-constants'
import { ManageCategoriesDialog } from '../settings/manage-categories-dialog'
import {
  commitBulkTransactions,
  saveCategoryKeywordRule,
  type BulkCommitItemInput,
  type BulkImportContext,
  type BulkImportTxType,
} from './actions'
import { BillInputCard } from './bill-input-card'
import { StagingTable, type StagedRow } from './staging-table'
import { RulesDialog } from './rules-dialog'

type SavedRule = CategoryRule & { id: string }

function toLocalNoonIso(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return new Date().toISOString()
  return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString()
}

function makeRowId(): string {
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function BulkImportClient({ initialContext }: { initialContext: BulkImportContext }) {
  const router = useRouter()
  const {
    organizationId,
    organizationName,
    currency,
    historySamples,
    mirrorContext,
    splitTx,
    splitTxWarning,
    rulesTableAvailable,
  } = initialContext

  const [categories, setCategories] = useState(initialContext.categories)
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false)

  const preparedHistory = useMemo(
    () => prepareHistorySamples(historySamples),
    [historySamples]
  )
  const expenseAffinityIndex = useMemo(
    () => buildHistoryAffinityIndex(preparedHistory, categories.expense, 'expense'),
    [preparedHistory, categories.expense]
  )
  const incomeAffinityIndex = useMemo(
    () => buildHistoryAffinityIndex(preparedHistory, categories.income, 'income'),
    [preparedHistory, categories.income]
  )

  const [savedRules, setSavedRules] = useState<SavedRule[]>(initialContext.savedRules)
  const [rulesDialogOpen, setRulesDialogOpen] = useState(false)

  // Input & Parsing state
  const [activeInputTab, setActiveInputTab] = useState<'text' | 'ocr'>('text')
  const [rawText, setRawText] = useState<string>(() => splitTx?.description || '')
  const [expectedTotalInput, setExpectedTotalInput] = useState<string>(() =>
    splitTx ? String(splitTx.amount) : ''
  )
  const [parseWarnings, setParseWarnings] = useState<string[]>([])
  const [ocrProgress, setOcrProgress] = useState<OcrProgress | null>(null)
  const [isOcrRunning, setIsOcrRunning] = useState(false)
  const [showRawOcr, setShowRawOcr] = useState(false)
  const [ocrScreenshotCount, setOcrScreenshotCount] = useState(0)

  // Batch defaults
  const [defaultTxType, setDefaultTxType] = useState<BulkImportTxType>(
    () => splitTx?.type || 'expense_business'
  )
  const [defaultDate, setDefaultDate] = useState<string>('')
  const [descriptionPrefix, setDescriptionPrefix] = useState<string>('')
  const [mirrorWalletAccountId, setMirrorWalletAccountId] = useState<string>('')
  const [bulkMirrorAccountId, setBulkMirrorAccountId] = useState<string>('')
  const [replaceOriginal, setReplaceOriginal] = useState<boolean>(Boolean(splitTx))

  const canUseWalletMirror = Boolean(
    mirrorContext &&
      mirrorContext.accounts.length > 0 &&
      !(splitTx && replaceOriginal && !splitTx.fundedBySelf)
  )

  useEffect(() => {
    setDefaultDate(
      splitTx
        ? formatLocalDateInput(splitTx.occurred_at)
        : formatLocalDateInput(new Date().toISOString())
    )
  }, [splitTx])

  useEffect(() => {
    if (!mirrorContext || mirrorContext.accounts.length === 0) return
    try {
      const stored = localStorage.getItem(`org_mirror_wallet_${organizationId}`)
      if (stored && mirrorContext.accounts.some((acc) => acc.id === stored)) {
        setMirrorWalletAccountId(stored)
        setBulkMirrorAccountId(stored)
      }
    } catch {
      // Ignore storage access errors
    }
  }, [organizationId, mirrorContext])

  const selectDefaultMirrorAccount = (nextId: string) => {
    setMirrorWalletAccountId(nextId)
    try {
      if (nextId) {
        localStorage.setItem(`org_mirror_wallet_${organizationId}`, nextId)
      } else {
        localStorage.removeItem(`org_mirror_wallet_${organizationId}`)
      }
    } catch {
      // Ignore storage access errors
    }
  }

  // Staged rows
  const [rows, setRows] = useState<StagedRow[]>([])
  const [bulkCategory, setBulkCategory] = useState<string>('')
  const [bulkType, setBulkType] = useState<BulkImportTxType>('expense_business')

  // Inline save-rule popover state
  const [ruleEditorRowId, setRuleEditorRowId] = useState<string | null>(null)
  const [ruleKeywordDraft, setRuleKeywordDraft] = useState<string>('')

  // Commit state
  const [error, setError] = useState<string | null>(null)
  const [successInfo, setSuccessInfo] = useState<{
    insertedCount: number
    mirroredCount: number
    replacedOriginal: boolean
  } | null>(null)
  const [isCommitting, startCommitTransition] = useTransition()
  const [defaultsExpandedOverride, setDefaultsExpandedOverride] = useState<boolean | null>(null)
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)

  const defaultsExpanded = rows.length === 0 ? true : (defaultsExpandedOverride ?? false)

  // Warn before browser refresh/close when staged rows exist
  useEffect(() => {
    if (rows.length === 0) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [rows.length])

  const buildRowFromParsed = (
    item: {
      description: string
      amount: number
      occurredDate: string | null
      isAdjustment?: boolean
    },
    rulesOverride: SavedRule[] = savedRules
  ): StagedRow => {
    const kind = defaultTxType === 'income' ? 'income' : 'expense'
    const orgCatList = kind === 'income' ? categories.income : categories.expense
    const suggestion = suggestCategory(item.description, {
      orgCategories: orgCatList,
      savedRules: rulesOverride,
      historySamples: preparedHistory,
      affinityIndex: kind === 'income' ? incomeAffinityIndex : expenseAffinityIndex,
      txKind: kind,
    })

    return {
      id: makeRowId(),
      included: true,
      description: item.description,
      amount: String(item.amount),
      occurredDate:
        item.occurredDate || defaultDate || formatLocalDateInput(new Date().toISOString()),
      txType: defaultTxType,
      category: suggestion.category,
      suggestionSource: suggestion.source,
      matchedOn: suggestion.matchedOn,
      isAdjustment: item.isAdjustment,
      mirrorWalletAccountId:
        canUseWalletMirror && defaultTxType !== 'expense_personal'
          ? mirrorWalletAccountId
          : '',
    }
  }

  const runParse = (
    textToParse: string,
    mode: 'replace' | 'append',
    options?: { fromOcrAppend?: boolean }
  ) => {
    setError(null)
    setSuccessInfo(null)
    const result = parseBulkBillText(textToParse)
    setParseWarnings(result.warnings)

    if (
      result.detectedTotal !== null &&
      ((mode === 'replace' && !splitTx) || !expectedTotalInput.trim())
    ) {
      setExpectedTotalInput(String(result.detectedTotal))
    }

    if (result.items.length === 0) {
      setError(
        'No line items with amounts were detected. Try formatting as "Item name - 250" or add rows manually below.'
      )
      return
    }

    const mapped = result.items.map((item) => buildRowFromParsed(item))
    if (mode === 'append') {
      setRows((prev) => {
        if (!options?.fromOcrAppend || prev.length === 0) {
          return [...prev, ...mapped]
        }
        const flagged = mapped.map((incoming) => {
          const inNorm = normalizeForOverlapCheck(incoming.description)
          const inAmt = Number(incoming.amount)
          const isOverlap = prev.some((existing) => {
            if (Math.abs(Number(existing.amount) - inAmt) > 0.01) return false
            const exNorm = normalizeForOverlapCheck(existing.description)
            if (!inNorm || !exNorm) return false
            if (inNorm === exNorm) return true
            const prefixLen = Math.min(24, inNorm.length, exNorm.length)
            return prefixLen >= 10 && inNorm.slice(0, prefixLen) === exNorm.slice(0, prefixLen)
          })
          return isOverlap ? { ...incoming, included: false, possibleDuplicate: true } : incoming
        })
        return [...prev, ...flagged]
      })
    } else {
      setRows(mapped)
    }
  }

  const handleOcrFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (imageFiles.length === 0) {
      setError('Please select image files (PNG, JPG, WebP).')
      return
    }

    setError(null)
    setIsOcrRunning(true)
    setOcrProgress({
      fileIndex: 0,
      totalFiles: imageFiles.length,
      fileName: imageFiles[0].name,
      status: 'initializing OCR',
      progress: 0,
    })

    try {
      const extracted = await extractTextFromImages(imageFiles, (p) => setOcrProgress(p))
      if (!extracted.trim()) {
        setError('OCR could not read text from the selected screenshot(s). Try a clearer crop.')
        return
      }
      const nextRaw = rawText.trim() ? `${rawText.trim()}\n\n${extracted}` : extracted
      setRawText(nextRaw)
      setShowRawOcr(true)
      const isAppending = rows.length > 0
      setOcrScreenshotCount((prev) => prev + imageFiles.length)
      runParse(extracted, isAppending ? 'append' : 'replace', { fromOcrAppend: isAppending })
    } catch (err) {
      setError(
        err instanceof Error ? `OCR failed: ${err.message}` : 'Failed to process screenshot OCR.'
      )
    } finally {
      setIsOcrRunning(false)
      setOcrProgress(null)
    }
  }

  const ocrHandlerRef = useRef({ handleOcrFiles, isOcrRunning })
  useEffect(() => {
    ocrHandlerRef.current = { handleOcrFiles, isOcrRunning }
  })

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const images = extractClipboardImageFiles(e.clipboardData)
      if (images.length === 0) return
      e.preventDefault()
      if (ocrHandlerRef.current.isOcrRunning) return
      setActiveInputTab('ocr')
      void ocrHandlerRef.current.handleOcrFiles(images)
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const handleClipboardButtonClick = async () => {
    setError(null)
    if (typeof navigator === 'undefined' || !navigator.clipboard?.read) {
      setError('Clipboard button is not supported in this browser. Press Cmd+V / Ctrl+V instead.')
      return
    }

    try {
      const items = await navigator.clipboard.read()
      const imageFiles: File[] = []
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'))
        if (!imageType) continue
        const blob = await item.getType(imageType)
        const ext = imageType.split('/')[1] || 'png'
        imageFiles.push(
          new File([blob], `clipboard-${Date.now()}-${imageFiles.length + 1}.${ext}`, {
            type: imageType,
          })
        )
      }

      if (imageFiles.length === 0) {
        setError('No image found in your clipboard. Copy a screenshot first, then paste.')
        return
      }

      setActiveInputTab('ocr')
      await handleOcrFiles(imageFiles)
    } catch {
      setError(
        'Clipboard read was blocked by the browser. Press Cmd+V / Ctrl+V anywhere on this page to paste.'
      )
    }
  }

  const reapplyCategorization = (nextRules: SavedRule[]) => {
    setSavedRules(nextRules)
    setRows((prev) =>
      prev.map((row) => {
        if (row.suggestionSource === 'manual') {
          return row
        }
        const kind = row.txType === 'income' ? 'income' : 'expense'
        const orgCatList = kind === 'income' ? categories.income : categories.expense
        const suggestion = suggestCategory(row.description, {
          orgCategories: orgCatList,
          savedRules: nextRules,
          historySamples: preparedHistory,
          affinityIndex: kind === 'income' ? incomeAffinityIndex : expenseAffinityIndex,
          txKind: kind,
        })
        if (suggestion.category) {
          return {
            ...row,
            category: suggestion.category,
            suggestionSource: suggestion.source,
            matchedOn: suggestion.matchedOn,
          }
        }
        return row
      })
    )
  }

  const withUpdatedTxType = (row: StagedRow, nextType: BulkImportTxType): StagedRow => {
    const nextMirror = nextType === 'expense_personal' ? '' : row.mirrorWalletAccountId
    const prevIsIncome = row.txType === 'income'
    const nextIsIncome = nextType === 'income'
    if (prevIsIncome === nextIsIncome) {
      return { ...row, txType: nextType, mirrorWalletAccountId: nextMirror }
    }

    const nextKind = nextIsIncome ? 'income' : 'expense'
    const targetList = nextIsIncome ? categories.income : categories.expense
    const matchesTarget = targetList.some(
      (c) => c.trim().toLowerCase() === row.category.trim().toLowerCase()
    )
    if (matchesTarget) {
      return { ...row, txType: nextType, mirrorWalletAccountId: nextMirror }
    }

    const suggestion = suggestCategory(row.description, {
      orgCategories: targetList,
      savedRules,
      historySamples: preparedHistory,
      affinityIndex: nextKind === 'income' ? incomeAffinityIndex : expenseAffinityIndex,
      txKind: nextKind,
    })
    return {
      ...row,
      txType: nextType,
      category: suggestion.category,
      suggestionSource: suggestion.source,
      matchedOn: suggestion.matchedOn,
      mirrorWalletAccountId: nextMirror,
    }
  }

  const updateRow = (id: string, patch: Partial<StagedRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const openInlineRuleEditor = (row: StagedRow) => {
    if (ruleEditorRowId === row.id) {
      setRuleEditorRowId(null)
      return
    }
    const tokens = tokenizeDescription(row.description)
    setRuleKeywordDraft(tokens[0] || row.description.split(/\s+/)[0]?.toLowerCase() || '')
    setRuleEditorRowId(row.id)
  }

  const handleSaveInlineRule = async (row: StagedRow) => {
    const kw = ruleKeywordDraft.trim().toLowerCase()
    const cat = row.category.trim()
    if (!kw || !cat) {
      setError('Pick both a keyword and a category before saving a rule.')
      return
    }

    const txKind = row.txType === 'income' ? 'income' : 'expense'
    const res = await saveCategoryKeywordRule({
      organizationId,
      keyword: kw,
      categoryName: cat,
      txType: txKind,
    })

    if (res.error || !res.rule) {
      setError(res.error || 'Could not save keyword rule')
      return
    }

    const saved = res.rule
    const nextRules = [
      saved,
      ...savedRules.filter(
        (r) =>
          !(r.keyword === saved.keyword && (r.tx_type || 'expense') === (saved.tx_type || 'expense'))
      ),
    ]
    setRuleEditorRowId(null)
    reapplyCategorization(nextRules)
  }

  const selectedRows = useMemo(() => rows.filter((r) => r.included), [rows])

  const selectedTotal = useMemo(() => {
    let sum = 0
    for (const r of selectedRows) {
      const n = Number(r.amount)
      if (Number.isFinite(n) && n > 0) sum += n
    }
    return Number(sum.toFixed(2))
  }, [selectedRows])

  const expectedTotal = useMemo(() => {
    const n = Number(expectedTotalInput)
    return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null
  }, [expectedTotalInput])

  const reconciliationDiff =
    expectedTotal !== null ? Number((expectedTotal - selectedTotal).toFixed(2)) : null

  const uncategorizedSelectedCount = useMemo(
    () => selectedRows.filter((r) => !r.category.trim()).length,
    [selectedRows]
  )

  const linkedSelectedCount = useMemo(() => {
    if (!canUseWalletMirror) return 0
    return selectedRows.filter(
      (r) => r.txType !== 'expense_personal' && Boolean(r.mirrorWalletAccountId)
    ).length
  }, [canUseWalletMirror, selectedRows])

  const addBlankRow = (preset?: { description: string; amount: string; category?: string }) => {
    setRows((prev) => [
      ...prev,
      {
        id: makeRowId(),
        included: true,
        description: preset?.description || '',
        amount: preset?.amount || '',
        occurredDate: defaultDate || formatLocalDateInput(new Date().toISOString()),
        txType: defaultTxType,
        category: preset?.category || '',
        suggestionSource: preset?.category ? 'builtin' : 'none',
        isAdjustment: Boolean(preset),
        mirrorWalletAccountId:
          canUseWalletMirror && defaultTxType !== 'expense_personal'
            ? mirrorWalletAccountId
            : '',
      },
    ])
  }

  const handleConfirm = () => {
    setError(null)
    if (selectedRows.length === 0) {
      setError('Select at least one row to confirm.')
      return
    }

    const prefix = descriptionPrefix.trim()
    const payloadItems: BulkCommitItemInput[] = []

    for (let i = 0; i < selectedRows.length; i++) {
      const r = selectedRows[i]
      const amt = Number(r.amount)
      if (!Number.isFinite(amt) || amt <= 0) {
        setError(`Row "${r.description || i + 1}" has an invalid amount.`)
        return
      }
      if (!r.occurredDate) {
        setError(`Row "${r.description || i + 1}" is missing a date.`)
        return
      }

      const rawDesc = r.description.trim()
      const finalDesc = prefix
        ? rawDesc
          ? `${prefix} ${rawDesc}`
          : prefix
        : rawDesc

      const occurredAt =
        splitTx && replaceOriginal
          ? mergeDateWithOriginalTime(r.occurredDate, splitTx.occurred_at)
          : toLocalNoonIso(r.occurredDate)

      payloadItems.push({
        description: finalDesc,
        amount: Number(amt.toFixed(2)),
        category: r.category.trim() || undefined,
        occurredAt,
        txType: r.txType,
        mirrorWalletAccountId:
          canUseWalletMirror && r.txType !== 'expense_personal'
            ? r.mirrorWalletAccountId || null
            : null,
      })
    }

    startCommitTransition(async () => {
      const res = await commitBulkTransactions({
        organizationId,
        items: payloadItems,
        replaceTransactionId: splitTx && replaceOriginal ? splitTx.id : undefined,
      })

      if (res.error) {
        setError(res.error)
        return
      }

      setSuccessInfo({
        insertedCount: res.insertedCount ?? payloadItems.length,
        mirroredCount: res.mirroredCount ?? 0,
        replacedOriginal: Boolean(res.replacedOriginal),
      })
      setRows([])
      setDefaultsExpandedOverride(null)
      setOcrScreenshotCount(0)
      router.refresh()
    })
  }

  const handleCategoriesRefreshed = () => {
    void getOrganizationCategoriesByType(organizationId).then((res) => {
      const inc = res.income.map((c) => c.display_name || c.normalized_name)
      const exp = res.expense.map((c) => c.display_name || c.normalized_name)
      const nextCategories = {
        income: inc.length > 0 ? inc : DEFAULT_INCOME_CATEGORIES,
        expense: exp.length > 0 ? exp : DEFAULT_EXPENSE_CATEGORIES,
      }
      setCategories(nextCategories)

      const nextExpIndex = buildHistoryAffinityIndex(
        preparedHistory,
        nextCategories.expense,
        'expense'
      )
      const nextIncIndex = buildHistoryAffinityIndex(
        preparedHistory,
        nextCategories.income,
        'income'
      )

      setRows((prev) =>
        prev.map((row) => {
          const kind = row.txType === 'income' ? 'income' : 'expense'
          const targetList = kind === 'income' ? nextCategories.income : nextCategories.expense
          const existingMatch = targetList.find(
            (c) => c.trim().toLowerCase() === row.category.trim().toLowerCase()
          )
          if (existingMatch) {
            return existingMatch === row.category ? row : { ...row, category: existingMatch }
          }

          const suggestion = suggestCategory(row.description, {
            orgCategories: targetList,
            savedRules,
            historySamples: preparedHistory,
            affinityIndex: kind === 'income' ? nextIncIndex : nextExpIndex,
            txKind: kind,
          })
          return {
            ...row,
            category: suggestion.category,
            suggestionSource: suggestion.source,
            matchedOn: suggestion.matchedOn,
          }
        })
      )
    })
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          {rows.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLeaveConfirmOpen(true)}
              className="-ml-3 mb-1 text-muted-foreground"
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back to {organizationName}
            </Button>
          ) : (
            <Button asChild variant="ghost" className="-ml-3 mb-1 text-muted-foreground">
              <Link href={`/organizations/${organizationId}`}>
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Back to {organizationName}
              </Link>
            </Button>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
            {splitTx ? 'Itemize / Split Transaction' : 'Bulk Transaction Itemizer'}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Paste an itemized receipt or purchase list, upload screenshots, or press Cmd+V / Ctrl+V to paste a screenshot from clipboard. Review and categorize everything before saving.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 self-start shrink-0 sm:pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setManageCategoriesOpen(true)}
            className="gap-1.5"
          >
            <Tag className="h-4 w-4" />
            Manage Categories
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRulesDialogOpen(true)}
            className="gap-1.5"
          >
            <Sparkles className="h-4 w-4" />
            Keyword Rules ({savedRules.length})
          </Button>
        </div>
      </div>

      {/* Split Warning or Split Banner */}
      {splitTxWarning && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 text-sm text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{splitTxWarning}</span>
        </div>
      )}

      {splitTx && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="pt-4 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Scissors className="h-4 w-4 text-primary" />
                <span>Splitting existing transaction</span>
                <Badge variant="secondary">{formatCurrency(splitTx.amount, currency)}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Original:{' '}
                <span className="font-medium text-foreground">
                  {splitTx.description || 'No description'}
                </span>{' '}
                · <span suppressHydrationWarning>{formatLocalDateInput(splitTx.occurred_at)}</span>
                {splitTx.hasMirroredTransfer && ' · Linked wallet mirror will be replaced if confirmed'}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={replaceOriginal}
                onChange={(e) => setReplaceOriginal(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Replace original transaction on confirm</span>
            </label>
          </CardContent>
        </Card>
      )}

      {/* Success Banner */}
      {successInfo && (
        <Card className="border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800">
          <CardContent className="pt-5 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div className="text-sm">
                <span className="font-semibold">
                  Added {successInfo.insertedCount} transaction
                  {successInfo.insertedCount === 1 ? '' : 's'}!
                </span>
                {successInfo.mirroredCount > 0 &&
                  ` (${successInfo.mirroredCount} mirrored to Personal Wallet)`}
                {successInfo.replacedOriginal && ' Original lump-sum transaction was replaced.'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild size="sm">
                <Link href={`/organizations/${organizationId}/records`}>View in Records</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error Banner */}
      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <BillInputCard
        activeInputTab={activeInputTab}
        onTabChange={setActiveInputTab}
        rawText={rawText}
        onRawTextChange={setRawText}
        expectedTotalInput={expectedTotalInput}
        onExpectedTotalChange={setExpectedTotalInput}
        hasRows={rows.length > 0}
        onClear={() => {
          setRawText('')
          setOcrScreenshotCount(0)
        }}
        onParse={(mode) => runParse(rawText, mode)}
        onOcrFiles={(files) => void handleOcrFiles(files)}
        onClipboardButtonClick={() => void handleClipboardButtonClick()}
        isOcrRunning={isOcrRunning}
        ocrProgress={ocrProgress}
        ocrScreenshotCount={ocrScreenshotCount}
        showRawOcr={showRawOcr}
        onToggleRawOcr={() => setShowRawOcr((v) => !v)}
        parseWarnings={parseWarnings}
      />

      {/* Batch Defaults & Wallet Mirror */}
      <Card>
        <CardHeader className={defaultsExpanded ? 'pb-3' : 'py-3.5'}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <CardTitle className="text-lg">2. Defaults &amp; Optional Wallet Mirror</CardTitle>
              {!defaultsExpanded && (
                <span className="text-xs text-muted-foreground">
                  {defaultTxType === 'expense_business'
                    ? 'Business Expense'
                    : defaultTxType === 'expense_personal'
                    ? 'Personal Expense'
                    : 'Income'}
                  {defaultDate ? ` · ${defaultDate}` : ''}
                  {descriptionPrefix ? ` · Prefix "${descriptionPrefix}"` : ''}
                </span>
              )}
            </div>
            {rows.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDefaultsExpandedOverride(!defaultsExpanded)}
                aria-expanded={defaultsExpanded}
                className="h-8 gap-1 text-xs shrink-0"
              >
                {defaultsExpanded ? (
                  <>
                    <span>Hide defaults</span>
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    <span>Edit defaults</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            )}
          </div>
        </CardHeader>
        {defaultsExpanded && (
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Default Type</Label>
            <div className="flex gap-1.5">
              <Select
                value={defaultTxType}
                onValueChange={(v) => setDefaultTxType(v as BulkImportTxType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense_business">Business Expense</SelectItem>
                  <SelectItem value="expense_personal">Personal Expense</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                </SelectContent>
              </Select>
              {rows.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRows((prev) => prev.map((r) => withUpdatedTxType(r, defaultTxType)))
                  }
                  title="Apply default type to all rows"
                >
                  Apply
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Default Date</Label>
            <div className="flex gap-1.5">
              <Input
                type="date"
                value={defaultDate}
                onChange={(e) => setDefaultDate(e.target.value)}
              />
              {rows.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRows((prev) => prev.map((r) => ({ ...r, occurredDate: defaultDate })))
                  }
                  title="Apply default date to all rows"
                >
                  Apply
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Description Prefix (optional)</Label>
            <Input
              value={descriptionPrefix}
              onChange={(e) => setDescriptionPrefix(e.target.value)}
              placeholder="e.g. [Groceries]"
            />
          </div>

          {canUseWalletMirror && mirrorContext && (
            <div className="space-y-1.5">
              <Label className="text-xs flex items-center gap-1">
                <Wallet className="h-3.5 w-3.5" />
                Link to {mirrorContext.walletOrgName}
              </Label>
              <div className="flex gap-1.5">
                <Select
                  value={mirrorWalletAccountId || '__none__'}
                  onValueChange={(v) =>
                    selectDefaultMirrorAccount(v === '__none__' ? '' : v)
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Org only (Not linked)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Org only (Not linked)</SelectItem>
                    {mirrorContext.accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.name} ({formatCurrency(acc.current_balance, currency)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {rows.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((r) => ({
                          ...r,
                          mirrorWalletAccountId:
                            r.txType === 'expense_personal' ? '' : mirrorWalletAccountId,
                        }))
                      )
                    }
                    title="Apply wallet link to all eligible rows"
                  >
                    Apply
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Mirrors via {mirrorContext.linkedAccountName} (Business Exp &amp; Income).
              </p>
            </div>
          )}
        </CardContent>
        )}
      </Card>

      {/* Reconciliation Strip */}
      {expectedTotal !== null && (
        <Card
          className={
            reconciliationDiff !== null && Math.abs(reconciliationDiff) < 0.01
              ? 'border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800'
              : 'border-amber-300 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800'
          }
        >
          <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>
                Selected Total:{' '}
                <strong className="font-semibold">
                  {formatCurrency(selectedTotal, currency)}
                </strong>
              </span>
              <span className="text-muted-foreground">vs</span>
              <span>
                Expected Bill:{' '}
                <strong className="font-semibold">
                  {formatCurrency(expectedTotal, currency)}
                </strong>
              </span>
              {reconciliationDiff !== null && Math.abs(reconciliationDiff) < 0.01 ? (
                <Badge className="bg-emerald-600 text-white">Exact Match</Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-amber-500 text-amber-700 dark:text-amber-300"
                >
                  Diff: {reconciliationDiff && reconciliationDiff > 0 ? '+' : ''}
                  {formatCurrency(reconciliationDiff ?? 0, currency)}
                </Badge>
              )}
            </div>

            {reconciliationDiff !== null && reconciliationDiff > 0.01 && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    addBlankRow({
                      description: 'Shipping & Platform Fee',
                      amount: String(reconciliationDiff),
                      category: categories.expense.find((c) =>
                        /ship|transport|delivery|other/i.test(c)
                      ),
                    })
                  }
                >
                  + Add Shipping / Fee ({formatCurrency(reconciliationDiff, currency)})
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <StagingTable
        rows={rows}
        categories={categories}
        canUseWalletMirror={canUseWalletMirror}
        mirrorContext={mirrorContext}
        rulesTableAvailable={rulesTableAvailable}
        bulkCategory={bulkCategory}
        onBulkCategoryChange={setBulkCategory}
        bulkType={bulkType}
        onBulkTypeChange={setBulkType}
        bulkMirrorAccountId={bulkMirrorAccountId}
        onBulkMirrorAccountChange={setBulkMirrorAccountId}
        onBulkSetCategory={() =>
          setRows((prev) =>
            prev.map((r) =>
              r.included ? { ...r, category: bulkCategory, suggestionSource: 'manual' } : r
            )
          )
        }
        onBulkSetType={() =>
          setRows((prev) => prev.map((r) => (r.included ? withUpdatedTxType(r, bulkType) : r)))
        }
        onBulkSetMirror={() =>
          setRows((prev) =>
            prev.map((r) =>
              r.included
                ? {
                    ...r,
                    mirrorWalletAccountId:
                      r.txType === 'expense_personal' ? '' : bulkMirrorAccountId,
                  }
                : r
            )
          )
        }
        onAddBlankRow={() => addBlankRow()}
        onRemoveUnchecked={() => setRows((prev) => prev.filter((r) => r.included))}
        onToggleAll={(checked) =>
          setRows((prev) => prev.map((r) => ({ ...r, included: checked })))
        }
        onUpdateRow={updateRow}
        onUpdateRowTxType={(id, nextType) =>
          setRows((prev) =>
            prev.map((item) => (item.id === id ? withUpdatedTxType(item, nextType) : item))
          )
        }
        onRemoveRow={(id) => setRows((prev) => prev.filter((item) => item.id !== id))}
        ruleEditorRowId={ruleEditorRowId}
        ruleKeywordDraft={ruleKeywordDraft}
        onRuleKeywordDraftChange={setRuleKeywordDraft}
        onOpenInlineRuleEditor={openInlineRuleEditor}
        onSaveInlineRule={(row) => void handleSaveInlineRule(row)}
      />

      {/* Sticky Confirm Bar */}
      <div className="sticky bottom-0 z-30 -mx-4 sm:-mx-6 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 px-4 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              <strong>{selectedRows.length}</strong> selected · Total{' '}
              <strong>{formatCurrency(selectedTotal, currency)}</strong>
              {canUseWalletMirror && linkedSelectedCount > 0 && (
                <span className="text-muted-foreground">
                  {' '}
                  · {linkedSelectedCount} linked to Wallet
                </span>
              )}
            </span>
            {uncategorizedSelectedCount > 0 && (
              <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                {uncategorizedSelectedCount} without category
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={selectedRows.length === 0 || isCommitting}
              className="w-full sm:w-auto gap-2 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none"
            >
              {isCommitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {splitTx && replaceOriginal
                ? `Replace Original & Add ${selectedRows.length} Transaction${
                    selectedRows.length === 1 ? '' : 's'
                  }`
                : `Confirm & Add ${selectedRows.length} Transaction${
                    selectedRows.length === 1 ? '' : 's'
                  }`}
            </Button>
          </div>
        </div>
      </div>

      <RulesDialog
        open={rulesDialogOpen}
        onOpenChange={setRulesDialogOpen}
        organizationId={organizationId}
        rules={savedRules}
        rulesTableAvailable={rulesTableAvailable}
        categories={categories}
        onRulesChanged={reapplyCategorization}
      />

      <ManageCategoriesDialog
        open={manageCategoriesOpen}
        onOpenChange={setManageCategoriesOpen}
        organizationId={organizationId}
        onCategoriesChanged={handleCategoriesRefreshed}
      />

      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard staged transactions?</DialogTitle>
            <DialogDescription>
              You have {rows.length} unsaved staged {rows.length === 1 ? 'item' : 'items'}. Leaving
              this page will discard your current import list.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setLeaveConfirmOpen(false)}>
              Stay on Page
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setLeaveConfirmOpen(false)
                router.push(`/organizations/${organizationId}`)
              }}
            >
              Discard &amp; Leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
