import { tokenizeDescription } from '@/lib/bulk-import/categorizer'
import type { UnlinkedCategoryItem } from '@/lib/category-constants'

export type CategoryHealthInputCategory = {
  id: string
  normalized_name: string
  display_name: string
  type: 'income' | 'expense'
}

export type CategoryHealthInputTx = {
  category_id: string | null
  category: string | null
  type: string
  description: string | null
}

export type CategoryHealthIssue =
  | {
      kind: 'unlinked_duplicate'
      severity: 'high'
      rawName: string
      txCount: number
      suggestedTargetId: string
      suggestedTargetName: string
      reason: string
    }
  | {
      kind: 'dead_category'
      severity: 'medium'
      categoryId: string
      categoryName: string
      reason: string
    }
  | {
      kind: 'overlap_merge'
      severity: 'medium'
      sourceCategoryId: string
      sourceCategoryName: string
      sourceCount: number
      targetCategoryId: string
      targetCategoryName: string
      targetCount: number
      sharedTokens: string[]
      reason: string
    }
  | {
      kind: 'mixed_type'
      severity: 'medium'
      categoryId: string
      categoryName: string
      incomeCount: number
      expenseCount: number
      reason: string
    }
  | {
      kind: 'low_usage'
      severity: 'low'
      categoryId: string
      categoryName: string
      txCount: number
      suggestedTargetId?: string
      suggestedTargetName?: string
      reason: string
    }

export type CategoryHealthReport = {
  issues: CategoryHealthIssue[]
  suggestedUnlinkedTargets: Record<string, string>
  unlinkedCategories: UnlinkedCategoryItem[]
  totalTransactions: number
}

const RELEVANT_TX_TYPES = new Set(['income', 'expense_business', 'expense_personal'])

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[m][n]
}

function singularize(word: string): string {
  const lower = word.trim().toLowerCase()
  if (lower.length >= 4 && lower.endsWith('s') && !lower.endsWith('ss')) {
    return lower.slice(0, -1)
  }
  return lower
}

