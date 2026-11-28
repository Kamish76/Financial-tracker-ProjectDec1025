export type WalletAccount = {
  id: string
  organization_id: string
  name: string
  starting_value: number
  is_active: boolean
  linked_org_id?: string | null
  linked_org_balance?: number | null
  linked_org_name?: string | null
  created_at: string
  updated_at: string
}

export type AccountWithBalance = WalletAccount & {
  current_balance: number
  transaction_count: number
}

/**
 * Sorts accounts by active status first, then most transactions, then name (case-insensitive).
 */
export function sortAccountsByUsage<
  T extends Pick<WalletAccount, 'is_active' | 'name'> & { transaction_count?: number }
>(accounts: T[]): T[] {
  return [...accounts].sort((a, b) => {
    const activeDiff = Number(Boolean(b.is_active)) - Number(Boolean(a.is_active))
    if (activeDiff !== 0) return activeDiff
    const countDiff = (b.transaction_count ?? 0) - (a.transaction_count ?? 0)
    if (countDiff !== 0) return countDiff
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })
}

export type LinkableOrganization = {
  id: string
  name: string
  currency?: string
}

export type MirrorWalletContext = {
  walletOrgId: string
  walletOrgName: string
  linkedAccountId: string
  linkedAccountName: string
  accounts: Array<{
    id: string
    name: string
    current_balance: number
  }>
}
