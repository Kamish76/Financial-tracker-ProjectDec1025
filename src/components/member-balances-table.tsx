import Link from 'next/link'
import type { MemberBalance } from '@/lib/finance'
import { formatCurrency } from '@/lib/utils'

type Props = {
  members: MemberBalance[]
  currency?: string
  organizationId?: string
}

export function MemberBalancesTable({ members, currency, organizationId }: Props) {
  if (!members || members.length === 0) {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">
        <span>No members found for this organization yet.</span>
        {organizationId && (
          <Link
            href={`/organizations/${organizationId}/members`}
            className="text-xs font-semibold text-accent-strong hover:underline shrink-0"
          >
            Invite members →
          </Link>
        )}
      </div>
    )
  }

  const showSalaryReserve = members.some((m) => m.accruedSalaryBalance > 0)

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground">Member</th>
            <th scope="col" className="px-3 py-2 text-right font-medium text-muted-foreground">Cash Held</th>
            <th scope="col" className="px-3 py-2 text-right font-medium text-muted-foreground">Capital (Share)</th>
            <th scope="col" className="px-3 py-2 text-right font-medium text-muted-foreground">Reimbursable</th>
            {showSalaryReserve && (
              <th scope="col" className="px-3 py-2 text-right font-medium text-muted-foreground">Salary Reserve</th>
            )}
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.user_id} className="border-t">
              <td className="px-3 py-2">
                <div className="flex flex-col">
                  <span className="text-foreground font-medium">
                    {m.full_name || m.email || m.user_id}
                    {m.is_active === false && (
                      <span className="text-muted-foreground ml-2">(Inactive)</span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {m.full_name && m.email ? `${m.email}${m.role ? ` · ${m.role}` : ''}` : m.role}
                  </span>
                </div>
              </td>
              <td
                className={`px-3 py-2 text-right tabular-nums ${
                  m.businessHeld < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
                }`}
              >
                {formatCurrency(m.businessHeld, currency)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                <div className="flex flex-col items-end">
                  <span className="font-medium text-foreground">
                    {formatCurrency(m.capitalContributed, currency)}
                  </span>
                  {m.capitalContributed > 0 && (
                    <span className="text-xs text-muted-foreground">
                      {m.equitySharePct.toFixed(1)}%
                    </span>
                  )}
                </div>
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">
                {formatCurrency(m.outstandingReimbursable, currency)}
              </td>
              {showSalaryReserve && (
                <td className="px-3 py-2 text-right font-medium tabular-nums text-amber-700 dark:text-amber-400">
                  {formatCurrency(m.accruedSalaryBalance, currency)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
