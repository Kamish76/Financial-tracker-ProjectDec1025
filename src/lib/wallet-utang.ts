'use server'

import { authorizeOrgAction, requireOrgMembership } from '@/lib/auth/guards'
import { revalidateOrganizationSections } from '@/lib/revalidation'
import { createAdminClient } from '@/lib/supabase/server'
import { normalizeTransactionAmount } from '@/lib/utils'
import {
  getManilaTodayIso,
  isMissingSchemaError,
  parseIsoDate,
  type UtangDirection,
  type UtangHistoryEntry,
  type WalletUtang,
  type WalletUtangPayment,
} from '@/lib/wallet-schedules-utils'

export async function getWalletUtangList(organizationId: string): Promise<{
  items: WalletUtang[]
  schemaReady: boolean
}> {
  await requireOrgMembership(organizationId)
  const adminClient = createAdminClient()

  const [utangRes, paymentsRes] = await Promise.all([
    adminClient
      .from('wallet_utang')
      .select('*, account:wallet_accounts(name)')
      .eq('organization_id', organizationId)
      .order('occurred_date', { ascending: false })
      .order('created_at', { ascending: false }),
    adminClient
      .from('wallet_utang_payments')
      .select('*, account:wallet_accounts(name)')
      .eq('organization_id', organizationId)
      .order('paid_at', { ascending: false }),
  ])

  if (isMissingSchemaError(utangRes.error) || isMissingSchemaError(paymentsRes.error)) {
    return { items: [], schemaReady: false }
  }

  const paymentsByUtang = new Map<string, WalletUtangPayment[]>()
  for (const row of paymentsRes.data || []) {
    const acc = Array.isArray(row.account) ? row.account[0] : row.account
    const mapped: WalletUtangPayment = {
      id: row.id,
      utang_id: row.utang_id,
      organization_id: row.organization_id,
      amount: Number(row.amount),
      paid_at: row.paid_at,
      account_id: row.account_id,
      account_name: acc?.name ?? null,
      transaction_id: row.transaction_id,
      notes: row.notes,
      created_at: row.created_at,
    }
    const list = paymentsByUtang.get(row.utang_id) ?? []
    list.push(mapped)
    paymentsByUtang.set(row.utang_id, list)
  }

  const items: WalletUtang[] = (utangRes.data || []).map((row) => {
    const acc = Array.isArray(row.account) ? row.account[0] : row.account
    return {
      id: row.id,
      organization_id: row.organization_id,
      user_id: row.user_id,
      direction: row.direction as UtangDirection,
      person_name: row.person_name,
      principal_amount: Number(row.principal_amount),
      paid_amount: Number(row.paid_amount),
      status: row.status,
      occurred_date: row.occurred_date,
      due_date: row.due_date,
      account_id: row.account_id,
      account_name: acc?.name ?? null,
      initial_transaction_id: row.initial_transaction_id,
      notes: row.notes,
      created_at: row.created_at,
      updated_at: row.updated_at,
      payments: paymentsByUtang.get(row.id) ?? [],
    }
  })

  return { items, schemaReady: true }
}

