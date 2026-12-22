'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CheckCheck,
  HandCoins,
  TrendingUp,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/wallet-notifications'
import type {
  NotificationType,
  WalletNotification,
} from '@/lib/wallet-schedules-utils'

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function getNotificationIcon(type: NotificationType) {
  switch (type) {
    case 'income_received':
      return <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
    case 'income_due_prompt':
      return <AlertCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
    case 'bill_auto_paid':
      return <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
    case 'bill_due_prompt':
      return <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
    case 'utang_overdue':
      return <HandCoins className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
  }
}

export function NotificationBell({
  initialNotifications,
  initialUnreadCount,
}: {
  initialNotifications: WalletNotification[]
  initialUnreadCount: number
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [markedReadIds, setMarkedReadIds] = useState<Set<string>>(() => new Set())
  const [markedAllAt, setMarkedAllAt] = useState<number | null>(null)
  const [isPending, startTransition] = useTransition()

  const notifications = initialNotifications.map((n) => {
    const locallyRead =
      markedReadIds.has(n.id) ||
      (markedAllAt !== null && new Date(n.created_at).getTime() <= markedAllAt)
    return locallyRead && !n.is_read ? { ...n, is_read: true } : n
  })

  const localReadDelta = initialNotifications.filter(
    (n) =>
      !n.is_read &&
      (markedReadIds.has(n.id) ||
        (markedAllAt !== null && new Date(n.created_at).getTime() <= markedAllAt))
  ).length
  const unreadCount = Math.max(0, initialUnreadCount - localReadDelta)

  const handleClickNotification = (notif: WalletNotification) => {
    setOpen(false)
    if (!notif.is_read) {
      setMarkedReadIds((prev) => {
        const next = new Set(prev)
        next.add(notif.id)
        return next
      })
      startTransition(async () => {
        await markNotificationRead(notif.id)
      })
    }
    if (notif.action_url) {
      router.push(notif.action_url)
    }
  }

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return
    setMarkedAllAt(Date.now())
    startTransition(async () => {
      await markAllNotificationsRead()
    })
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-full"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-strong px-1 text-[10px] font-semibold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 sm:w-96 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Notifications</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {unreadCount} new
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
              disabled={isPending}
              onClick={handleMarkAllRead}
            >
              <CheckCheck className="h-3.5 w-3.5 mr-1" />
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No notifications yet. Scheduled income, bill alerts, and utang reminders will appear here.
            </div>
          ) : (
            notifications.map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => handleClickNotification(notif)}
                className={`w-full text-left px-3.5 py-3 flex items-start gap-2.5 transition-colors hover:bg-muted/70 cursor-pointer ${
                  !notif.is_read ? 'bg-muted/40' : ''
                }`}
              >
                {getNotificationIcon(notif.type)}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-sm truncate ${!notif.is_read ? 'font-semibold' : 'font-medium'}`}>
                      {notif.title}
                    </p>
                    {!notif.is_read && (
                      <span className="h-2 w-2 rounded-full bg-accent-strong shrink-0" aria-hidden />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{notif.body}</p>
                  <p className="text-[11px] text-muted-foreground/80">
                    {formatRelativeTime(notif.created_at)}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
