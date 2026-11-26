"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { authorizeOrgAction } from "@/lib/auth/guards"
import { getOrganizationCategoriesByType, getOrCreateCategory } from "@/lib/categories"
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from "@/lib/category-constants"
import { isWalletOrganization } from "@/lib/wallet"
import { getUserMirrorableWalletAccounts } from "@/lib/wallet-accounts"
import { getUserWalletId } from "@/lib/wallet-server"
import {
  resolveMirrorTargets,
  createMirroredWalletTransfersBatch,
  type ResolvedMirrorTarget,
} from "@/lib/org-mirror"
import { revalidateOrganizationSections } from "@/lib/revalidation"
import { normalizeTransactionAmount } from "@/lib/utils"
import type { MirrorWalletContext } from "@/lib/wallet-types"
import type { CategoryRule, HistorySample } from "@/lib/bulk-import/categorizer"

export type BulkImportTxType = "expense_business" | "expense_personal" | "income"

export type SplitTransactionInfo = {
  id: string
  type: BulkImportTxType
  amount: number
  description: string | null
  category: string | null
  occurred_at: string
  is_initial: boolean
  hasMirroredTransfer: boolean
  fundedBySelf: boolean
}

export type BulkImportContext = {
  organizationId: string
  organizationName: string
  currency: string
  categories: {
    income: string[]
    expense: string[]
  }
  savedRules: Array<CategoryRule & { id: string }>
  rulesTableAvailable: boolean
  historySamples: HistorySample[]
  mirrorContext: MirrorWalletContext | null
  splitTx: SplitTransactionInfo | null
  splitTxWarning?: string
}

const MAX_BULK_ITEMS = 200
const SPLITTABLE_TYPES = new Set<string>(["income", "expense_business", "expense_personal"])

function isMissingRulesTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  if (err.code === "42P01" || err.code === "PGRST205") return true
  return (err.message || "").toLowerCase().includes("category_keyword_rules")
}

export async function fetchBulkImportContext(
  organizationId: string,
  splitTxId?: string
): Promise<
  | BulkImportContext
  | { error: string; code?: "FORBIDDEN" | "WALLET_NOT_SUPPORTED" | "NOT_FOUND" }
> {
  if (!organizationId) {
    return { error: "Organization is required", code: "NOT_FOUND" }
  }

  const auth = await authorizeOrgAction(
    organizationId,
    ["owner", "admin"],
    "Only organization owners and admins can use bulk import"
  )
  if ("error" in auth) {
    return { error: auth.error, code: "FORBIDDEN" }
  }

  const { user, membership } = auth
  const admin = createAdminClient()

  const { data: org, error: orgError } = await admin
    .from("organizations")
    .select("id, name, description, currency")
    .eq("id", organizationId)
    .maybeSingle()

  if (orgError || !org) {
    return { error: "Organization not found", code: "NOT_FOUND" }
  }

  if (isWalletOrganization(org.description)) {
    return {
      error: "Bulk import is only available for organizations",
      code: "WALLET_NOT_SUPPORTED",
    }
  }

  const [catRes, rulesRes, historyRes, mirrorContext] = await Promise.all([
    getOrganizationCategoriesByType(organizationId),
    admin
      .from("category_keyword_rules")
      .select("id, keyword, category_name, tx_type")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    admin
      .from("transactions")
      .select("description, category, type")
      .eq("organization_id", organizationId)
      .in("type", ["income", "expense_business", "expense_personal"])
      .not("description", "is", null)
      .not("category", "is", null)
      .order("occurred_at", { ascending: false })
      .limit(500),
    getUserMirrorableWalletAccounts(organizationId),
  ])

  const rulesTableAvailable = !isMissingRulesTableError(rulesRes.error)
  const savedRules =
    rulesTableAvailable && rulesRes.data
      ? rulesRes.data.map((r) => ({
          id: r.id,
          keyword: r.keyword,
          category_name: r.category_name,
          tx_type: (r.tx_type === "income" ? "income" : "expense") as "income" | "expense",
        }))
      : []

  const historySamples: HistorySample[] = (historyRes.data || [])
    .filter((h) => h.description && h.category)
    .map((h) => ({
      description: h.description as string,
      category: h.category as string,
      type: h.type,
    }))

  let splitTx: SplitTransactionInfo | null = null
  let splitTxWarning: string | undefined

  if (splitTxId) {
    const [{ data: txRow, error: txErr }, { count: mirrorCount }] = await Promise.all([
      admin
        .from("transactions")
        .select(
          "id, organization_id, type, amount, description, category, occurred_at, is_initial, funded_by_user_id"
        )
        .eq("id", splitTxId)
        .eq("organization_id", organizationId)
        .maybeSingle(),
      admin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("mirrored_from_tx_id", splitTxId),
    ])

    if (txErr || !txRow) {
      splitTxWarning = "The selected transaction to split could not be found in this organization."
    } else if (!SPLITTABLE_TYPES.has(txRow.type)) {
      splitTxWarning = "Only income or expense transactions can be itemized/split."
    } else if (txRow.is_initial && membership.role !== "owner") {
      splitTxWarning = "Only organization owners can split initial transactions."
    } else {
      splitTx = {
        id: txRow.id,
        type: txRow.type as BulkImportTxType,
        amount: Number(txRow.amount),
        description: txRow.description,
        category: txRow.category,
        occurred_at: txRow.occurred_at,
        is_initial: Boolean(txRow.is_initial),
        hasMirroredTransfer: (mirrorCount ?? 0) > 0,
        fundedBySelf: txRow.funded_by_user_id === user.id,
      }
    }
  }

  const incomeCategories = catRes.income.map((c) => c.display_name || c.normalized_name)
  const expenseCategories = catRes.expense.map((c) => c.display_name || c.normalized_name)

  return {
    organizationId,
    organizationName: org.name,
    currency: org.currency || "USD",
    categories: {
      income: incomeCategories.length > 0 ? incomeCategories : DEFAULT_INCOME_CATEGORIES,
      expense: expenseCategories.length > 0 ? expenseCategories : DEFAULT_EXPENSE_CATEGORIES,
    },
    savedRules,
    rulesTableAvailable,
    historySamples,
    mirrorContext,
    splitTx,
    splitTxWarning,
  }
}