export async function createWalletUtang(input: {
  organizationId: string
  direction: UtangDirection
  personName: string
  amount: number
  occurredDate?: string
  dueDate?: string | null
  syncToWallet: boolean
  accountId?: string | null
  notes?: string | null
}): Promise<{ success?: boolean; utangId?: string; transactionId?: string | null; error?: string }> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ['owner', 'admin'],
    'You do not have permission to record utang entries.'
  )
  if (!auth.ok) return { error: auth.error }

  const trimmedPerson = input.personName.trim()
  if (!trimmedPerson) {
    return { error: 'Please enter the person’s name.' }
  }

  const normalizedAmount = normalizeTransactionAmount(input.amount)
  if (normalizedAmount === null) {
    return { error: 'Amount must be greater than 0.' }
  }

  const occurredDate = input.occurredDate?.trim() || getManilaTodayIso()
  if (!parseIsoDate(occurredDate)) {
    return { error: 'Please enter a valid date.' }
  }

  const dueDate = input.dueDate?.trim() || null
  if (dueDate && !parseIsoDate(dueDate)) {
    return { error: 'Please enter a valid due date.' }
  }

  if (input.syncToWallet && !input.accountId) {
    return { error: 'Please select a wallet sub-account when Wallet Sync is enabled.' }
  }

  const adminClient = createAdminClient()
  const { data, error } = await adminClient.rpc('create_wallet_utang', {
    p_org_id: input.organizationId,
    p_user_id: auth.user.id,
    p_direction: input.direction,
    p_person_name: trimmedPerson,
    p_amount: normalizedAmount,
    p_occurred_date: occurredDate,
    p_due_date: dueDate,
    p_sync_to_wallet: input.syncToWallet,
    p_account_id: input.syncToWallet ? input.accountId : null,
    p_notes: input.notes?.trim() || null,
  })

  if (error) {
    return { error: error.message }
  }

  const row = Array.isArray(data) ? data[0] : data
  revalidateOrganizationSections(input.organizationId, ['utang', 'records', 'accounts'])

  return {
    success: true,
    utangId: row?.utang_id,
    transactionId: row?.transaction_id ?? null,
  }
}

export async function recordUtangPayment(input: {
  organizationId: string
  utangId: string
  amount: number
  syncToWallet: boolean
  accountId?: string | null
  notes?: string | null
}): Promise<{ success?: boolean; paymentId?: string; newStatus?: string; error?: string }> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ['owner', 'admin'],
    'You do not have permission to record utang repayments.'
  )
  if (!auth.ok) return { error: auth.error }

  const normalizedAmount = normalizeTransactionAmount(input.amount)
  if (normalizedAmount === null) {
    return { error: 'Payment amount must be greater than 0.' }
  }

  if (input.syncToWallet && !input.accountId) {
    return { error: 'Please select a wallet sub-account when Wallet Sync is enabled.' }
  }

  const adminClient = createAdminClient()
  const { data, error } = await adminClient.rpc('record_utang_payment', {
    p_org_id: input.organizationId,
    p_utang_id: input.utangId,
    p_user_id: auth.user.id,
    p_amount: normalizedAmount,
    p_sync_to_wallet: input.syncToWallet,
    p_account_id: input.syncToWallet ? input.accountId : null,
    p_notes: input.notes?.trim() || null,
  })

  if (error) {
    return { error: error.message }
  }

  const row = Array.isArray(data) ? data[0] : data
  revalidateOrganizationSections(input.organizationId, ['utang', 'records', 'accounts'])

  return {
    success: true,
    paymentId: row?.payment_id,
    newStatus: row?.new_status,
  }
}

