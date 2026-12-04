'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import type { WalletAccount, AccountWithBalance } from '@/lib/wallet-types'
import { cn } from '@/lib/utils'
import { AddTransactionModal } from './add-transaction-modal'

type WalletFabProps = {
  organizationId: string
  accounts: (WalletAccount | AccountWithBalance)[]
  currency?: string
  className?: string
}

export function WalletFab({ organizationId, accounts, currency, className }: WalletFabProps) {
  const router = useRouter()
  const [isModalOpen, setIsModalOpen] = useState(false)

  if (!accounts || accounts.length === 0) {
    return null
  }

  return (
    <>
      <div className={cn('fixed bottom-5 right-5 sm:bottom-8 sm:right-8 z-40', className)}>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2.5 px-5 py-3.5 sm:px-6 sm:py-4 rounded-full bg-primary text-primary-foreground font-semibold text-sm tracking-wide shadow-2xl hover:bg-primary/90 hover:scale-105 active:scale-95 transition-all duration-200 border border-primary-foreground/20"
          title="Add Transaction"
        >
          <Plus className="h-5 w-5 stroke-[3]" />
          <span>Add Transaction</span>
        </button>
      </div>

      <AddTransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        organizationId={organizationId}
        accounts={accounts}
        currency={currency}
        onTransactionAdded={() => router.refresh()}
      />
    </>
  )
}
