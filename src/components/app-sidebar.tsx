'use client'

import Link from 'next/link'
import {
  Building2,
  User,
  LogOut,
  Settings,
  Moon,
  Sun,
  WalletCards,
  LayoutDashboard,
  ReceiptText,
  ListPlus,
  Landmark,
  CalendarClock,
  HandCoins,
} from 'lucide-react'
import { OrgFinanceLogoMark } from '@/components/brand-logo'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { useState, useEffect } from 'react'

export function AppSidebar({ walletId }: { walletId?: string | null } = {}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [logoutError, setLogoutError] = useState<string | null>(null)

  const walletUrl = walletId
    ? `/organizations/${walletId}`
    : '/organizations/create?mode=wallet'

  const navigationItems = [
    {
      title: 'Organizations',
      url: '/organizations',
      icon: Building2,
    },
    {
      title: 'Personal Wallet',
      url: walletUrl,
      icon: WalletCards,
    },
    {
      title: 'Profile',
      url: '/profile',
      icon: User,
    },
  ]

  // Detect active workspace ID when inside /organizations/[id] (excluding /create and /join)
  const workspaceMatch = pathname.match(/^\/organizations\/([^/]+)/)
  const candidateId = workspaceMatch?.[1] ?? null
  const activeWorkspaceId =
    candidateId && candidateId !== 'create' && candidateId !== 'join'
      ? candidateId
      : null
  const isCurrentWorkspaceWallet = Boolean(
    activeWorkspaceId && walletId && activeWorkspaceId === walletId
  )

  const workspaceItems = activeWorkspaceId
    ? [
        {
          title: 'Overview',
          url: `/organizations/${activeWorkspaceId}`,
          icon: LayoutDashboard,
          exact: true,
        },
        {
          title: 'Records',
          url: `/organizations/${activeWorkspaceId}/records`,
          icon: ReceiptText,
          exact: false,
        },
        ...(isCurrentWorkspaceWallet
          ? [
              {
                title: 'Sub Accounts',
                url: `/organizations/${activeWorkspaceId}/accounts`,
                icon: Landmark,
                exact: false,
              },
              {
                title: 'Schedules',
                url: `/organizations/${activeWorkspaceId}/schedules`,
                icon: CalendarClock,
                exact: false,
              },
              {
                title: 'Utang',
                url: `/organizations/${activeWorkspaceId}/utang`,
                icon: HandCoins,
                exact: false,
              },
            ]
          : [
              {
                title: 'Bulk Import',
                url: `/organizations/${activeWorkspaceId}/bulk-import`,
                icon: ListPlus,
                exact: false,
              },
            ]),
        {
          title: isCurrentWorkspaceWallet ? 'Wallet Settings' : 'Workspace Settings',
          url: `/organizations/${activeWorkspaceId}/settings`,
          icon: Settings,
          exact: false,
        },
      ]
    : []

  const isWalletActive = walletId
    ? pathname === `/organizations/${walletId}` ||
      pathname.startsWith(`/organizations/${walletId}/`)
    : pathname === '/organizations/create' &&
      searchParams?.get('mode') === 'wallet'

  const isItemActive = (itemTitle: string, itemUrl: string) => {
    if (itemTitle === 'Personal Wallet') {
      return isWalletActive
    }
    if (itemTitle === 'Organizations') {
      if (isWalletActive) {
        return false
      }
      return pathname === '/organizations' || pathname.startsWith('/organizations/')
    }
    return pathname === itemUrl || pathname.startsWith(`${itemUrl}/`)
  }

  useEffect(() => {
    const syncTheme = () => {
      const stored = window.localStorage.getItem('orgfinance-theme') as 'light' | 'dark' | null
      const current = document.documentElement.dataset.theme as 'light' | 'dark' | undefined
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      const resolvedTheme =
        stored === 'light' || stored === 'dark'
          ? stored
          : current === 'light' || current === 'dark'
          ? current
          : prefersDark
          ? 'dark'
          : 'light'
      setTheme(resolvedTheme)
      document.documentElement.dataset.theme = resolvedTheme
      document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
    }

    requestAnimationFrame(syncTheme)
    window.addEventListener('storage', syncTheme)
    return () => window.removeEventListener('storage', syncTheme)
  }, [])

  const handleLogout = async () => {
    setLogoutError(null)
    try {
      const { error } = await supabase.auth.signOut()
      if (error) {
        setLogoutError('Sign out failed. Please try again.')
        return
      }
      router.push('/auth')
    } catch (error) {
      console.error('Error signing out:', error)
      setLogoutError('Sign out failed. Please try again.')
    }
  }

  const handleThemeToggle = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light'
    document.documentElement.dataset.theme = newTheme
    document.documentElement.classList.toggle('dark', newTheme === 'dark')
    window.localStorage.setItem('orgfinance-theme', newTheme)
    setTheme(newTheme)
    window.dispatchEvent(new Event('storage'))
  }

  const themeLabel = theme === 'dark' ? 'Light Mode' : 'Dark Mode'

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              tooltip="OrgFinance"
              className="group-data-[collapsible=icon]:!p-0 group-data-[collapsible=icon]:justify-center"
            >
              <Link href="/organizations">
                <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-card shadow-2xs">
                  <OrgFinanceLogoMark className="size-5" />
                </div>
                <div className="flex flex-col gap-0.5 leading-none group-data-[collapsible=icon]:hidden">
                  <span className="tracking-tight">
                    <span className="font-bold">Org</span>
                    <span className="font-medium">Finance</span>
                  </span>
                  <span className="text-xs text-muted-foreground">Tracker</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigationItems.map((item) => {
                const isActive = isItemActive(item.title, item.url)
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
                      <Link href={item.url}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {workspaceItems.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>
              {isCurrentWorkspaceWallet ? 'Current Wallet' : 'Current Workspace'}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {workspaceItems.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.url
                    : pathname === item.url || pathname.startsWith(`${item.url}/`)
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
                        <Link href={item.url}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Appearance</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={handleThemeToggle}
                  tooltip={themeLabel}
                  aria-pressed={theme === 'dark'}
                  className="w-full cursor-pointer"
                >
                  {theme === 'dark' ? <Sun /> : <Moon />}
                  <span>{themeLabel}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        {logoutError && (
          <p
            role="alert"
            className="px-2 pb-1 text-xs text-destructive group-data-[collapsible=icon]:hidden"
          >
            {logoutError}
          </p>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={handleLogout}
              tooltip="Logout"
              className="w-full cursor-pointer"
            >
              <LogOut />
              <span>Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
