'use client'

import { useState, useTransition, useEffect } from 'react'
import {
  Archive,
  ArchiveRestore,
  Trash2,
  Wallet,
  AlertCircle,
  ArrowLeft,
  Link2,
  Unlink,
  MoreVertical,
  Pencil,
} from 'lucide-react'
import { useRouter } from 'next/navigation'

import {
  deleteWalletAccount,
  toggleArchiveWalletAccount,
  updateWalletAccount,
} from '@/lib/wallet-accounts'
import type { AccountWithBalance, LinkableOrganization } from '@/lib/wallet-types'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CreateAccountSheet } from './create-account-sheet'
import { EditAccountSheet } from './edit-account-sheet'

type AccountsClientProps = {
  organizationId: string
  accounts: AccountWithBalance[]
  linkableOrgs?: LinkableOrganization[]
  currency?: string
}

export function AccountsClient({
  organizationId,
  accounts,
  linkableOrgs = [],
  currency,
}: AccountsClientProps) {
  const router = useRouter()
  const [showArchived, setShowArchived] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [editingAccount, setEditingAccount] = useState<AccountWithBalance | null>(null)
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'delete'; account: AccountWithBalance }
    | { type: 'unlink'; account: AccountWithBalance }
    | null
  >(null)

  useEffect(() => {
    if (!errorMsg) return
    const timer = setTimeout(() => {
      setErrorMsg(null)
    }, 30000)
    return () => clearTimeout(timer)
  }, [errorMsg])

  const activeAccounts = accounts.filter((a) => a.is_active)
  const archivedAccounts = accounts.filter((a) => !a.is_active)

  const displayedAccounts = showArchived ? accounts : activeAccounts

  const totalBalance = activeAccounts.reduce((sum, a) => sum + a.current_balance, 0)

  const handleToggleArchive = (accountId: string, currentStatus: boolean) => {
    setErrorMsg(null)
    startTransition(async () => {
      const res = await toggleArchiveWalletAccount(accountId, !currentStatus)
      if (res.error) {
        setErrorMsg(res.error)
      } else {
        router.refresh()
      }
    })
  }

  const executeConfirmedAction = () => {
    if (!confirmAction) return
    const { type, account } = confirmAction
    setErrorMsg(null)
    startTransition(async () => {
      const res =
        type === 'unlink'
          ? await updateWalletAccount(account.id, account.name, account.starting_value, null)
          : await deleteWalletAccount(account.id)
      if (res.error) {
        setErrorMsg(res.error)
      } else {
        setConfirmAction(null)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <div className="-mt-2">
        <Button
          variant="ghost"
          onClick={() => router.push(`/organizations/${organizationId}`)}
          className="-ml-4 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Button>
      </div>

      {/* Top Banner & Stats */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sub Accounts</h1>
          <p className="text-sm text-muted-foreground">
            Manage your personal wallet accounts, cash balances, and linked organization withholding accounts.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {archivedAccounts.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowArchived(!showArchived)}
            >
              {showArchived ? 'Hide Archived' : `Show Archived (${archivedAccounts.length})`}
            </Button>
          )}
          <CreateAccountSheet
            organizationId={organizationId}
            linkableOrgs={linkableOrgs}
            currency={currency}
          />
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md bg-destructive/15 p-4 text-sm text-destructive"
        >
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Summary Card */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Active Accounts</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{activeAccounts.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {archivedAccounts.length} archived {archivedAccounts.length === 1 ? 'account' : 'accounts'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Combined Total Balance</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {formatCurrency(totalBalance, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Across all active accounts
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Accounts List */}
      {displayedAccounts.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-8 text-center">
          <Wallet className="h-12 w-12 text-muted-foreground/50 mb-3" />
          <h3 className="text-lg font-semibold">No accounts found</h3>
          <p className="text-sm text-muted-foreground mb-4">
            You don&apos;t have any active sub accounts yet. Create one to start tracking.
          </p>
          <CreateAccountSheet
            organizationId={organizationId}
            linkableOrgs={linkableOrgs}
            currency={currency}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {displayedAccounts.map((acc) => (
            <Card
              key={acc.id}
              className={`flex flex-col justify-between ${
                !acc.is_active ? 'opacity-60 bg-muted/30' : ''
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-lg flex items-center gap-2 flex-wrap">
                      <span className="truncate">{acc.name}</span>
                      {!acc.is_active && (
                        <Badge variant="secondary" className="text-xs">
                          Archived • Balance Hidden
                        </Badge>
                      )}
                    </CardTitle>
                    {acc.linked_org_id && (
                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="outline"
                          className="text-xs gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        >
                          <Link2 className="h-3 w-3" />
                          Linked: {acc.linked_org_name || 'Organization'} (Read-Only)
                        </Badge>
                      </div>
                    )}
                    <CardDescription className="text-xs mt-1">
                      {acc.transaction_count} transaction{acc.transaction_count === 1 ? '' : 's'}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {acc.linked_org_id ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => setConfirmAction({ type: 'unlink', account: acc })}
                        disabled={isPending}
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        Unlink
                      </Button>
                    ) : (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isPending}
                            aria-label={`Actions for ${acc.name}`}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onSelect={() => setEditingAccount(acc)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit account
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => handleToggleArchive(acc.id, acc.is_active)}
                          >
                            {acc.is_active ? (
                              <>
                                <Archive className="mr-2 h-4 w-4" />
                                Archive account
                              </>
                            ) : (
                              <>
                                <ArchiveRestore className="mr-2 h-4 w-4" />
                                Restore account
                              </>
                            )}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            disabled={acc.transaction_count > 0}
                            onSelect={() => setConfirmAction({ type: 'delete', account: acc })}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4 shrink-0" />
                            <div className="flex flex-col">
                              <span>Delete account</span>
                              {acc.transaction_count > 0 && (
                                <span className="text-[11px] text-muted-foreground font-normal">
                                  Archive instead (has transactions)
                                </span>
                              )}
                            </div>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-0">
                <div className="flex items-baseline justify-between border-t pt-3">
                  <span className="text-sm font-medium text-muted-foreground">
                    Current Balance
                  </span>
                  <span className="text-2xl font-bold">
                    {formatCurrency(acc.current_balance, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
                  {acc.linked_org_id ? (
                    <>
                      <span>Source:</span>
                      <span>Linked Org Withholding</span>
                    </>
                  ) : (
                    <>
                      <span>Starting Value:</span>
                      <span>{formatCurrency(acc.starting_value, currency)}</span>
                    </>
                  )}
                </div>
                {!acc.is_active && (
                  <p className="text-[11px] text-muted-foreground mt-2">
                    Hidden from combined wallet total; past transactions remain preserved.
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {editingAccount && (
        <EditAccountSheet
          key={editingAccount.id}
          account={editingAccount}
          linkableOrgs={linkableOrgs}
          currency={currency}
          open={Boolean(editingAccount)}
          onOpenChange={(open) => {
            if (!open) setEditingAccount(null)
          }}
          onSuccess={() => setEditingAccount(null)}
        />
      )}

      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null)
            setErrorMsg(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === 'unlink'
                ? `Unlink "${confirmAction.account.name}"?`
                : `Delete "${confirmAction?.account.name}"?`}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === 'unlink'
                ? 'This stops syncing the balance from the linked organization and converts it back to a manual sub-account. Historical transactions remain intact.'
                : 'This permanently deletes the sub-account. This action cannot be undone.'}
            </DialogDescription>
          </DialogHeader>
          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md bg-destructive/15 p-3 text-sm text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setConfirmAction(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              variant={confirmAction?.type === 'delete' ? 'destructive' : 'default'}
              onClick={executeConfirmedAction}
              disabled={isPending}
            >
              {isPending
                ? confirmAction?.type === 'unlink'
                  ? 'Unlinking...'
                  : 'Deleting...'
                : confirmAction?.type === 'unlink'
                ? 'Unlink Account'
                : 'Delete Account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
