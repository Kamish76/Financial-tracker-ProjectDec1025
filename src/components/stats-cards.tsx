import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { Totals } from '@/lib/finance'
import { formatCurrency } from '@/lib/utils'

type StatProps = {
  totals: Totals
  currency?: string
  totalOwedToMembers?: number
  totalAccruedSalary?: number
}

export function StatsCards({
  totals,
  currency,
  totalOwedToMembers = 0,
  totalAccruedSalary = 0,
}: StatProps) {
  const netProfit = totals.totalIncome - totals.actualExpensesWithoutCapital
  const marginPct =
    totals.totalIncome > 0 ? (netProfit / totals.totalIncome) * 100 : null
  const freeCash = totals.cashOnHand - totalOwedToMembers - totalAccruedSalary

  const freeCashParts: string[] = []
  if (totalOwedToMembers > 0 || totalAccruedSalary === 0) {
    freeCashParts.push(`${formatCurrency(totalOwedToMembers, currency)} reimbursable`)
  }
  if (totalAccruedSalary > 0) {
    freeCashParts.push(`${formatCurrency(totalAccruedSalary, currency)} salary reserve`)
  }
  const freeCashSubtitle = `After ${freeCashParts.join(' + ')}`

  const primaryItems: Array<{ label: string; value: number; subtitle?: string }> = [
    {
      label: 'Cash on Hand',
      value: totals.cashOnHand,
      subtitle: 'Actual organization cash currently available',
    },
    {
      label: 'Reinvestable Free Cash',
      value: freeCash,
      subtitle: freeCashSubtitle,
    },
  ]

  const secondaryItems: Array<{ label: string; value: number; subtitle?: string; semantic?: boolean }> = [
    { label: 'Total Income', value: totals.totalIncome, subtitle: 'All recorded revenue' },
    {
      label: 'Operating Expenses',
      value: totals.actualExpensesWithoutCapital,
      subtitle: 'Business spending & paid salaries',
    },
    {
      label: 'Partner Capital (Equity)',
      value: totals.expensesCapital,
      subtitle: 'Owner shares — excluded from reimbursements',
    },
    {
      label: 'Net Profit & Margin',
      value: netProfit,
      subtitle: marginPct === null ? 'No income recorded' : `${marginPct.toFixed(1)}% operating margin`,
      semantic: true,
    },
  ]

  const semanticValueClass = (value: number) => {
    if (value < 0) return 'text-rose-600 dark:text-rose-400'
    if (value > 0) return 'text-emerald-700 dark:text-emerald-400'
    return 'text-muted-foreground'
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {primaryItems.map((it) => (
          <Card key={it.label} className="border-border/90 bg-card shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{it.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-bold tracking-tight tabular-nums ${semanticValueClass(it.value)}`}>
                {formatCurrency(it.value, currency)}
              </div>
              {it.subtitle && (
                <p className="text-xs text-muted-foreground mt-1">{it.subtitle}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {secondaryItems.map((it) => (
          <Card key={it.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{it.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div
                className={`text-xl font-semibold tabular-nums ${
                  it.semantic ? semanticValueClass(it.value) : 'text-foreground'
                }`}
              >
                {formatCurrency(it.value, currency)}
              </div>
              {it.subtitle && (
                <p className="text-xs text-muted-foreground mt-1">{it.subtitle}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
