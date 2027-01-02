import React, { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileCode2,
  FileMinus2,
  FilePlus2,
  FileText,
  FolderDown,
  FolderTree,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Stethoscope,
  Truck,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { ModuleKey } from '@/types/erp'
import { formatINR } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { BulkProgressOverlay } from '@/components/shared/BulkProgressOverlay'

interface NavItem {
  label: string
  path: string
  module: ModuleKey
  icon: React.ComponentType<{ className?: string }>
}

interface NavGroup {
  section?: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    items: [{ label: 'Dashboard', path: '/erp/dashboard', module: 'dashboard', icon: LayoutDashboard }],
  },
  {
    section: 'OPERATIONS',
    items: [
      { label: 'Orders', path: '/orders', module: 'orders', icon: ClipboardList },
      { label: 'Invoices', path: '/invoices', module: 'invoices', icon: FileText },
      { label: 'Surgical Guide', path: '/surgical-guides', module: 'surgicalGuides', icon: Stethoscope },
      { label: 'Purchases', path: '/purchases', module: 'purchases', icon: ShoppingBag },
      { label: 'Credit Note', path: '/credit-notes', module: 'creditNotes', icon: FileMinus2 },
      { label: 'Debit Note', path: '/debit-notes', module: 'debitNotes', icon: FilePlus2 },
    ],
  },
  {
    section: 'INVENTORY',
    items: [
      { label: 'Products', path: '/products', module: 'products', icon: Boxes },
      { label: 'Stock Movement', path: '/stock-movement', module: 'stockMovement', icon: ArrowLeftRight },
    ],
  },
  {
    section: 'MASTERS',
    items: [
      { label: 'Customers', path: '/customers', module: 'customers', icon: Users },
      { label: 'Vendors', path: '/vendors', module: 'vendors', icon: Truck },
      { label: 'Product Group', path: '/product-groups', module: 'productGroups', icon: FolderTree },
      { label: 'Product Subgroup', path: '/product-subgroups', module: 'productSubgroups', icon: Layers },
      { label: 'Surgical Guide Products', path: '/surgical-guide-products', module: 'surgicalGuideProducts', icon: Stethoscope },
    ],
  },
  {
    section: 'REPORTS',
    items: [
      { label: 'Reports', path: '/reports', module: 'reports', icon: BarChart3 },
      { label: 'Tally Reports / Exports', path: '/tally-report', module: 'tally', icon: FileCode2 },
    ],
  },
  {
    section: 'ADMINISTRATION',
    items: [
      { label: 'User Role', path: '/admin/users', module: 'userRoles', icon: UserCog },
      { label: 'User Management', path: '/admin/permissions', module: 'userManagement', icon: ShieldCheck },
      { label: 'Settings', path: '/admin/settings', module: 'settings', icon: Settings },
    ],
  },
  {
    items: [
      { label: 'Import Feeds', path: '/import-feeds', module: 'importFeeds', icon: ArrowLeftRight },
      { label: 'Downloads', path: '/downloads', module: 'downloads', icon: FolderDown },
    ],
  },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    activeUser,
    activeRole,
    can,
    logout,
    markNotificationRead,
    markAllNotificationsRead,
    bulkProgress,
  } = useERP()
  const location = useLocation()
  const navigate = useNavigate()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  const unreadCount = state.notifications.filter((n) => !n.read).length

  const visibleNavGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => can(item.module, 'view')),
      })).filter((group) => group.items.length > 0),
    [state.roles, activeUser]
  )

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (q.length < 2) return []
    const hits: Array<{ type: string; title: string; subtitle: string; route: string }> = []

    if (can('products', 'view')) {
      state.products
        .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((p) =>
          hits.push({
            type: 'Product',
            title: p.name,
            subtitle: `${p.sku} • Stock: ${p.currentStock} ${p.uom} • ${formatINR(p.sellingPrice)}`,
            route: `/products?q=${encodeURIComponent(p.sku)}`,
          })
        )
    }

    if (can('customers', 'view')) {
      state.customers
        .filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((c) =>
          hits.push({
            type: 'Customer',
            title: c.name,
            subtitle: `${c.code} • ${c.city}, ${c.state}`,
            route: `/customers?q=${encodeURIComponent(c.code)}`,
          })
        )
    }

    if (can('invoices', 'view')) {
      state.salesInvoices
        .filter((i) => i.invoiceNumber.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((i) =>
          hits.push({
            type: 'Invoice',
            title: i.invoiceNumber,
            subtitle: `${formatINR(i.grandTotal)} • ${i.status}`,
            route: `/invoices?view=${i.id}`,
          })
        )
    }

    if (can('orders', 'view')) {
      state.salesOrders
        .filter((o) => o.orderNumber.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((o) =>
          hits.push({
            type: 'Order',
            title: o.orderNumber,
            subtitle: `${formatINR(o.grandTotal)} • ${o.status}`,
            route: `/orders?order=${o.id}`,
          })
        )
    }

    if (can('surgicalGuides', 'view')) {
      state.surgicalGuides
        .filter((g) => g.guideNumber.toLowerCase().includes(q) || g.patientName.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((g) =>
          hits.push({
            type: 'Surgical Guide',
            title: g.guideNumber,
            subtitle: `${g.patientName} • Dr. ${g.doctorName} • ${g.orderStatus}`,
            route: '/surgical-guides',
          })
        )
    }

    visibleNavGroups.forEach((g) =>
      g.items.forEach((item) => {
        if (item.label.toLowerCase().includes(q) || (g.section && g.section.toLowerCase().includes(q))) {
          hits.push({
            type: 'Page',
            title: item.label,
            subtitle: g.section ? `${g.section} module` : 'Primary Workspace',
            route: item.path,
          })
        }
      })
    )

    return hits.slice(0, 10)
  }, [searchQuery, state, visibleNavGroups])

  const activeBreadcrumb = useMemo(() => {
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        const match = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
        if (match) return { section: g.section || 'Workspace', label: item.label }
      }
    }
    return { section: 'Workspace', label: 'Dashboard' }
  }, [location.pathname])

  const initials = useMemo(
    () =>
      (activeUser?.name || 'FD')
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase(),
    [activeUser]
  )

  const SidebarContent = () => (
    <div className="flex h-full flex-col border-r border-brand-border bg-brand-surface text-brand-text shadow-xs">
      {/* Official FDS Brand Header */}
      <div className="flex items-center justify-between border-b border-brand-border px-4 py-3">
        <Link
          to="/erp/dashboard"
          className="flex min-w-0 items-center justify-center rounded-md py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
          onClick={() => setMobileOpen(false)}
          aria-label="FDS — Fredna Dental Systems Dashboard"
        >
          <BrandLogo size="md" className="max-w-[140px]" />
        </Link>
        <button
          className="rounded-md p-1 text-brand-text-secondary hover:bg-brand-bg hover:text-brand-text lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Subtle brand accent bar */}
      <div className="fds-accent-bar h-[2px] w-full shrink-0" />

      {/* Navigation */}
      <nav className="flex-1 space-y-3.5 overflow-y-auto px-3 py-3">
        {visibleNavGroups.map((group, idx) => (
          <div key={group.section || `root-${idx}`} className="space-y-0.5">
            {group.section && (
              <div className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-widest text-brand-text-secondary">
                {group.section}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              const isActive =
                item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors',
                    isActive
                      ? 'bg-brand-blue text-white shadow-xs'
                      : 'text-brand-text hover:bg-brand-blue-light hover:text-brand-blue'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-white' : 'text-brand-text-secondary group-hover:text-brand-blue'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                  {item.module === 'downloads' && state.downloads.length > 0 && (
                    <span
                      className={cn(
                        'ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                        isActive ? 'bg-white/20 text-white' : 'bg-brand-blue-tint text-brand-blue'
                      )}
                    >
                      {state.downloads.length}
                    </span>
                  )}
                  {item.module === 'importFeeds' && state.importFeeds.length > 0 && (
                    <span
                      className={cn(
                        'ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                        isActive ? 'bg-white/20 text-white' : 'bg-brand-blue-tint text-brand-blue'
                      )}
                    >
                      {state.importFeeds.length}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Status */}
      <div className="space-y-2 border-t border-brand-border bg-brand-bg/60 p-3">
        <div className="flex items-center justify-between px-1 text-[11px] text-brand-text-secondary">
          <span className="font-medium">
            FY {state.companySettings.financialYearStart.slice(0, 4)}–{state.companySettings.financialYearEnd.slice(2, 4)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-brand-green-border bg-brand-green-light px-2 py-0.5 text-[10px] font-semibold text-brand-green-dark">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-green" />
            LIVE
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-brand-bg print:block print:min-h-0 print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-60 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 z-30 w-60">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-60">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-brand-border bg-brand-surface px-4 shadow-2xs">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-brand-text-secondary hover:bg-brand-bg hover:text-brand-blue lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link to="/erp/dashboard" className="shrink-0 lg:hidden" aria-label="FDS Home">
              <BrandLogo size="xs" />
            </Link>

            <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-brand-green-border bg-brand-green-light px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-brand-green-dark sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-green" />
              LIVE SUPABASE
            </span>

            <div className="hidden items-center gap-1 whitespace-nowrap text-xs text-brand-text-secondary xl:flex">
              <span>{activeBreadcrumb.section}</span>
              <ChevronRight className="h-3.5 w-3.5 text-brand-text-secondary/70" />
              <span className="font-semibold text-brand-blue">{activeBreadcrumb.label}</span>
            </div>

            {/* Global Search */}
            <div className="relative hidden w-64 md:block lg:w-80">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-text-secondary" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search products, orders, invoices, guides..."
                className="h-9 w-full rounded-md border border-brand-border bg-brand-bg pl-9 pr-3 text-xs text-brand-text placeholder:text-brand-text-secondary/80 focus:border-brand-blue focus:bg-brand-surface focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
              />
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 z-50 max-h-80 overflow-y-auto rounded-lg border border-brand-border bg-brand-surface p-1.5 shadow-lg">
                  {searchResults.map((hit, idx) => (
                    <button
                      key={`${hit.route}-${idx}`}
                      type="button"
                      onMouseDown={() => {
                        navigate(hit.route)
                        setSearchQuery('')
                      }}
                      className="flex w-full items-start justify-between rounded-md px-2.5 py-2 text-left hover:bg-brand-blue-light/60"
                    >
                      <div>
                        <div className="text-xs font-semibold text-brand-text">{hit.title}</div>
                        <div className="text-[11px] text-brand-text-secondary">{hit.subtitle}</div>
                      </div>
                      <Badge variant="blue">{hit.type}</Badge>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o)
                  setUserMenuOpen(false)
                }}
                className="relative rounded-md p-2 text-brand-text-secondary hover:bg-brand-blue-light hover:text-brand-blue"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-11 z-50 w-80 rounded-lg border border-brand-border bg-brand-surface shadow-xl">
                  <div className="flex items-center justify-between border-b border-brand-border px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-brand-text">Alerts & Notifications</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-brand-blue hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-brand-border/70 overflow-y-auto">
                    {state.notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id)
                          setNotifOpen(false)
                          navigate(n.route || '/')
                        }}
                        className={cn(
                          'block w-full px-3.5 py-2.5 text-left hover:bg-brand-bg',
                          !n.read && 'bg-brand-blue-light/50'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-brand-text">{n.title}</span>
                          <span className="text-[10px] text-brand-text-secondary">{n.timestamp}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-brand-text-secondary">{n.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Authenticated User Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((o) => !o)
                  setNotifOpen(false)
                }}
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-brand-border bg-brand-surface px-2.5 py-1 transition-colors hover:border-brand-blue-border hover:bg-brand-bg"
                title="Account menu"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-blue text-[11px] font-semibold text-white">
                  {initials}
                </div>
                <div className="hidden text-left leading-tight sm:block">
                  <div className="text-xs font-semibold text-brand-text">{activeUser?.name}</div>
                  <div className="text-[10px] text-brand-text-secondary">{activeRole?.name}</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-brand-text-secondary" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-11 z-50 w-72 rounded-lg border border-brand-border bg-brand-surface p-1.5 shadow-xl">
                  <div className="border-b border-brand-border px-2.5 py-2">
                    <div className="text-xs font-semibold text-brand-text">{activeUser?.name}</div>
                    <div className="text-[11px] text-brand-text-secondary">{activeUser?.email}</div>
                    <div className="mt-1">
                      <Badge variant="blue">{activeRole?.name}</Badge>
                    </div>
                  </div>
                  <div className="pt-1">
                    {can('userManagement', 'view') && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false)
                          navigate('/admin/permissions')
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-brand-text hover:bg-brand-blue-light hover:text-brand-blue"
                      >
                        <Activity className="h-3.5 w-3.5" /> Audit Trail & Permissions
                      </button>
                    )}
                    {can('settings', 'view') && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false)
                          navigate('/admin/settings')
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-brand-text hover:bg-brand-blue-light hover:text-brand-blue"
                      >
                        <Settings className="h-3.5 w-3.5" /> System Settings
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        setUserMenuOpen(false)
                        await logout()
                        navigate('/erp/login', { replace: true })
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>
      <BulkProgressOverlay progress={bulkProgress} />
    </div>
  )
}
