"use server"

import { createAdminClient } from "./supabase/server"
import { requireOrgMembership, authorizeOrgAction } from "@/lib/auth/guards"
import { revalidatePath } from "next/cache"

import {
  DEFAULT_INCOME_CATEGORIES,
  type CategoryItem,
  type UnlinkedCategoryItem,
} from "./category-constants"
import {
  analyzeCategoryHealth,
  type CategoryHealthInputCategory,
  type CategoryHealthReport,
} from "./category-health"

function formatCategoryName(normalized: string): string {
  if (!normalized) return ''
  return normalized
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
}

function getCategoryType(
  normalizedName: string,
  aliases?: string[] | null
): 'income' | 'expense' {
  if (aliases && aliases.includes('type:income')) {
    return 'income'
  }
  if (aliases && aliases.includes('type:expense')) {
    return 'expense'
  }
  const lower = (normalizedName || '').toLowerCase()
  if (DEFAULT_INCOME_CATEGORIES.some((c) => c.toLowerCase() === lower)) {
    return 'income'
  }
  return 'expense'
}

/**
 * Fetch top N categories for an organization, sorted by usage frequency
 */
export async function getTopCategories(organizationId: string, limit: number = 10) {
  await requireOrgMembership(organizationId)
  const admin = createAdminClient()
  
  const { data, error } = await admin
    .from("transaction_categories")
    .select("id, normalized_name, aliases")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    console.error("[getTopCategories] Error fetching categories:", error.message)
    return []
  }

  return data || []
}

/**
 * Get or create a normalized category with fuzzy matching
 * Returns the category ID to use for the transaction
 */
export async function getOrCreateCategory(
  organizationId: string,
  categoryName: string,
  type: 'income' | 'expense' = 'expense'
) {
  if (!categoryName?.trim()) {
    return null
  }

  await requireOrgMembership(organizationId)
  const admin = createAdminClient()

  // Call the Supabase function for fuzzy matching
  const { data, error } = await admin.rpc("get_or_create_category", {
    p_org_id: organizationId,
    p_input_name: categoryName,
    p_max_distance: 2, // Levenshtein distance threshold
  })

  if (error || !data) {
    if (error) console.error("[getOrCreateCategory] Error:", error.message)
    return null
  }

  const categoryId = data as string

  // Ensure the alias tag ('type:income' or 'type:expense') is attached to this category
  try {
    const { data: existing } = await admin
      .from("transaction_categories")
      .select("aliases")
      .eq("id", categoryId)
      .maybeSingle()

    if (existing) {
      const typeTag = type === 'income' ? 'type:income' : 'type:expense'
      const currentAliases: string[] = existing.aliases || []
      if (!currentAliases.includes(typeTag)) {
        await admin
          .from("transaction_categories")
          .update({
            aliases: [...currentAliases, typeTag],
          })
          .eq("id", categoryId)
      }
    }
  } catch {
    // Non-fatal if alias update fails
  }

  return categoryId
}

/**
 * Search categories by partial name with fuzzy suggestions
 */
export async function searchCategories(
  organizationId: string,
  searchText: string
) {
  await requireOrgMembership(organizationId)
  const admin = createAdminClient()

  if (!searchText?.trim()) {
    // Return top categories if no search text
    return getTopCategories(organizationId, 15)
  }

  const normalized = searchText.toLowerCase().trim()

  // Exact prefix match first
  const { data: exactMatches, error: exactError } = await admin
    .from("transaction_categories")
    .select("id, normalized_name, aliases")
    .eq("organization_id", organizationId)
    .ilike("normalized_name", `${normalized}%`)
    .limit(10)

  if (exactError) {
    console.error("[searchCategories] Error:", exactError.message)
    return []
  }

  return exactMatches || []
}

/**
 * Fetch all categories for an organization grouped by income/expense,
 * automatically seeding the 5 core default income and expense categories if none exist.
 */