export async function saveCategoryKeywordRule(input: {
  organizationId: string
  keyword: string
  categoryName: string
  txType: "income" | "expense"
}): Promise<{
  success?: boolean
  rule?: CategoryRule & { id: string }
  error?: string
}> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ["owner", "admin"],
    "Only organization owners and admins can manage category rules"
  )
  if ("error" in auth) return auth

  const keyword = input.keyword.trim().toLowerCase()
  const categoryName = input.categoryName.trim()
  if (!keyword || !categoryName) {
    return { error: "Keyword and category name are required" }
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from("category_keyword_rules")
    .upsert(
      {
        organization_id: input.organizationId,
        keyword,
        category_name: categoryName,
        tx_type: input.txType,
        created_by: auth.user.id,
      },
      { onConflict: "organization_id,tx_type,keyword" }
    )
    .select("id, keyword, category_name, tx_type")
    .single()

  if (error) {
    if (isMissingRulesTableError(error)) {
      return {
        error:
          "Category rules table is not migrated yet. Run migration 022_add_category_keyword_rules.sql in Supabase.",
      }
    }
    return { error: error.message }
  }

  return {
    success: true,
    rule: {
      id: data.id,
      keyword: data.keyword,
      category_name: data.category_name,
      tx_type: data.tx_type as "income" | "expense",
    },
  }
}

export async function deleteCategoryKeywordRule(input: {
  organizationId: string
  ruleId: string
}): Promise<{ success?: boolean; error?: string }> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ["owner", "admin"],
    "Only organization owners and admins can manage category rules"
  )
  if ("error" in auth) return auth

  const admin = createAdminClient()
  const { error } = await admin
    .from("category_keyword_rules")
    .delete()
    .eq("id", input.ruleId)
    .eq("organization_id", input.organizationId)

  if (error) {
    if (isMissingRulesTableError(error)) {
      return { error: "Category rules table is not migrated yet." }
    }
    return { error: error.message }
  }

  return { success: true }
}

export type BulkCommitItemInput = {
  description: string
  amount: number
  category?: string
  occurredAt: string
  txType: BulkImportTxType
  mirrorWalletAccountId?: string | null
}

