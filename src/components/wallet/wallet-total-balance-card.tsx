'use client'

import React from 'react'
import Link from 'next/link'
import { Wallet, ArrowUpRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { AccountWithBalance } from '@/lib/wallet-types'
import { formatCurrency } from '@/lib/utils'

type Props = {
  organizationId: string
  accounts: AccountWithBalance[]
  currency?: string
  utangNetPosition?: number
}

export function WalletTotalBalanceCard({
  organizationId,
  accounts,
  currency,
  utangNetPosition = 0,
}: Props) {
  const accountsBalance = accounts.reduce((sum, acc) => sum + acc.current_balance, 0)
  const hasUtang = Math.abs(utangNetPosition) >= 0.01
  const totalBalance = Math.round((accountsBalance + utangNetPosition) * 100) / 100

  return (
    <Card className="relative overflow-hidden border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-background to-background shadow-md transition-all hover:shadow-lg">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-emerald-500/10 blur-xl pointer-events-none" />
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <CardDescription className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Personal Wallet
              </CardDescription>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {hasUtang ? 'Current Total Balance (incl. Utang)' : 'Current Total Balance'}
              </CardTitle>
            </div>
          </div>
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium"
          >
            {accounts.length} {accounts.length === 1 ? 'Active Account' : 'Active Accounts'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between flex-wrap gap-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span
                className={`text-4xl font-extrabold tracking-tight tabular-nums ${
                  totalBalance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
                }`}
              >
                {formatCurrency(totalBalance, currency)}
              </span>
              {hasUtang && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/70 px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    Without Utang:{' '}
                    <strong
                      className={
                        accountsBalance < 0
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : 'text-foreground font-semibold'
                      }
                    >
                      {formatCurrency(accountsBalance, currency)}
                    </strong>
                  </span>
                  <Link
                    href={`/organizations/${organizationId}/utang`}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums transition-colors hover:opacity-85 ${
                      utangNetPosition > 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    Utang: {utangNetPosition > 0 ? '+' : ''}
                    {formatCurrency(utangNetPosition, currency)}
                  </Link>
                </div>
              )}
            </div>
            <Link
              href={`/organizations/${organizationId}/accounts`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-600 dark:text-emerald-400 hover:underline transition-colors"
            >
              Manage accounts
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {accounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border/50">
              {accounts.map((acc) => {
                const isNegative = acc.current_balance < 0
                return (
                  <div
                    key={acc.id}
                    className="flex items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isNegative ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span>{acc.name}:</span>
                    <span
                      className={`tabular-nums ${
                        isNegative
                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                          : 'text-muted-foreground font-normal'
                      }`}
                    >
                      {formatCurrency(acc.current_balance, currency)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