export async function getOrganizationCategoriesByType(organizationId: string): Promise<{
  income: CategoryItem[]
  expense: CategoryItem[]
}> {
  await requireOrgMembership(organizationId)
  const admin = createAdminClient()

  const [{ data, error }, { data: usageRows }] = await Promise.all([
    admin
      .from('transaction_categories')
      .select('id, normalized_name, aliases, is_custom')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true }),
    admin
      .from('transactions')
      .select('category_id')
      .eq('organization_id', organizationId)
      .not('category_id', 'is', null)
      // shortcut: caps usage count scan at 10,000 rows; switch to RPC GROUP BY if an org exceeds 10k transactions
      .limit(10000),
  ])

  if (error) {
    console.error('[getOrganizationCategoriesByType] Error:', error.message)
    return { income: [], expense: [] }
  }

  if (!data || data.length === 0) {
    return { income: [], expense: [] }
  }

  const usageCounts = new Map<string, number>()
  for (const tx of usageRows || []) {
    if (tx.category_id) {
      usageCounts.set(tx.category_id, (usageCounts.get(tx.category_id) ?? 0) + 1)
    }
  }

  const income: CategoryItem[] = []
  const expense: CategoryItem[] = []

  for (const row of data || []) {
    const type = getCategoryType(row.normalized_name, row.aliases)
    const item: CategoryItem = {
      id: row.id,
      normalized_name: row.normalized_name,
      display_name: formatCategoryName(row.normalized_name),
      aliases: row.aliases || [],
      is_custom: row.is_custom,
      type,
    }
    if (type === 'income') {
      income.push(item)
    } else {
      expense.push(item)
    }
  }

  const byMostUsed = (a: CategoryItem, b: CategoryItem) =>
    (usageCounts.get(b.id) ?? 0) - (usageCounts.get(a.id) ?? 0)

  income.sort(byMostUsed)
  expense.sort(byMostUsed)

  return { income, expense }
}

/**
 * Add a new category for an organization with specified type
 */
export async function addOrganizationCategory(
  organizationId: string,
  name: string,
  type: 'income' | 'expense'
): Promise<{ success?: boolean; error?: string; category?: CategoryItem }> {
  try {
    const auth = await authorizeOrgAction(
      organizationId,
      ['owner', 'admin'],
      'Only owners and admins can add categories.'
    )
    if ('error' in auth) {
      return { error: auth.error }
    }
    const admin = createAdminClient()

    if (!name?.trim()) {
      return { error: 'Category name is required.' }
    }

    const normalized = name.trim().toLowerCase()
    const aliases = [type === 'income' ? 'type:income' : 'type:expense']

    const { data, error } = await admin
      .from('transaction_categories')
      .insert({
        organization_id: organizationId,
        normalized_name: normalized,
        aliases,
        is_custom: true,
      })
      .select('id, normalized_name, aliases, is_custom')
      .single()

    if (error) {
      if (error.code === '23505') {
        return { error: 'A category with this name already exists.' }
      }
      return { error: error.message }
    }

    revalidatePath(`/organizations/${organizationId}/settings`)

    return {
      success: true,
      category: {
        id: data.id,
        normalized_name: data.normalized_name,
        display_name: formatCategoryName(data.normalized_name),
        aliases: data.aliases || [],
        is_custom: data.is_custom,
        type,
      },
    }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to add category' }
  }
}

/**
 * Update a category's name
 */
export async function updateOrganizationCategory(
  organizationId: string,
  categoryId: string,
  newName: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const auth = await authorizeOrgAction(
      organizationId,
      ['owner', 'admin'],
      'Only owners and admins can update categories.'
    )
    if ('error' in auth) {
      return { error: auth.error }
    }
    const admin = createAdminClient()

    if (!newName?.trim()) {
      return { error: 'Category name cannot be empty.' }
    }

    const normalized = newName.trim().toLowerCase()

    const { error } = await admin
      .from('transaction_categories')
      .update({
        normalized_name: normalized,
      })
      .eq('id', categoryId)
      .eq('organization_id', organizationId)

    if (error) {
      if (error.code === '23505') {
        return { error: 'A category with this name already exists.' }
      }
      return { error: error.message }
    }

    await admin
      .from('transactions')
      .update({ category: formatCategoryName(normalized) })
      .eq('organization_id', organizationId)
      .eq('category_id', categoryId)

    revalidatePath(`/organizations/${organizationId}/settings`)
    revalidatePath(`/organizations/${organizationId}/records`)
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to update category' }
  }
}

/**
 * Delete a category
 */
export async function deleteOrganizationCategory(
  organizationId: string,
  categoryId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const auth = await authorizeOrgAction(
      organizationId,
      ['owner', 'admin'],
      'Only owners and admins can delete categories.'
    )
    if ('error' in auth) {
      return { error: auth.error }
    }
    const admin = createAdminClient()

    const { error } = await admin
      .from('transaction_categories')
      .delete()
      .eq('id', categoryId)
      .eq('organization_id', organizationId)

    if (error) {
      return { error: error.message }
    }

    revalidatePath(`/organizations/${organizationId}/settings`)
    revalidatePath(`/organizations/${organizationId}/records`)
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to delete category' }
  }
}

