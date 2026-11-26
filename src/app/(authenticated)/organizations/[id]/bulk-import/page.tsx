import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ShieldAlert } from 'lucide-react'

import { createAdminClient } from '@/lib/supabase/server'
import { requireOrgMembership } from '@/lib/auth/guards'
import { isWalletOrganization } from '@/lib/wallet'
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
  const { membership } = await requireOrgMembership(id)

  const admin = createAdminClient()
  const { data: org } = await admin
    .from('organizations')
    .select('id, name, description')
    .eq('id', id)
    .maybeSingle()

  if (isWalletOrganization(org?.description)) {
    redirect(`/organizations/${id}`)
  }

  const canManage = membership.role === 'owner' || membership.role === 'admin'
  if (!canManage) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-amber-600">
              <ShieldAlert className="h-5 w-5" />
              <CardTitle>Insufficient Permissions</CardTitle>
            </div>
            <CardDescription>
              Only organization owners and admins can use the Bulk Transaction Itemizer.
            </CardDescription>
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

  const context = await fetchBulkImportContext(id, splitTxId)
  if ('error' in context) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <Card>
          <CardHeader>
            <CardTitle>Unable to Load Bulk Itemizer</CardTitle>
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
