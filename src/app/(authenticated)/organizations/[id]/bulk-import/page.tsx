import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ShieldAlert } from 'lucide-react'

import { requireOrgMembership } from '@/lib/auth/guards'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { fetchBulkImportContext } from './actions'
import { BulkImportClient } from './bulk-import-client'

type PageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ splitTxId?: string }>
}

export default async function BulkImportPage({ params, searchParams }: PageProps) {
  const { id } = await params
  const { splitTxId } = await searchParams
  await requireOrgMembership(id)

  const context = await fetchBulkImportContext(id, splitTxId)
  if ('error' in context) {
    if (context.code === 'WALLET_NOT_SUPPORTED') {
      redirect(`/organizations/${id}`)
    }

    const isForbidden = context.code === 'FORBIDDEN'
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <Card>
          <CardHeader>
            {isForbidden ? (
              <div className="flex items-center gap-2 text-amber-600">
                <ShieldAlert className="h-5 w-5" />
                <CardTitle>Insufficient Permissions</CardTitle>
              </div>
            ) : (
              <CardTitle>Unable to Load Bulk Itemizer</CardTitle>
            )}
            <CardDescription>{context.error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href={`/organizations/${id}`}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return <BulkImportClient initialContext={context} />
}