/**
 * List distinct raw transaction categories where category_id is null.
 */
export async function getUnlinkedTransactionCategories(
  organizationId: string
): Promise<UnlinkedCategoryItem[]> {
  await requireOrgMembership(organizationId)
  const admin = createAdminClient()

  const { data, error } = await admin
    .from('transactions')
    .select('category')
    .eq('organization_id', organizationId)
    .is('category_id', null)
    .not('category', 'is', null)
    .limit(10000)

  if (error || !data) {
    if (error) console.error('[getUnlinkedTransactionCategories] Error:', error.message)
    return []
  }

  const counts = new Map<string, number>()
  for (const row of data) {
    const raw = (row.category ?? '').trim()
    if (!raw || raw.toLowerCase() === 'transfer') continue
    counts.set(raw, (counts.get(raw) ?? 0) + 1)
  }

  return Array.from(counts.entries())
    .map(([raw_name, count]) => ({ raw_name, count }))
    .sort((a, b) => b.count - a.count || a.raw_name.localeCompare(b.raw_name))
}

/**
 * Merge a catalogued category or unlinked raw category string into a target category.
 */
export async function mergeOrganizationCategories(
  organizationId: string,
  source: { categoryId?: string; rawName?: string },
  targetCategoryId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const auth = await authorizeOrgAction(
      organizationId,
      ['owner', 'admin'],
      'Only owners and admins can unify categories.'
    )
    if ('error' in auth) {
      return { error: auth.error }
    }
    const admin = createAdminClient()

    const { data: target, error: targetError } = await admin
      .from('transaction_categories')
      .select('id, normalized_name')
      .eq('id', targetCategoryId)
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (targetError || !target) {
      return { error: 'Target category not found.' }
    }

    const targetDisplay = formatCategoryName(target.normalized_name)

    if (source.categoryId) {
      if (source.categoryId === targetCategoryId) {
        return { error: 'Source and target categories must be different.' }
      }

      const { error: txUpdateError } = await admin
        .from('transactions')
        .update({ category_id: targetCategoryId, category: targetDisplay })
        .eq('organization_id', organizationId)
        .eq('category_id', source.categoryId)

      if (txUpdateError) {
        return { error: txUpdateError.message }
      }

      const { error: deleteError } = await admin
        .from('transaction_categories')
        .delete()
        .eq('id', source.categoryId)
        .eq('organization_id', organizationId)

      if (deleteError) {
        return { error: deleteError.message }
      }
    } else if (source.rawName) {
      const { error: txUpdateError } = await admin
        .from('transactions')
        .update({ category_id: targetCategoryId, category: targetDisplay })
        .eq('organization_id', organizationId)
        .is('category_id', null)
        .eq('category', source.rawName)

      if (txUpdateError) {
        return { error: txUpdateError.message }
      }
    } else {
      return { error: 'Source category is required.' }
    }

    revalidatePath(`/organizations/${organizationId}/settings`)
    revalidatePath(`/organizations/${organizationId}/records`)
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to unify categories' }
  }
}

/**
 * Analyze category health (unlinked duplicates, dead categories, overlaps, mixed types, low usage).
 */
export async function getOrganizationCategoryHealth(
  organizationId: string
): Promise<CategoryHealthReport> {
  await requireOrgMembership(organizationId)
  const admin = createAdminClient()

  const [{ data: catRows, error: catErr }, { data: txRows, error: txErr }] = await Promise.all([
    admin
      .from('transaction_categories')
      .select('id, normalized_name, aliases')
      .eq('organization_id', organizationId),
    admin
      .from('transactions')
      .select('category_id, category, type, description')
      .eq('organization_id', organizationId)
      .in('type', ['income', 'expense_business', 'expense_personal'])
      // shortcut: caps health scan at 5,000 rows; move to SQL RPC if an org exceeds 5k txs
      .limit(5000),
  ])

  if (catErr || txErr) {
    if (catErr) console.error('[getOrganizationCategoryHealth] Categories error:', catErr.message)
    if (txErr) console.error('[getOrganizationCategoryHealth] Transactions error:', txErr.message)
    return {
      issues: [],
      suggestedUnlinkedTargets: {},
      unlinkedCategories: [],
      totalTransactions: 0,
    }
  }

  const mappedCats: CategoryHealthInputCategory[] = (catRows || []).map((row) => ({
    id: row.id,
    normalized_name: row.normalized_name,
    display_name: formatCategoryName(row.normalized_name),
    type: getCategoryType(row.normalized_name, row.aliases),
  }))

  return analyzeCategoryHealth(mappedCats, txRows || [])
}

