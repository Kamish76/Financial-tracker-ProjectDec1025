'use client'

import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BookmarkPlus,
  CheckCircle2,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Tag,
  Trash2,
  AlertTriangle,
  Wallet,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
  type CategorySuggestion,
} from '@/lib/bulk-import/categorizer'
import { getOrganizationCategoriesByType } from '@/lib/categories'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '@/lib/category-constants'
import { ManageCategoriesDialog } from '../settings/manage-categories-dialog'
import {
  extractClipboardImageFiles,
  extractTextFromImages,
  type OcrProgress,
} from '@/lib/bulk-import/ocr'
import { normalizeForOverlapCheck } from '@/lib/bulk-import/ocr-layout'
import {
  commitBulkTransactions,
  saveCategoryKeywordRule,
  type BulkCommitItemInput,
  type BulkImportContext,
  type BulkImportTxType,
} from './actions'
import { RulesDialog } from './rules-dialog'

type StagedRow = {
  id: string
  included: boolean
  description: string
  amount: string
  occurredDate: string
  txType: BulkImportTxType
  category: string
  suggestionSource: CategorySuggestion['source'] | 'manual'
  matchedOn?: string
  isAdjustment?: boolean
  possibleDuplicate?: boolean
  mirrorWalletAccountId: string
}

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

    if (result.detectedTotal !== null && ((mode === 'replace' && !splitTx) || !expectedTotalInput.trim())) {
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
      setError('Clipboard read was blocked by the browser. Press Cmd+V / Ctrl+V anywhere on this page to paste.')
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
        (r) => !(r.keyword === saved.keyword && (r.tx_type || 'expense') === (saved.tx_type || 'expense'))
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

  const allSelected = rows.length > 0 && rows.every((r) => r.included)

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
      setOcrScreenshotCount(0)
      router.refresh()
    })
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 pb-28">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Button asChild variant="ghost" className="-ml-3 mb-1 text-muted-foreground">
            <Link href={`/organizations/${organizationId}`}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back to {organizationName}
            </Link>
          </Button>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
            {splitTx ? 'Itemize / Split Transaction' : 'Bulk Transaction Itemizer'}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Paste a Shopee bill, purchase list, upload screenshots, or press Cmd+V / Ctrl+V to paste a screenshot from clipboard. Review and categorize everything before saving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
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
                Original: <span className="font-medium text-foreground">{splitTx.description || 'No description'}</span> ·{' '}
                <span suppressHydrationWarning>{formatLocalDateInput(splitTx.occurred_at)}</span>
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
                  Added {successInfo.insertedCount} transaction{successInfo.insertedCount === 1 ? '' : 's'}!
                </span>
                {successInfo.mirroredCount > 0 && ` (${successInfo.mirroredCount} mirrored to Personal Wallet)`}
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

      {/* Input Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">1. Import Bill or Purchase List</CardTitle>
          <CardDescription>
            Nothing is saved yet — parsing only populates the review table below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs
            value={activeInputTab}
            onValueChange={(v) => setActiveInputTab(v as 'text' | 'ocr')}
          >
            <TabsList>
              <TabsTrigger value="text" className="gap-1.5">
                <ClipboardPaste className="h-4 w-4" />
                Paste Text / List
              </TabsTrigger>
              <TabsTrigger value="ocr" className="gap-1.5">
                <ImagePlus className="h-4 w-4" />
                Screenshots (Free OCR)
              </TabsTrigger>
            </TabsList>

            <TabsContent value="text" className="space-y-3 pt-3">
              <Textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Paste Shopee / SPayLater orders, notes, or spreadsheet rows. Examples:\n12 Nov 2026\nA6 Thermal Waybill Stickers 500pcs - ₱245.00\n2x Bubble Wrap Roll @ 180\nPacking Tape 6pcs ₱150.00\nOrder Total: ₱755.00`}
                className="font-mono text-xs sm:text-sm"
              />
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="w-full sm:w-56">
                  <Label htmlFor="expected-total" className="text-xs text-muted-foreground">
                    Expected Bill Total (optional check)
                  </Label>
                  <Input
                    id="expected-total"
                    type="number"
                    step="0.01"
                    value={expectedTotalInput}
                    onChange={(e) => setExpectedTotalInput(e.target.value)}
                    placeholder="e.g. 1450.00"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {rawText && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setRawText('')
                        setOcrScreenshotCount(0)
                      }}
                    >
                      Clear
                    </Button>
                  )}
                  {rows.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => runParse(rawText, 'append')}
                      disabled={!rawText.trim()}
                    >
                      Parse & Append
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={() => runParse(rawText, 'replace')}
                    disabled={!rawText.trim()}
                  >
                    {rows.length > 0 ? 'Parse & Replace List' : 'Parse Items'}
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="ocr" className="space-y-3 pt-3">
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:bg-muted/40 transition-colors">
                <ImagePlus className="h-8 w-8 text-muted-foreground mb-2" />
                <span className="text-sm font-medium text-foreground">
                  {isOcrRunning
                    ? 'Reading screenshots locally in your browser...'
                    : 'Click to select screenshots, or press Cmd+V / Ctrl+V anywhere to paste'}
                </span>
                <span className="text-xs text-muted-foreground mt-1">
                  100% local via Tesseract.js — no images leave your device, no AI API cost.
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={isOcrRunning}
                  onChange={(e) => {
                    handleOcrFiles(e.target.files)
                    e.target.value = ''
                  }}
                  className="hidden"
                />
              </label>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                {ocrScreenshotCount > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    <strong>{ocrScreenshotCount}</strong> screenshot
                    {ocrScreenshotCount === 1 ? '' : 's'} scanned — scroll down in Shopee and press{' '}
                    <kbd className="px-1 py-0.5 rounded bg-muted border border-border text-[11px]">
                      Cmd+V
                    </kbd>{' '}
                    /{' '}
                    <kbd className="px-1 py-0.5 rounded bg-muted border border-border text-[11px]">
                      Ctrl+V
                    </kbd>{' '}
                    to append the next part (overlapping items are auto-unchecked).
                  </p>
                ) : (
                  <span />
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isOcrRunning}
                  onClick={handleClipboardButtonClick}
                  className="gap-1.5 shrink-0 self-end sm:self-auto"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste Screenshot from Clipboard
                </Button>
              </div>

              {isOcrRunning && ocrProgress && (
                <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Image {ocrProgress.fileIndex + 1} of {ocrProgress.totalFiles}:{' '}
                      {ocrProgress.fileName}
                    </span>
                    <span className="text-muted-foreground">
                      {ocrProgress.status} ({ocrProgress.progress}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${ocrProgress.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {rawText && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowRawOcr((v) => !v)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {showRawOcr ? 'Hide extracted OCR text' : 'Inspect / edit extracted OCR text'}
                    </button>
                    {showRawOcr && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => runParse(rawText, 'replace')}
                      >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        Re-parse Text
                      </Button>
                    )}
                  </div>
                  {showRawOcr && (
                    <Textarea
                      rows={5}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      className="font-mono text-xs"
                    />
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>

          {parseWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 space-y-1">
              {parseWarnings.map((w, idx) => (
                <p key={idx} className="text-xs text-amber-800 dark:text-amber-300">
                  • {w}
                </p>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Batch Defaults & Wallet Mirror */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">2. Defaults & Optional Wallet Mirror</CardTitle>
        </CardHeader>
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
              placeholder="e.g. [Shopee]"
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
                <strong className="font-semibold">{formatCurrency(selectedTotal, currency)}</strong>
              </span>
              <span className="text-muted-foreground">vs</span>
              <span>
                Expected Bill:{' '}
                <strong className="font-semibold">{formatCurrency(expectedTotal, currency)}</strong>
              </span>
              {reconciliationDiff !== null && Math.abs(reconciliationDiff) < 0.01 ? (
                <Badge className="bg-emerald-600 text-white">Exact Match</Badge>
              ) : (
                <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-300">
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

      {/* Staging Review Table */}
      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">
              3. Review & Edit ({rows.length} {rows.length === 1 ? 'item' : 'items'})
            </CardTitle>
            <CardDescription>
              Uncheck personal items or adjust prices/categories before confirming.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => addBlankRow()}>
              <Plus className="h-4 w-4 mr-1" />
              Add Row
            </Button>
            {rows.some((r) => !r.included) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setRows((prev) => prev.filter((r) => r.included))}
              >
                Remove Unchecked
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-2.5 border border-border text-xs">
              <span className="font-medium text-muted-foreground mr-1">Bulk assign selected:</span>
              <Select value={bulkCategory} onValueChange={setBulkCategory}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue placeholder="Pick category..." />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(new Set([...categories.expense, ...categories.income])).map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8 text-xs"
                disabled={!bulkCategory}
                onClick={() =>
                  setRows((prev) =>
                    prev.map((r) =>
                      r.included
                        ? { ...r, category: bulkCategory, suggestionSource: 'manual' }
                        : r
                    )
                  )
                }
              >
                Set Category
              </Button>

              <Select
                value={bulkType}
                onValueChange={(v) => setBulkType(v as BulkImportTxType)}
              >
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense_business">Business Expense</SelectItem>
                  <SelectItem value="expense_personal">Personal Expense</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8 text-xs"
                onClick={() =>
                  setRows((prev) =>
                    prev.map((r) => (r.included ? withUpdatedTxType(r, bulkType) : r))
                  )
                }
              >
                Set Type
              </Button>

              {canUseWalletMirror && mirrorContext && (
                <>
                  <Select
                    value={bulkMirrorAccountId || '__none__'}
                    onValueChange={(v) =>
                      setBulkMirrorAccountId(v === '__none__' ? '' : v)
                    }
                  >
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue placeholder="Wallet link..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Org only (Not linked)</SelectItem>
                      {mirrorContext.accounts.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id}>
                          {acc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    onClick={() =>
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
                  >
                    Set Link
                  </Button>
                </>
              )}
            </div>
          )}

          {rows.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground border border-dashed border-border rounded-lg">
              No items staged yet. Paste a list or upload screenshots above, or click <strong>Add Row</strong>.
            </div>
          ) : (
            <div className="border border-border rounded-lg overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-xs text-muted-foreground uppercase">
                    <th className="p-2.5 text-center w-10">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => ({ ...r, included: e.target.checked }))
                          )
                        }
                        aria-label="Select all rows"
                        className="h-4 w-4 accent-primary"
                      />
                    </th>
                    <th className="p-2.5 text-left min-w-[210px]">Description</th>
                    <th className="p-2.5 text-left w-32">Amount</th>
                    <th className="p-2.5 text-left w-36">Date</th>
                    <th className="p-2.5 text-left min-w-[190px]">Category</th>
                    <th className="p-2.5 text-left w-40">Type</th>
                    {canUseWalletMirror && (
                      <th className="p-2.5 text-left w-40">Wallet Link</th>
                    )}
                    <th className="p-2.5 text-center w-20">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => {
                    const catList =
                      row.txType === 'income' ? categories.income : categories.expense
                    const isKnownCategory = catList.some(
                      (c) => c.toLowerCase() === row.category.trim().toLowerCase()
                    )

                    return (
                      <tr
                        key={row.id}
                        className={row.included ? 'bg-card' : 'bg-muted/30 opacity-60'}
                      >
                        <td className="p-2.5 text-center align-top pt-3.5">
                          <input
                            type="checkbox"
                            checked={row.included}
                            onChange={(e) => updateRow(row.id, { included: e.target.checked })}
                            aria-label={`Include ${row.description}`}
                            className="h-4 w-4 accent-primary"
                          />
                        </td>

                        <td className="p-2 align-top space-y-1">
                          <div className="flex items-center gap-1.5">
                            <Input
                              value={row.description}
                              onChange={(e) => updateRow(row.id, { description: e.target.value })}
                              placeholder="Item description"
                              className="h-8 text-xs sm:text-sm"
                            />
                            {row.possibleDuplicate && (
                              <Badge
                                variant="outline"
                                className="text-[10px] border-amber-400 text-amber-700 dark:text-amber-300 shrink-0"
                                title="Matched an item from a previous scrolling screenshot"
                              >
                                Duplicate?
                              </Badge>
                            )}
                          </div>
                          {ruleEditorRowId === row.id && (
                            <div className="flex items-center gap-1.5 pt-1">
                              <Input
                                value={ruleKeywordDraft}
                                onChange={(e) => setRuleKeywordDraft(e.target.value)}
                                placeholder="Keyword..."
                                className="h-7 text-xs flex-1"
                              />
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 text-xs px-2"
                                onClick={() => handleSaveInlineRule(row)}
                              >
                                Save Rule
                              </Button>
                            </div>
                          )}
                        </td>

                        <td className="p-2 align-top">
                          <Input
                            type="number"
                            step="0.01"
                            value={row.amount}
                            onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                            className="h-8 text-xs sm:text-sm text-right font-medium"
                          />
                        </td>

                        <td className="p-2 align-top">
                          <Input
                            type="date"
                            value={row.occurredDate}
                            onChange={(e) => updateRow(row.id, { occurredDate: e.target.value })}
                            className="h-8 text-xs"
                          />
                        </td>

                        <td className="p-2 align-top space-y-1">
                          <div className="flex items-center gap-1">
                            <Select
                              value={
                                isKnownCategory
                                  ? catList.find(
                                      (c) =>
                                        c.toLowerCase() === row.category.trim().toLowerCase()
                                    ) || '__custom__'
                                  : '__custom__'
                              }
                              onValueChange={(val) => {
                                if (val === '__custom__') {
                                  updateRow(row.id, { category: '', suggestionSource: 'none' })
                                } else {
                                  updateRow(row.id, {
                                    category: val,
                                    suggestionSource: 'manual',
                                  })
                                }
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Category" />
                              </SelectTrigger>
                              <SelectContent>
                                {catList.map((cat) => (
                                  <SelectItem key={cat} value={cat}>
                                    {cat}
                                  </SelectItem>
                                ))}
                                <SelectItem value="__custom__">Custom / Unset</SelectItem>
                              </SelectContent>
                            </Select>
                            {row.suggestionSource === 'rule' && (
                              <Badge variant="secondary" className="text-[10px] shrink-0">
                                Rule
                              </Badge>
                            )}
                            {row.suggestionSource === 'history' && (
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                History
                              </Badge>
                            )}
                            {row.suggestionSource === 'builtin' && (
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                Auto
                              </Badge>
                            )}
                            {!row.category.trim() && (
                              <Badge
                                variant="outline"
                                className="text-[10px] border-amber-400 text-amber-700 dark:text-amber-300 shrink-0"
                              >
                                Review
                              </Badge>
                            )}
                          </div>
                          {(!isKnownCategory || !row.category.trim()) && (
                            <Input
                              value={row.category}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  category: e.target.value,
                                  suggestionSource: e.target.value.trim() ? 'manual' : 'none',
                                })
                              }
                              placeholder="Type custom category..."
                              className="h-7 text-xs"
                            />
                          )}
                        </td>

                        <td className="p-2 align-top">
                          <Select
                            value={row.txType}
                            onValueChange={(v) =>
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id
                                    ? withUpdatedTxType(item, v as BulkImportTxType)
                                    : item
                                )
                              )
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="expense_business">Business Exp</SelectItem>
                              <SelectItem value="expense_personal">Personal Exp</SelectItem>
                              <SelectItem value="income">Income</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>

                        {canUseWalletMirror && mirrorContext && (
                          <td className="p-2 align-top">
                            {row.txType === 'expense_personal' ? (
                              <span className="inline-flex items-center h-8 px-2 text-xs text-muted-foreground">
                                Org only
                              </span>
                            ) : (
                              <Select
                                value={row.mirrorWalletAccountId || '__none__'}
                                onValueChange={(v) =>
                                  updateRow(row.id, {
                                    mirrorWalletAccountId: v === '__none__' ? '' : v,
                                  })
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="Not linked" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none__">Not linked</SelectItem>
                                  {mirrorContext.accounts.map((acc) => (
                                    <SelectItem key={acc.id} value={acc.id}>
                                      {acc.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          </td>
                        )}

                        <td className="p-2 align-top text-center">
                          <div className="flex items-center justify-center gap-0.5">
                            {rulesTableAvailable && row.category.trim() && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openInlineRuleEditor(row)}
                                title="Save keyword rule for this category"
                                className="h-8 w-8 text-muted-foreground hover:text-primary"
                              >
                                <BookmarkPlus className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setRows((prev) => prev.filter((item) => item.id !== row.id))
                              }
                              title="Remove row"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sticky Confirm Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 px-4 py-3">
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
              className="w-full sm:w-auto gap-2"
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
        onCategoriesChanged={() => {
          void getOrganizationCategoriesByType(organizationId).then((res) => {
            const inc = res.income.map((c) => c.display_name || c.normalized_name)
            const exp = res.expense.map((c) => c.display_name || c.normalized_name)
            setCategories({
              income: inc.length > 0 ? inc : DEFAULT_INCOME_CATEGORIES,
              expense: exp.length > 0 ? exp : DEFAULT_EXPENSE_CATEGORIES,
            })
          })
        }}
      />
    </div>
  )
}
