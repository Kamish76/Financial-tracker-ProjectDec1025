'use client'

import { useState, useTransition } from 'react'
import { Plus, Trash2, Sparkles } from 'lucide-react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { saveCategoryKeywordRule, deleteCategoryKeywordRule } from './actions'
import type { CategoryRule } from '@/lib/bulk-import/categorizer'

type SavedRule = CategoryRule & { id: string }

type RulesDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  organizationId: string
  rules: SavedRule[]
  rulesTableAvailable: boolean
  categories: {
    income: string[]
    expense: string[]
  }
  onRulesChanged: (nextRules: SavedRule[]) => void
}

export function RulesDialog({
  open,
  onOpenChange,
  organizationId,
  rules,
  rulesTableAvailable,
  categories,
  onRulesChanged,
}: RulesDialogProps) {
  const [keyword, setKeyword] = useState('')
  const [txType, setTxType] = useState<'expense' | 'income'>('expense')
  const [categoryName, setCategoryName] = useState(categories.expense[0] || '')
  const [customCategory, setCustomCategory] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const activeCategoryList = txType === 'income' ? categories.income : categories.expense

  const handleAddRule = () => {
    setError(null)
    const resolvedCategory = (categoryName === '__custom__' ? customCategory : categoryName).trim()
    if (!keyword.trim() || !resolvedCategory) {
      setError('Enter both a keyword and a category.')
      return
    }

    startTransition(async () => {
      const res = await saveCategoryKeywordRule({
        organizationId,
        keyword: keyword.trim(),
        categoryName: resolvedCategory,
        txType,
      })

      if (res.error || !res.rule) {
        setError(res.error || 'Unable to save rule')
        return
      }

      const saved = res.rule
      const filtered = rules.filter(
        (r) => !(r.keyword === saved.keyword && (r.tx_type || 'expense') === (saved.tx_type || 'expense'))
      )
      onRulesChanged([saved, ...filtered])
      setKeyword('')
      setCustomCategory('')
    })
  }

  const handleDelete = (ruleId: string) => {
    setError(null)
    startTransition(async () => {
      const res = await deleteCategoryKeywordRule({ organizationId, ruleId })
      if (res.error) {
        setError(res.error)
        return
      }
      onRulesChanged(rules.filter((r) => r.id !== ruleId))
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Auto-Categorization Keyword Rules
          </DialogTitle>
          <DialogDescription>
            When an item description contains a keyword below, it automatically maps to the chosen category with zero AI cost.
          </DialogDescription>
        </DialogHeader>

        {!rulesTableAvailable && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-300">
            The <code className="font-mono">category_keyword_rules</code> table has not been migrated in Supabase yet. Run <code className="font-mono">022_add_category_keyword_rules.sql</code> to persist rules across sessions.
          </div>
        )}

        <div className="space-y-3 border border-border rounded-lg p-3 bg-muted/30">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <Label className="text-xs">If description contains</Label>
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="e.g. waybill"
                disabled={isPending || !rulesTableAvailable}
              />
            </div>
            <div>
              <Label className="text-xs">Kind</Label>
              <Select
                value={txType}
                onValueChange={(v) => {
                  const nextKind = v as 'expense' | 'income'
                  setTxType(nextKind)
                  const list = nextKind === 'income' ? categories.income : categories.expense
                  setCategoryName(list[0] || '__custom__')
                }}
                disabled={isPending || !rulesTableAvailable}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select
                value={categoryName}
                onValueChange={setCategoryName}
                disabled={isPending || !rulesTableAvailable}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {activeCategoryList.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Custom...</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {categoryName === '__custom__' && (
            <Input
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="Enter custom category name..."
              disabled={isPending || !rulesTableAvailable}
            />
          )}

          {error && <p className="text-xs text-destructive font-medium">{error}</p>}

          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              onClick={handleAddRule}
              disabled={isPending || !rulesTableAvailable}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Rule
            </Button>
          </div>
        </div>

        <div className="max-h-64 overflow-y-auto divide-y divide-border border border-border rounded-lg">
          {rules.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No saved keyword rules yet. Add one above or save directly from any parsed row.
            </div>
          ) : (
            rules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between px-3 py-2 text-sm gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Badge variant="secondary" className="font-mono text-xs shrink-0">
                    {rule.keyword}
                  </Badge>
                  <span className="text-muted-foreground">→</span>
                  <span className="font-medium truncate">{rule.category_name}</span>
                  <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                    {rule.tx_type || 'expense'}
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(rule.id)}
                  disabled={isPending}
                  aria-label={`Delete rule ${rule.keyword}`}
                  className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
