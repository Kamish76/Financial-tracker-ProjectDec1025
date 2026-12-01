import { describe, it, expect } from 'vitest'
import {
  analyzeCategoryHealth,
  type CategoryHealthInputCategory,
  type CategoryHealthInputTx,
} from '@/lib/category-health'

describe('analyzeCategoryHealth', () => {
  const categories: CategoryHealthInputCategory[] = [
    { id: 'cat-sales', normalized_name: 'sales', display_name: 'Sales', type: 'income' },
    { id: 'cat-mat', normalized_name: 'materials', display_name: 'Materials', type: 'expense' },
    { id: 'cat-sup', normalized_name: 'supplies', display_name: 'Supplies', type: 'expense' },
    { id: 'cat-dead', normalized_name: 'day 4 vsu', display_name: 'Day 4 Vsu', type: 'expense' },
    { id: 'cat-event', normalized_name: 'event', display_name: 'Event', type: 'expense' },
    { id: 'cat-cap', normalized_name: 'capital', display_name: 'Capital', type: 'expense' },
    { id: 'cat-tiny', normalized_name: 'odd cafe', display_name: 'Odd Cafe', type: 'expense' },
  ]

  it('detects unlinked duplicates, dead categories, mixed types, overlapping pairs, low usage, and protects Capital', () => {
    const txs: CategoryHealthInputTx[] = [
      // Materials (6 txs)
      ...Array.from({ length: 6 }, (_, i) => ({
        category_id: 'cat-mat',
        category: 'Materials',
        type: 'expense_business',
        description: `keychain ring paper bag item ${i}`,
      })),
      // Supplies (3 txs) sharing keychain + paper bag tokens with Materials -> overlap_merge
      ...Array.from({ length: 3 }, () => ({
        category_id: 'cat-sup',
        category: 'Supplies',
        type: 'expense_business',
        description: 'paper bag keychain ring',
      })),
      // Event (mixed income + expense)
      { category_id: 'cat-event', category: 'Event', type: 'income', description: 'booth sales' },
      { category_id: 'cat-event', category: 'Event', type: 'expense_business', description: 'booth fee' },
      { category_id: 'cat-event', category: 'Event', type: 'expense_business', description: 'weekender' },
      // Sales (8 txs)
      ...Array.from({ length: 8 }, (_, i) => ({
        category_id: 'cat-sales',
        category: 'Sales',
        type: 'income',
        description: `event sales ${i}`,
      })),
      // Low usage (1 tx, total >= 20)
      { category_id: 'cat-tiny', category: 'Odd Cafe', type: 'expense_business', description: 'registration' },
      // Unlinked plural match ("Material" -> "Materials")
      { category_id: null, category: 'Material', type: 'expense_personal', description: 'stall mantel' },
      // Unlinked Capital (protected)
      { category_id: null, category: 'Capital', type: 'expense_personal', description: 'starting capital' },
    ]

    const report = analyzeCategoryHealth(categories, txs)

    expect(report.suggestedUnlinkedTargets['Material']).toBe('cat-mat')
    expect(report.suggestedUnlinkedTargets['Capital']).toBeUndefined()
    expect(report.unlinkedCategories).toEqual([
      { raw_name: 'Capital', count: 1 },
      { raw_name: 'Material', count: 1 },
    ])

    const kinds = report.issues.map((i) => i.kind)
    expect(kinds).toContain('unlinked_duplicate')
    expect(kinds).toContain('dead_category')
    expect(kinds).toContain('mixed_type')
    expect(kinds).toContain('overlap_merge')
    expect(kinds).toContain('low_usage')

    // Capital is never flagged as dead or low_usage
    expect(
      report.issues.some(
        (i) =>
          (i.kind === 'dead_category' || i.kind === 'low_usage') &&
          i.categoryId === 'cat-cap'
      )
    ).toBe(false)

    const overlap = report.issues.find((i) => i.kind === 'overlap_merge')
    expect(overlap && overlap.kind === 'overlap_merge' ? overlap.sourceCategoryId : null).toBe(
      'cat-sup'
    )
    expect(overlap && overlap.kind === 'overlap_merge' ? overlap.targetCategoryId : null).toBe(
      'cat-mat'
    )
  })
})
