'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth/guards'
import { createAdminClient } from '@/lib/supabase/server'
import type { WalletNotification } from '@/lib/wallet-schedules-utils'

export async function getUserWalletNotifications(limit = 20): Promise<{
  notifications: WalletNotification[]
  unreadCount: number
}> {
  try {
    const user = await requireUser()
    const adminClient = createAdminClient()

    const [listRes, unreadRes] = await Promise.all([
      adminClient
        .from('wallet_notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(limit),
      adminClient
        .from('wallet_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false),
    ])

    if (listRes.error || unreadRes.error) {
      return { notifications: [], unreadCount: 0 }
    }

    return {
      notifications: (listRes.data || []) as WalletNotification[],
      unreadCount: unreadRes.count ?? 0,
    }
  } catch {
    return { notifications: [], unreadCount: 0 }
  }
}

export async function markNotificationRead(notificationId: string): Promise<{ success?: boolean; error?: string }> {
  const user = await requireUser()
  const adminClient = createAdminClient()

  const { error } = await adminClient
    .from('wallet_notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', user.id)

  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return { success: true }
}

export async function markAllNotificationsRead(): Promise<{ success?: boolean; error?: string }> {
  const user = await requireUser()
  const adminClient = createAdminClient()

  const { error } = await adminClient
    .from('wallet_notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false)

  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return { success: true }
}