export function analyzeCategoryHealth(
  categories: CategoryHealthInputCategory[],
  transactions: CategoryHealthInputTx[]
): CategoryHealthReport {
  const relevantTxs = transactions.filter((t) => RELEVANT_TX_TYPES.has(t.type))
  const issues: CategoryHealthIssue[] = []
  const suggestedUnlinkedTargets: Record<string, string> = {}

  const catStats = new Map<
    string,
    { count: number; incomeCount: number; expenseCount: number; tokens: Set<string> }
  >()
  for (const cat of categories) {
    catStats.set(cat.id, { count: 0, incomeCount: 0, expenseCount: 0, tokens: new Set() })
  }

  const unlinkedCounts = new Map<string, number>()

  for (const tx of relevantTxs) {
    if (tx.category_id && catStats.has(tx.category_id)) {
      const s = catStats.get(tx.category_id)!
      s.count += 1
      if (tx.type === 'income') s.incomeCount += 1
      else s.expenseCount += 1
      if (tx.description) {
        for (const tok of tokenizeDescription(tx.description)) {
          s.tokens.add(tok)
        }
      }
    } else if (!tx.category_id && tx.category?.trim()) {
      const raw = tx.category.trim()
      if (raw.toLowerCase() === 'transfer') continue
      unlinkedCounts.set(raw, (unlinkedCounts.get(raw) ?? 0) + 1)
    }
  }

  // 1. Unlinked duplicates matching existing catalogued categories
  for (const [rawName, txCount] of unlinkedCounts.entries()) {
    const rawLower = rawName.toLowerCase()
    if (rawLower === 'capital') continue
    const rawSingular = singularize(rawLower)

    const match = categories.find((c) => {
      if (c.normalized_name.toLowerCase() === 'capital') return false
      const cLower = c.normalized_name.toLowerCase()
      if (cLower === rawLower || singularize(cLower) === rawSingular) return true
      if (rawLower.length >= 4 && cLower.length >= 4 && levenshtein(cLower, rawLower) <= 2) {
        return true
      }
      return false
    })

    if (match) {
      suggestedUnlinkedTargets[rawName] = match.id
      issues.push({
        kind: 'unlinked_duplicate',
        severity: 'high',
        rawName,
        txCount,
        suggestedTargetId: match.id,
        suggestedTargetName: match.display_name || match.normalized_name,
        reason: `${txCount} unlinked "${rawName}" transaction${txCount === 1 ? '' : 's'} match your "${match.display_name}" category.`,
      })
    }
  }

  // 2. Dead categories (0 linked txs, excluding protected 'capital')
  for (const cat of categories) {
    if (cat.normalized_name.toLowerCase() === 'capital') continue
    const s = catStats.get(cat.id)!
    if (s.count === 0) {
      issues.push({
        kind: 'dead_category',
        severity: 'medium',
        categoryId: cat.id,
        categoryName: cat.display_name || cat.normalized_name,
        reason: '0 transactions use this category — safe to delete.',
      })
    }
  }

  // 3. Mixed income + expense usage
  for (const cat of categories) {
    const s = catStats.get(cat.id)!
    if (s.incomeCount > 0 && s.expenseCount > 0) {
      issues.push({
        kind: 'mixed_type',
        severity: 'medium',
        categoryId: cat.id,
        categoryName: cat.display_name || cat.normalized_name,
        incomeCount: s.incomeCount,
        expenseCount: s.expenseCount,
        reason: `Used on both ${s.incomeCount} income and ${s.expenseCount} expense transactions.`,
      })
    }
  }

  // 4. Cross-category description token overlap
  const activeCats = categories.filter(
    (c) => c.normalized_name.toLowerCase() !== 'capital' && (catStats.get(c.id)?.count ?? 0) > 0
  )
  const tokenDocFreq = new Map<string, number>()
  for (const c of activeCats) {
    for (const tok of catStats.get(c.id)!.tokens) {
      tokenDocFreq.set(tok, (tokenDocFreq.get(tok) ?? 0) + 1)
    }
  }
  const commonThreshold = Math.max(3, Math.ceil(activeCats.length * 0.5))

  const overlapFlaggedSources = new Set<string>()
  for (let i = 0; i < activeCats.length; i++) {
    for (let j = i + 1; j < activeCats.length; j++) {
      const a = activeCats[i]
      const b = activeCats[j]
      if (a.type !== b.type) continue

      const aTokens = catStats.get(a.id)!.tokens
      const bTokens = catStats.get(b.id)!.tokens
      if (aTokens.size === 0 || bTokens.size === 0) continue

      const shared = Array.from(aTokens).filter(
        (t) => bTokens.has(t) && (tokenDocFreq.get(t) ?? 0) <= commonThreshold
      )
      if (shared.length === 0) continue

      const unionSize = new Set([...aTokens, ...bTokens]).size
      const jaccard = unionSize > 0 ? shared.length / unionSize : 0
      if (jaccard >= 0.15 || shared.length >= 2) {
        const aCount = catStats.get(a.id)!.count
        const bCount = catStats.get(b.id)!.count
        const [source, sourceCount, target, targetCount] =
          aCount <= bCount ? [a, aCount, b, bCount] : [b, bCount, a, aCount]

        if (overlapFlaggedSources.has(source.id)) continue
        overlapFlaggedSources.add(source.id)

        issues.push({
          kind: 'overlap_merge',
          severity: 'medium',
          sourceCategoryId: source.id,
          sourceCategoryName: source.display_name || source.normalized_name,
          sourceCount,
          targetCategoryId: target.id,
          targetCategoryName: target.display_name || target.normalized_name,
          targetCount,
          sharedTokens: shared.slice(0, 4),
          reason: `Shares item keywords (${shared.slice(0, 3).join(', ')}) with "${target.display_name || target.normalized_name}".`,
        })
      }
    }
  }

  // 5. Low-usage categories (1-2 txs when org has >= 20 txs)
  if (relevantTxs.length >= 20) {
    for (const cat of activeCats) {
      if (overlapFlaggedSources.has(cat.id)) continue
      const s = catStats.get(cat.id)!
      if (s.count >= 1 && s.count <= 2) {
        // Suggest highest-count same-type category as merge fallback
        const sameTypeTargets = activeCats
          .filter((other) => other.id !== cat.id && other.type === cat.type)
          .sort((x, y) => (catStats.get(y.id)?.count ?? 0) - (catStats.get(x.id)?.count ?? 0))
        const fallbackTarget = sameTypeTargets[0]

        issues.push({
          kind: 'low_usage',
          severity: 'low',
          categoryId: cat.id,
          categoryName: cat.display_name || cat.normalized_name,
          txCount: s.count,
          suggestedTargetId: fallbackTarget?.id,
          suggestedTargetName: fallbackTarget
            ? fallbackTarget.display_name || fallbackTarget.normalized_name
            : undefined,
          reason: `Only ${s.count} transaction${s.count === 1 ? '' : 's'} out of ${relevantTxs.length} — consider merging to keep auto-categorization sharp.`,
        })
      }
    }
  }

  const severityOrder: Record<CategoryHealthIssue['severity'], number> = {
    high: 0,
    medium: 1,
    low: 2,
  }
  issues.sort((x, y) => severityOrder[x.severity] - severityOrder[y.severity])

  const unlinkedCategories: UnlinkedCategoryItem[] = Array.from(unlinkedCounts.entries())
    .map(([raw_name, count]) => ({ raw_name, count }))
    .sort((a, b) => b.count - a.count || a.raw_name.localeCompare(b.raw_name))

  return {
    issues,
    suggestedUnlinkedTargets,
    unlinkedCategories,
    totalTransactions: relevantTxs.length,
  }
}
