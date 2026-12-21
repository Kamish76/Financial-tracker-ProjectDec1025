'use client'

import { useState } from 'react'
import { Banknote } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PayrollModal } from './payroll-modal'

type PaySalarySheetProps = {
  organizationId: string
  currency?: string
}

export function PaySalarySheet({ organizationId, currency }: PaySalarySheetProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start gap-2"
        data-intent="payroll"
        aria-label="Open payroll and salary modal"
        onClick={() => setOpen(true)}
      >
        <Banknote className="h-4 w-4" />
        Pay Salary / Payroll
      </Button>

      <PayrollModal
        isOpen={open}
        onClose={() => setOpen(false)}
        organizationId={organizationId}
        currency={currency}
      />
    </>
  )
}
