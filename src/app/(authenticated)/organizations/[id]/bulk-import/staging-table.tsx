'use client'

import { BookmarkPlus, Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { CategorySuggestion } from '@/lib/bulk-import/categorizer'
import type { MirrorWalletContext } from '@/lib/wallet-types'
import type { BulkImportTxType } from './actions'

export type StagedRow = {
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

type StagingTableProps = {
  rows: StagedRow[]
  categories: {
    income: string[]
    expense: string[]
  }
  canUseWalletMirror: boolean
  mirrorContext: MirrorWalletContext | null
  rulesTableAvailable: boolean
  bulkCategory: string
  onBulkCategoryChange: (val: string) => void
  bulkType: BulkImportTxType
  onBulkTypeChange: (val: BulkImportTxType) => void
  bulkMirrorAccountId: string
  onBulkMirrorAccountChange: (val: string) => void
  onBulkSetCategory: () => void
  onBulkSetType: () => void
  onBulkSetMirror: () => void
  onAddBlankRow: () => void
  onRemoveUnchecked: () => void
  onToggleAll: (checked: boolean) => void
  onUpdateRow: (id: string, patch: Partial<StagedRow>) => void
  onUpdateRowTxType: (id: string, nextType: BulkImportTxType) => void
  onRemoveRow: (id: string) => void
  ruleEditorRowId: string | null
  ruleKeywordDraft: string
  onRuleKeywordDraftChange: (val: string) => void
  onOpenInlineRuleEditor: (row: StagedRow) => void
  onSaveInlineRule: (row: StagedRow) => void
}

export function StagingTable({
  rows,
  categories,
  canUseWalletMirror,
  mirrorContext,
  rulesTableAvailable,
  bulkCategory,
  onBulkCategoryChange,
  bulkType,
  onBulkTypeChange,
  bulkMirrorAccountId,
  onBulkMirrorAccountChange,
  onBulkSetCategory,
  onBulkSetType,
  onBulkSetMirror,
  onAddBlankRow,
  onRemoveUnchecked,
  onToggleAll,
  onUpdateRow,
  onUpdateRowTxType,
  onRemoveRow,
  ruleEditorRowId,
  ruleKeywordDraft,
  onRuleKeywordDraftChange,
  onOpenInlineRuleEditor,
  onSaveInlineRule,
}: StagingTableProps) {
  const allSelected = rows.length > 0 && rows.every((r) => r.included)

  return (
    <Card>
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-lg">
            3. Review &amp; Edit ({rows.length} {rows.length === 1 ? 'item' : 'items'})
          </CardTitle>
          <CardDescription>
            Uncheck personal items or adjust prices/categories before confirming.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onAddBlankRow}>
            <Plus className="h-4 w-4 mr-1" />
            Add Row
          </Button>
          {rows.some((r) => !r.included) && (
            <Button type="button" size="sm" variant="ghost" onClick={onRemoveUnchecked}>
              Remove Unchecked
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-2.5 border border-border text-xs">
            <span className="font-medium text-muted-foreground mr-1">Bulk assign selected:</span>
            <Select value={bulkCategory} onValueChange={onBulkCategoryChange}>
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
              onClick={onBulkSetCategory}
            >
              Set Category
            </Button>

            <Select
              value={bulkType}
              onValueChange={(v) => onBulkTypeChange(v as BulkImportTxType)}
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
              onClick={onBulkSetType}
            >
              Set Type
            </Button>

            {canUseWalletMirror && mirrorContext && (
              <>
                <Select
                  value={bulkMirrorAccountId || '__none__'}
                  onValueChange={(v) => onBulkMirrorAccountChange(v === '__none__' ? '' : v)}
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
                  onClick={onBulkSetMirror}
                >
                  Set Link
                </Button>
              </>
            )}
          </div>
        )}

        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground border border-dashed border-border rounded-lg">
            No items staged yet. Paste a list or upload screenshots above, or click{' '}
            <strong>Add Row</strong>.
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
                      onChange={(e) => onToggleAll(e.target.checked)}
                      aria-label="Select all rows"
                      className="h-4 w-4 accent-primary"
                    />
                  </th>
                  <th className="p-2.5 text-left min-w-[210px]">Description</th>
                  <th className="p-2.5 text-left w-32">Amount</th>
                  <th className="p-2.5 text-left w-36">Date</th>
                  <th className="p-2.5 text-left min-w-[190px]">Category</th>
                  <th className="p-2.5 text-left w-40">Type</th>
                  {canUseWalletMirror && <th className="p-2.5 text-left w-40">Wallet Link</th>}
                  <th className="p-2.5 text-center w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => {
                  const catList = row.txType === 'income' ? categories.income : categories.expense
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
                          onChange={(e) => onUpdateRow(row.id, { included: e.target.checked })}
                          aria-label={`Include ${row.description}`}
                          className="h-4 w-4 accent-primary"
                        />
                      </td>

                      <td className="p-2 align-top space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={row.description}
                            onChange={(e) => onUpdateRow(row.id, { description: e.target.value })}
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
                              onChange={(e) => onRuleKeywordDraftChange(e.target.value)}
                              placeholder="Keyword..."
                              className="h-7 text-xs flex-1"
                            />
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-xs px-2"
                              onClick={() => onSaveInlineRule(row)}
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
                          onChange={(e) => onUpdateRow(row.id, { amount: e.target.value })}
                          className="h-8 text-xs sm:text-sm text-right font-medium"
                        />
                      </td>

                      <td className="p-2 align-top">
                        <Input
                          type="date"
                          value={row.occurredDate}
                          onChange={(e) => onUpdateRow(row.id, { occurredDate: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </td>

                      <td className="p-2 align-top space-y-1">
                        <div className="flex items-center gap-1">
                          <Select
                            value={
                              isKnownCategory
                                ? catList.find(
                                    (c) => c.toLowerCase() === row.category.trim().toLowerCase()
                                  ) || '__custom__'
                                : '__custom__'
                            }
                            onValueChange={(val) => {
                              if (val === '__custom__') {
                                onUpdateRow(row.id, { category: '', suggestionSource: 'none' })
                              } else {
                                onUpdateRow(row.id, {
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
                              onUpdateRow(row.id, {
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
                            onUpdateRowTxType(row.id, v as BulkImportTxType)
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
                                onUpdateRow(row.id, {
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
                              onClick={() => onOpenInlineRuleEditor(row)}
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
                            onClick={() => onRemoveRow(row.id)}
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
  )
}
