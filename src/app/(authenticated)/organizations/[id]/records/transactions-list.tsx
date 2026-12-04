"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { deleteTransaction } from "../actions"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ArrowUpRight, ArrowDownLeft, ArrowLeftRight, MoreHorizontal } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import type { TransactionRecord } from "./utils"

type Transaction = TransactionRecord

type TransactionsListProps = {
  transactions: Transaction[]
  organizationId: string
  isLoading: boolean
  isWallet?: boolean
  currency?: string
  userRole?: string
  onEdit: (transaction: Transaction) => void
  onDelete: () => void
}

const getTransactionColor = () => {
  // Use CSS variables from shadcn for consistent theming
  return "hover:bg-muted/30 transition-colors"
}

const getTransactionIcon = (type: string) => {
  switch (type) {
    case "income":
      return <ArrowDownLeft className="h-4 w-4 text-green-600" />
    case "expense_business":
    case "expense_personal":
      return <ArrowUpRight className="h-4 w-4 text-red-600" />
    case "transfer":
      return <ArrowLeftRight className="h-4 w-4 text-purple-600 dark:text-purple-400" />
    default:
      return null
  }
}

const getTransactionBadge = (type: string) => {
  switch (type) {
    case "income":
      return <Badge variant="outline" className="border-emerald-200 text-emerald-700 bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:bg-emerald-950/30">Income</Badge>
    case "expense_business":
      return <Badge variant="outline" className="border-amber-200 text-amber-700 bg-amber-50 dark:border-amber-800 dark:text-amber-400 dark:bg-amber-950/30">Business Exp</Badge>
    case "expense_personal":
      return <Badge variant="outline" className="border-rose-200 text-rose-700 bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:bg-rose-950/30">Personal Exp</Badge>
    case "held_allocate":
      return <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 dark:border-blue-800 dark:text-blue-400 dark:bg-blue-950/30">Held</Badge>
    case "held_return":
      return <Badge variant="outline" className="border-purple-200 text-purple-700 bg-purple-50 dark:border-purple-800 dark:text-purple-400 dark:bg-purple-950/30">Return</Badge>
    case "transfer":
      return <Badge variant="outline" className="border-purple-200 text-purple-700 bg-purple-50 dark:border-purple-800 dark:text-purple-400 dark:bg-purple-950/30">Transfer</Badge>
    default:
      return <Badge variant="outline">{type}</Badge>
  }
}

export function TransactionsList({
  transactions,
  organizationId,
  isLoading,
  isWallet,
  currency,
  userRole,
  onEdit,
  onDelete,
}: TransactionsListProps) {
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null)
  const [isDeleting, startTransition] = useTransition()
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const canManage = isWallet || !userRole || userRole === "owner" || userRole === "admin"
  const isOwner = isWallet || !userRole || userRole === "owner"

  const confirmDelete = () => {
    if (!transactionToDelete) return
    setDeleteError(null)

    startTransition(async () => {
      const result = await deleteTransaction({
        organizationId,
        transactionId: transactionToDelete.id,
      })

      if (result && 'error' in result) {
        setDeleteError(result.error ?? "Unable to delete transaction")
      } else {
        setTransactionToDelete(null)
        onDelete()
      }
    })
  }

  if (isLoading && transactions.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-500">Loading transactions...</div>
      </div>
    )
  }

  if (!isLoading && transactions.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-500">No transactions found</div>
      </div>
    )
  }

  return (
    <div className="w-full min-w-0 border border-border rounded-lg overflow-hidden bg-card">
      <div className="w-full overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Date</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Type</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Description</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Category</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Account</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Member</th>
              {!isWallet && (
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Funded By</th>
              )}
              <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Amount</th>
              {canManage && (
                <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {transactions.map((tx) => {
              const canMutateRow = canManage && (!tx.is_initial || isOwner)
              return (
              <tr
                key={tx.id}
                className={`${getTransactionColor()} transition-colors`}
              >
                <td className="px-4 py-3.5 text-sm text-foreground whitespace-nowrap">
                  {formatDate(tx.occurred_at)}
                </td>
                <td className="px-4 py-3.5 text-sm whitespace-nowrap">
                  {getTransactionBadge(tx.type)}
                </td>
                <td className="px-4 py-3.5 text-sm text-foreground max-w-[260px]">
                  {tx.description || "—"}
                </td>
                <td className="px-4 py-3.5 text-sm text-muted-foreground whitespace-nowrap">
                  {tx.category_ref?.normalized_name || tx.category || "—"}
                </td>
                <td className="px-4 py-3.5 text-sm whitespace-nowrap">
                  {tx.transfer_to_account_ref?.name ? (
                    <div className="inline-flex items-center gap-1 font-medium text-purple-700 dark:text-purple-300">
                      <span className="rounded-md bg-purple-100 dark:bg-purple-950/50 px-2 py-0.5 text-xs border border-purple-200 dark:border-purple-800">
                        {tx.account_ref?.name || "Cash"} → {tx.transfer_to_account_ref.name}
                      </span>
                    </div>
                  ) : tx.account_ref?.name ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {tx.account_ref.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-4 py-3.5 text-sm text-muted-foreground whitespace-nowrap">
                  {tx.funded_by_user?.full_name || tx.funded_by_user?.email || "Organization"}
                </td>
                {!isWallet && (
                  <td className="px-4 py-3.5 text-sm text-muted-foreground whitespace-nowrap">
                    <span className="capitalize">{tx.funded_by_type}</span>
                  </td>
                )}
                <td className="px-4 py-3.5 text-sm font-semibold text-right text-foreground whitespace-nowrap tabular-nums">
                  <div className="flex items-center justify-end gap-1.5">
                    {getTransactionIcon(tx.type)}
                    {formatCurrency(tx.amount, currency)}
                  </div>
                </td>
                {canManage && (
                  <td className="px-4 py-3.5 text-sm text-center whitespace-nowrap">
                    {canMutateRow ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onEdit(tx)}>
                            Edit
                          </DropdownMenuItem>
                          {!isWallet &&
                            (tx.type === "expense_business" ||
                              tx.type === "expense_personal" ||
                              tx.type === "income") && (
                              <DropdownMenuItem asChild>
                                <Link href={`/organizations/${organizationId}/bulk-import?splitTxId=${tx.id}`}>
                                  Itemize / Split
                                </Link>
                              </DropdownMenuItem>
                            )}
                          <DropdownMenuItem 
                            onClick={() => setTransactionToDelete(tx)}
                            className="text-red-600 focus:text-red-600 focus:bg-red-100 dark:focus:bg-red-950"
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <span className="text-xs text-muted-foreground">Owner only</span>
                    )}
                  </td>
                )}
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!transactionToDelete} onOpenChange={(open) => {
        if (!open && !isDeleting) {
          setTransactionToDelete(null)
          setDeleteError(null)
        }
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Transaction</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this transaction? This action cannot be undone and will affect your balances.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">
              {deleteError}
            </div>
          )}

          <DialogFooter className="flex gap-2 justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setTransactionToDelete(null)
                setDeleteError(null)
              }}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
