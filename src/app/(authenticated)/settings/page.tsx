import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  await requireUser()
  redirect('/profile')
}