export async function updateWalletUtang(input: {
  organizationId: string
  utangId: string
  personName: string
  dueDate?: string | null
  notes?: string | null
}): Promise<{ success?: boolean; error?: string }> {
  const auth = await authorizeOrgAction(
    input.organizationId,
    ['owner', 'admin'],
    'You do not have permission to edit utang entries.'
  )
  if (!auth.ok) return { error: auth.error }

  const trimmedPerson = input.personName.trim()
  if (!trimmedPerson) return { error: 'Person name is required.' }

  const dueDate = input.dueDate?.trim() || null
  if (dueDate && !parseIsoDate(dueDate)) return { error: 'Please enter a valid due date.' }

  const adminClient = createAdminClient()
  const { error } = await adminClient
    .from('wallet_utang')
    .update({
      person_name: trimmedPerson,
      due_date: dueDate,
      notes: input.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.utangId)
    .eq('organization_id', input.organizationId)

  if (error) return { error: error.message }

  revalidateOrganizationSections(input.organizationId, ['utang'])
  return { success: true }
}

export async function deleteWalletUtang(
  organizationId: string,
  utangId: string
): Promise<{ success?: boolean; error?: string }> {
  const auth = await authorizeOrgAction(
    organizationId,
    ['owner', 'admin'],
    'You do not have permission to delete utang entries.'
  )
  if (!auth.ok) return { error: auth.error }

  const adminClient = createAdminClient()
  const { error } = await adminClient
    .from('wallet_utang')
    .delete()
    .eq('id', utangId)
    .eq('organization_id', organizationId)

  if (error) return { error: error.message }

  revalidateOrganizationSections(organizationId, ['utang'])
  return { success: true }
}

export async function getPersonUtangHistory(input: {
  organizationId: string
  personName: string
  offset?: number
  limit?: number
}): Promise<{
  entries: UtangHistoryEntry[]
  hasMore: boolean
  totalCount: number
}> {
  await requireOrgMembership(input.organizationId)

  const personKey = input.personName.trim().toLowerCase()
  const offset = Math.max(0, Math.floor(input.offset ?? 0))
  const limit = Math.min(20, Math.max(1, Math.floor(input.limit ?? 5)))

  if (!personKey) {
    return { entries: [], hasMore: false, totalCount: 0 }
  }

  const adminClient = createAdminClient()

  // Fetch utang records, payments, and wallet sub-accounts for this wallet in parallel
  const [utangRes, accountsRes] = await Promise.all([
    adminClient
      .from('wallet_utang')
      .select('id, direction, person_name, principal_amount, occurred_date, created_at, notes, initial_transaction_id, account:wallet_accounts(name)')
      .eq('organization_id', input.organizationId),
    adminClient
      .from('wallet_accounts')
      .select('id, name, is_active')
      .eq('organization_id', input.organizationId),
  ])

  const matchedUtangs = (utangRes.data || []).filter(
    (u) => u.person_name.trim().toLowerCase() === personKey
  )
  const utangIds = matchedUtangs.map((u) => u.id)
  const linkedTxIds = new Set<string>()
  for (const u of matchedUtangs) {
    if (u.initial_transaction_id) linkedTxIds.add(u.initial_transaction_id)
  }

  // Match archived or explicitly utang-named sub-accounts on whole word boundaries
  // so short names like "Ma" or "May" never match active cash accounts like "Maya".
  const escapedPerson = personKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const wordBoundaryRegex = new RegExp(`(?:^|[^a-z0-9])${escapedPerson}(?:$|[^a-z0-9])`, 'i')
  const matchedAccounts = (accountsRes.data || []).filter((acc) => {
    const lower = acc.name.trim().toLowerCase()
    const isLegacyOrUtang = !acc.is_active || lower.includes('utang')
    if (!isLegacyOrUtang) return false
    return lower === personKey || wordBoundaryRegex.test(lower)
  })
  const matchedAccountIds = matchedAccounts.map((a) => a.id)
  const accountNameById = new Map<string, string>()
  for (const acc of accountsRes.data || []) {
    accountNameById.set(acc.id, acc.name)
  }

  const [paymentsRes, legacySourceRes, legacyDestRes] = await Promise.all([
    utangIds.length > 0
      ? adminClient
          .from('wallet_utang_payments')
          .select('id, utang_id, amount, paid_at, notes, transaction_id, account:wallet_accounts(name)')
          .in('utang_id', utangIds)
      : Promise.resolve({ data: [] }),
    matchedAccountIds.length > 0
      ? adminClient
          .from('transactions')
          .select('id, type, amount, category, description, occurred_at, created_at, account_id, transfer_to_account_id')
          .eq('organization_id', input.organizationId)
          .in('account_id', matchedAccountIds)
          .order('occurred_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] }),
    matchedAccountIds.length > 0
      ? adminClient
          .from('transactions')
          .select('id, type, amount, category, description, occurred_at, created_at, account_id, transfer_to_account_id')
          .eq('organization_id', input.organizationId)
          .in('transfer_to_account_id', matchedAccountIds)
          .order('occurred_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] }),
  ])

  const entries: UtangHistoryEntry[] = []
  const directionByUtangId = new Map<string, UtangDirection>()

  for (const u of matchedUtangs) {
    const dir = u.direction as UtangDirection
    directionByUtangId.set(u.id, dir)
    const acc = Array.isArray(u.account) ? u.account[0] : u.account
    const amt = Number(u.principal_amount)
    entries.push({
      id: `utang-${u.id}`,
      kind: dir === 'lent' ? 'utang_lent' : 'utang_borrowed',
      amount: amt,
      signedDelta: dir === 'lent' ? amt : -amt,
      occurredAt: u.occurred_date ? `${u.occurred_date}T12:00:00.000Z` : u.created_at,
      title: dir === 'lent' ? `Lent to ${u.person_name}` : `Borrowed from ${u.person_name}`,
      subtitle: u.notes || null,
      accountName: acc?.name ?? null,
      sourceLabel: 'Utang Tracker',
    })
  }

  for (const p of paymentsRes.data || []) {
    if (p.transaction_id) linkedTxIds.add(p.transaction_id)
    const dir = directionByUtangId.get(p.utang_id) ?? 'lent'
    const acc = Array.isArray(p.account) ? p.account[0] : p.account
    const amt = Number(p.amount)
    entries.push({
      id: `payment-${p.id}`,
      kind: dir === 'lent' ? 'repayment_received' : 'repayment_paid',
      amount: amt,
      signedDelta: dir === 'lent' ? -amt : amt,
      occurredAt: p.paid_at,
      title: dir === 'lent' ? 'Repayment received' : 'Repayment made',
      subtitle: p.notes || null,
      accountName: acc?.name ?? null,
      sourceLabel: 'Repayment',
    })
  }

  // Deduplicate legacy sub-account transactions across source/dest queries and skip already-linked utang txs
  const seenLegacyTx = new Set<string>()
  const legacyTxs = [...(legacySourceRes.data || []), ...(legacyDestRes.data || [])]
  const matchedSet = new Set(matchedAccountIds)

  for (const tx of legacyTxs) {
    if (seenLegacyTx.has(tx.id) || linkedTxIds.has(tx.id)) continue
    seenLegacyTx.add(tx.id)

    const amt = Number(tx.amount)
    const isSource = Boolean(tx.account_id && matchedSet.has(tx.account_id))
    const isDest = Boolean(tx.transfer_to_account_id && matchedSet.has(tx.transfer_to_account_id))
    const accName = isSource
      ? accountNameById.get(tx.account_id!) ?? null
      : isDest
      ? accountNameById.get(tx.transfer_to_account_id!) ?? null
      : null

    let signedDelta = amt
    let title = tx.category || 'Transaction'
    if (tx.type === 'transfer') {
      if (isDest && !isSource) {
        signedDelta = amt
        const fromName = tx.account_id ? accountNameById.get(tx.account_id) : null
        title = fromName ? `Transfer from ${fromName}` : 'Transfer in'
      } else {
        signedDelta = -amt
        const toName = tx.transfer_to_account_id
          ? accountNameById.get(tx.transfer_to_account_id)
          : null
        title = toName ? `Transfer to ${toName}` : 'Transfer out'
      }
    } else if (tx.type === 'income') {
      signedDelta = amt
      title = tx.category ? `Added (${tx.category})` : 'Added to balance'
    } else {
      signedDelta = -amt
      title = tx.category ? `Deducted (${tx.category})` : 'Deducted from balance'
    }

    entries.push({
      id: `legacy-${tx.id}`,
      kind: 'legacy_tx',
      amount: amt,
      signedDelta,
      occurredAt: tx.occurred_at || tx.created_at,
      title,
      subtitle: tx.description?.trim() || null,
      accountName: accName,
      sourceLabel: accName ? `Legacy (${accName})` : 'Legacy History',
    })
  }

  entries.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())

  const sliced = entries.slice(offset, offset + limit)
  return {
    entries: sliced,
    hasMore: offset + limit < entries.length,
    totalCount: entries.length,
  }
}
