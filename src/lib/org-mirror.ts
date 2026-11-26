import { createAdminClient } from "@/lib/supabase/server"
import { getUserWalletId } from "@/lib/wallet-server"
import { revalidateOrganizationSections } from "@/lib/revalidation"

export type OrgAdminClient = ReturnType<typeof createAdminClient>

export interface ResolvedMirrorTarget {
  walletOrgId: string
  linkedAccountId: string
  targetAccountId: string
  orgName: string
}

export async function resolveMirrorTargets(
  admin: OrgAdminClient,
  organizationId: string,
  userId: string,
  targetAccountIds: string[]
): Promise<ResolvedMirrorTarget | { error: string }> {
  const uniqueIds = Array.from(new Set(targetAccountIds.map((id) => id.trim()).filter(Boolean)))
  if (uniqueIds.length === 0) {
    return { error: "Selected wallet sub-account is invalid" }
  }

  const walletOrgId = await getUserWalletId(userId)
  if (!walletOrgId || walletOrgId === organizationId) {
    return { error: "Personal wallet not found for mirroring" }
  }

  const [{ data: walletAccounts, error: accError }, { data: orgData }] = await Promise.all([
    admin
      .from("wallet_accounts")
      .select("id, name, is_active, linked_org_id")
      .eq("organization_id", walletOrgId)
      .eq("is_active", true),
    admin.from("organizations").select("name").eq("id", organizationId).maybeSingle(),
  ])

  const linkedAccount = (walletAccounts || []).find((a) => a.linked_org_id === organizationId)
  const unlinkedIds = new Set(
    (walletAccounts || []).filter((a) => !a.linked_org_id).map((a) => a.id)
  )

  if (accError || !linkedAccount || !uniqueIds.every((id) => unlinkedIds.has(id))) {
    return {
      error:
        "Selected wallet sub-account is invalid or this organization is not linked to an active wallet sub-account",
    }
  }

  return {
    walletOrgId,
    linkedAccountId: linkedAccount.id,
    targetAccountId: uniqueIds[0],
    orgName: orgData?.name?.trim() || "Org",
  }
}

export async function resolveMirrorTarget(
  admin: OrgAdminClient,
  organizationId: string,
  userId: string,
  mirrorWalletAccountId: string
): Promise<ResolvedMirrorTarget | { error: string }> {
  return resolveMirrorTargets(admin, organizationId, userId, [mirrorWalletAccountId])
}

export function buildMirroredWalletTransferPayload(params: {
  target: ResolvedMirrorTarget
  userId: string
  orgTxId: string
  txType: "income" | "expense_business"
  amount: number
  description?: string | null
  occurredAtIso: string
}) {
  const { target, userId, orgTxId, txType, amount, description, occurredAtIso } = params

  const fromAccountId =
    txType === "income" ? target.linkedAccountId : target.targetAccountId
  const toAccountId =
    txType === "income" ? target.targetAccountId : target.linkedAccountId

  const prefix = `[${target.orgName}]`
  const fallbackLabel = txType === "income" ? "Income" : "Business expense"
  const mirrorDesc = description?.trim()
    ? `${prefix} ${description.trim()}`
    : `${prefix} ${fallbackLabel}`

  return {
    organization_id: target.walletOrgId,
    user_id: userId,
    type: "transfer" as const,
    amount,
    account_id: fromAccountId,
    transfer_to_account_id: toAccountId,
    category: "Transfer",
    description: mirrorDesc,
    occurred_at: occurredAtIso,
    funded_by_type: "personal" as const,
    funded_by_user_id: userId,
    updated_by_user_id: userId,
    is_initial: false,
    mirrored_from_tx_id: orgTxId,
  }
}

export async function createMirroredWalletTransfer(params: {
  admin: OrgAdminClient
  target: ResolvedMirrorTarget
  userId: string
  orgTxId: string
  txType: "income" | "expense_business"
  amount: number
  description?: string | null
  occurredAtIso: string
}): Promise<{ mirroredTransferId?: string; walletOrgId?: string; error?: string }> {
  const { admin, target, ...rest } = params
  const payload = buildMirroredWalletTransferPayload({ target, ...rest })

  const { data: mirrorTx, error: mirrorError } = await admin
    .from("transactions")
    .insert(payload)
    .select("id")
    .single()

  if (mirrorError || !mirrorTx) {
    console.error("[AUTO_MIRROR] Transfer insert failed", mirrorError?.message)
    return { error: "Unable to create mirrored wallet transfer" }
  }

  revalidateOrganizationSections(target.walletOrgId, ["records", "accounts"])
  return { mirroredTransferId: mirrorTx.id, walletOrgId: target.walletOrgId }
}

export async function createMirroredWalletTransfersBatch(params: {
  admin: OrgAdminClient
  target: ResolvedMirrorTarget
  userId: string
  items: Array<{
    orgTxId: string
    txType: "income" | "expense_business"
    amount: number
    description?: string | null
    occurredAtIso: string
    targetAccountId?: string
  }>
}): Promise<{ mirroredCount: number; walletOrgId: string; error?: string }> {
  const { admin, target, userId, items } = params
  if (items.length === 0) {
    return { mirroredCount: 0, walletOrgId: target.walletOrgId }
  }

  const payloads = items.map((item) =>
    buildMirroredWalletTransferPayload({
      target: item.targetAccountId
        ? { ...target, targetAccountId: item.targetAccountId }
        : target,
      userId,
      orgTxId: item.orgTxId,
      txType: item.txType,
      amount: item.amount,
      description: item.description,
      occurredAtIso: item.occurredAtIso,
    })
  )

  const { error: mirrorError } = await admin.from("transactions").insert(payloads)

  if (mirrorError) {
    console.error("[AUTO_MIRROR_BATCH] Transfer batch insert failed", mirrorError.message)
    return {
      mirroredCount: 0,
      walletOrgId: target.walletOrgId,
      error: "Unable to create mirrored wallet transfers",
    }
  }

  revalidateOrganizationSections(target.walletOrgId, ["records", "accounts"])
  return { mirroredCount: payloads.length, walletOrgId: target.walletOrgId }
}