export async function commitBulkTransactions(input: {
  organizationId: string
  items: BulkCommitItemInput[]
  mirrorWalletAccountId?: string | null
  replaceTransactionId?: string | null
}): Promise<{
  success?: boolean
  insertedCount?: number
  mirroredCount?: number
  replacedOriginal?: boolean
  error?: string
}> {
  const { organizationId, items, mirrorWalletAccountId, replaceTransactionId } = input

  if (!organizationId) {
    return { error: "Organization is required" }
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Select at least one transaction to add" }
  }

  if (items.length > MAX_BULK_ITEMS) {
    return { error: `You can confirm at most ${MAX_BULK_ITEMS} transactions at once` }
  }

  const auth = await authorizeOrgAction(
    organizationId,
    ["owner", "admin"],
    "Only organization owners and admins can bulk import transactions"
  )
  if ("error" in auth) {
    return auth
  }

  const { user, membership } = auth
  const admin = createAdminClient()

  const { data: org } = await admin
    .from("organizations")
    .select("description")
    .eq("id", organizationId)
    .maybeSingle()

  if (!org || isWalletOrganization(org.description)) {
    return { error: "Bulk import is only available for organizations" }
  }

  // Validate every item before writing anything
  const validatedItems: Array<{
    description: string | null
    amount: number
    category: string | null
    categoryKind: "income" | "expense"
    occurredAtIso: string
    txType: BulkImportTxType
    mirrorWalletAccountId: string | null
  }> = []

  const defaultMirrorId = mirrorWalletAccountId?.trim() || null

  for (let i = 0; i < items.length; i++) {
    const row = items[i]
    const normalizedAmount = normalizeTransactionAmount(row.amount)
    if (normalizedAmount === null) {
      return { error: `Row ${i + 1}: Amount must be greater than 0` }
    }

    if (!SPLITTABLE_TYPES.has(row.txType)) {
      return { error: `Row ${i + 1}: Invalid transaction type` }
    }

    const parsedDate = new Date(row.occurredAt)
    if (!row.occurredAt || Number.isNaN(parsedDate.getTime())) {
      return { error: `Row ${i + 1}: Invalid date` }
    }

    const rawRowMirror =
      row.mirrorWalletAccountId !== undefined
        ? row.mirrorWalletAccountId?.trim() || null
        : defaultMirrorId
    const effectiveMirrorId = row.txType === "expense_personal" ? null : rawRowMirror

    const trimmedCategory = row.category?.trim() || null
    validatedItems.push({
      description: row.description?.trim() || null,
      amount: normalizedAmount,
      category: trimmedCategory,
      categoryKind: row.txType === "income" ? "income" : "expense",
      occurredAtIso: parsedDate.toISOString(),
      txType: row.txType,
      mirrorWalletAccountId: effectiveMirrorId,
    })
  }

  // Validate split/replace target if provided
  let originalHadMirror = false
  let effectiveFundedByUserId: string | null = user.id
  let effectiveIsInitial = false
  if (replaceTransactionId) {
    const [{ data: existingTx, error: txErr }, { count: mirrorCount }] = await Promise.all([
      admin
        .from("transactions")
        .select("id, organization_id, is_initial, type, funded_by_user_id")
        .eq("id", replaceTransactionId)
        .eq("organization_id", organizationId)
        .maybeSingle(),
      admin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("mirrored_from_tx_id", replaceTransactionId),
    ])

    if (txErr || !existingTx) {
      return { error: "Original transaction to replace was not found" }
    }
    if (!SPLITTABLE_TYPES.has(existingTx.type)) {
      return { error: "Original transaction type cannot be replaced via split" }
    }
    if (existingTx.is_initial && membership.role !== "owner") {
      return { error: "Only organization owners can replace initial transactions" }
    }
    originalHadMirror = (mirrorCount ?? 0) > 0
    effectiveFundedByUserId = existingTx.funded_by_user_id ?? null
    effectiveIsInitial = Boolean(existingTx.is_initial)
  }

  // Validate optional wallet mirror targets (per-row or batch default)
  const requestedMirrorIds = Array.from(
    new Set(
      validatedItems
        .map((item) => item.mirrorWalletAccountId)
        .filter((id): id is string => Boolean(id))
    )
  )
  let mirrorTarget: ResolvedMirrorTarget | null = null
  if (requestedMirrorIds.length > 0) {
    if (effectiveFundedByUserId !== user.id) {
      return {
        error: "You can only mirror transactions held or paid by yourself to your personal wallet",
      }
    }
    const targetRes = await resolveMirrorTargets(
      admin,
      organizationId,
      user.id,
      requestedMirrorIds
    )
    if ("error" in targetRes) {
      return { error: targetRes.error }
    }
    mirrorTarget = targetRes
  }

  // Deduplicate getOrCreateCategory calls per unique (category, kind)
  const categoryIdCache = new Map<string, string | null>()
  for (const item of validatedItems) {
    if (!item.category) continue
    const key = `${item.categoryKind}:${item.category.toLowerCase()}`
    if (!categoryIdCache.has(key)) {
      const resolvedId = await getOrCreateCategory(
        organizationId,
        item.category,
        item.categoryKind
      )
      categoryIdCache.set(key, resolvedId)
    }
  }

  const insertPayloads = validatedItems.map((item) => {
    const key = item.category ? `${item.categoryKind}:${item.category.toLowerCase()}` : ""
    const categoryId = key ? categoryIdCache.get(key) ?? null : null
    return {
      organization_id: organizationId,
      user_id: user.id,
      type: item.txType,
      amount: item.amount,
      description: item.description,
      category: item.category,
      category_id: categoryId,
      occurred_at: item.occurredAtIso,
      funded_by_type: item.txType === "expense_personal" ? ("personal" as const) : ("business" as const),
      funded_by_user_id: effectiveFundedByUserId,
      updated_by_user_id: user.id,
      is_initial: effectiveIsInitial,
    }
  })

  const { data: insertedRows, error: insertError } = await admin
    .from("transactions")
    .insert(insertPayloads)
    .select("id, type, amount, description, occurred_at")

  if (insertError || !insertedRows || insertedRows.length === 0) {
    console.error("[BULK_IMPORT] Batch insert failed", insertError?.message)
    return { error: "Unable to save transactions right now" }
  }

  const insertedIds = insertedRows.map((r) => r.id)
  let mirroredCount = 0

  if (mirrorTarget) {
    const mirrorable = insertedRows
      .map((r, idx) => ({
        row: r,
        targetAccountId: validatedItems[idx]?.mirrorWalletAccountId ?? null,
      }))
      .filter(
        (entry): entry is { row: (typeof insertedRows)[number]; targetAccountId: string } =>
          Boolean(entry.targetAccountId) &&
          (entry.row.type === "income" || entry.row.type === "expense_business")
      )

    if (mirrorable.length > 0) {
      const mirrorRes = await createMirroredWalletTransfersBatch({
        admin,
        target: mirrorTarget,
        userId: user.id,
        items: mirrorable.map(({ row: r, targetAccountId }) => ({
          orgTxId: r.id,
          txType: r.type as "income" | "expense_business",
          amount: Number(r.amount),
          description: r.description,
          occurredAtIso: r.occurred_at,
          targetAccountId,
        })),
      })

      if (mirrorRes.error) {
        await admin.from("transactions").delete().in("id", insertedIds)
        return { error: mirrorRes.error }
      }
      mirroredCount = mirrorRes.mirroredCount
    }
  }

  if (replaceTransactionId) {
    const { data: deletedOrig, error: deleteOrigErr } = await admin
      .from("transactions")
      .delete()
      .eq("id", replaceTransactionId)
      .eq("organization_id", organizationId)
      .select("id")

    if (deleteOrigErr || !deletedOrig || deletedOrig.length === 0) {
      console.error(
        "[BULK_IMPORT] Failed to delete replaced transaction",
        deleteOrigErr?.message ?? "0 rows deleted"
      )
      await admin.from("transactions").delete().in("id", insertedIds)
      return {
        error: deleteOrigErr
          ? "New items failed to replace the original transaction. No changes were kept."
          : "Original transaction was already deleted or replaced. No changes were kept.",
      }
    }
  }

  revalidateOrganizationSections(organizationId, ["records", "settings", "settings/holdings"])

  if (originalHadMirror) {
    const walletOrgId = await getUserWalletId(user.id)
    if (walletOrgId && walletOrgId !== organizationId) {
      revalidateOrganizationSections(walletOrgId, ["records", "accounts"])
    }
  }

  return {
    success: true,
    insertedCount: insertedRows.length,
    mirroredCount,
    replacedOriginal: Boolean(replaceTransactionId),
  }
}
