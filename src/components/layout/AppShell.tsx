import React, { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  FileCode2,
  FileText,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tag,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatINR } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface NavItem {
  label: string
  path: string
  icon: React.ComponentType<{ className?: string }>
}

interface NavGroup {
  section: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    section: 'Operations',
    items: [
      { label: 'Dashboard', path: '/', icon: LayoutDashboard },
      { label: 'Products & Stock', path: '/products', icon: Boxes },
      { label: 'Orders & Sales', path: '/orders', icon: ShoppingCart },
      { label: 'Invoice & Billing', path: '/invoices', icon: FileText },
      { label: 'Customers & Payments', path: '/customers', icon: Users },
    ],
  },
  {
    section: 'Reports & Tally',
    items: [
      { label: 'Business Reports', path: '/reports', icon: BarChart3 },
      { label: 'Tally Report', path: '/tally-report', icon: FileCode2 },
    ],
  },
  {
    section: 'Administration',
    items: [
      { label: 'User Roles', path: '/admin/users', icon: UserCog },
      { label: 'Role Management', path: '/admin/roles', icon: ShieldCheck },
      { label: 'Channel Pricing', path: '/admin/channel-pricing', icon: Tag },
      { label: 'Settings', path: '/admin/settings', icon: Settings },
    ],
  },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, markNotificationRead, markAllNotificationsRead, resetDemoData } = useERP()
  const location = useLocation()
  const navigate = useNavigate()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const unreadCount = state.notifications.filter((n) => !n.read).length

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (q.length < 2) return []
    const hits: Array<{ type: string; title: string; subtitle: string; route: string }> = []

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

    state.users
      .filter((u) => u.name.toLowerCase().includes(q) || u.role.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((u) =>
        hits.push({
          type: 'User',
          title: u.name,
          subtitle: `${u.role} • ${u.department}`,
          route: '/admin/users',
        })
      )

    NAV_GROUPS.forEach((g) =>
      g.items.forEach((item) => {
        if (item.label.toLowerCase().includes(q) || g.section.toLowerCase().includes(q)) {
          hits.push({
            type: 'Page',
            title: item.label,
            subtitle: `${g.section} module`,
            route: item.path,
          })
        }
      })
    )

    return hits.slice(0, 10)
  }, [searchQuery, state.products, state.customers, state.salesInvoices, state.salesOrders, state.users])

  const activeBreadcrumb = useMemo(() => {
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        const match = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
        if (match) return { section: g.section, label: item.label }
      }
    }
    return { section: 'Operations', label: 'Dashboard' }
  }, [location.pathname])

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-950 text-slate-200">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white shadow-sm">
            FD
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold tracking-wider text-white">FREDNA DENTAL</div>
            <div className="text-[10px] text-blue-300">Systems ERP Demo</div>
          </div>
        </Link>
        <button className="text-slate-400 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)}>
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Divided Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.section} className="space-y-1">
            <div className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400/90">
              {group.section}
            </div>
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
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors',
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Demo Control */}
      <div className="border-t border-white/10 p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
          <span>FY 2026–27</span>
          <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
            LOCAL DEMO
          </span>
        </div>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-slate-50 print:block print:min-h-0 print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block no-print">
        <div className="fixed inset-y-0 left-0 z-30 w-60">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-60">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 shadow-2xs no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-800">
              DEMO ENVIRONMENT
            </span>

            <div className="hidden xl:flex items-center gap-1 text-xs text-slate-500 whitespace-nowrap">
              <span>{activeBreadcrumb.section}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-800">{activeBreadcrumb.label}</span>
            </div>

            {/* Global Search */}
            <div className="relative hidden md:block w-72 lg:w-96">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search dental products, customers, orders, invoices..."
                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 z-50 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                  {searchResults.map((hit, idx) => (
                    <button
                      key={`${hit.route}-${idx}`}
                      type="button"
                      onMouseDown={() => {
                        navigate(hit.route)
                        setSearchQuery('')
                      }}
                      className="flex w-full items-start justify-between rounded-md px-2.5 py-2 text-left hover:bg-slate-50"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{hit.title}</div>
                        <div className="text-[11px] text-slate-500">{hit.subtitle}</div>
                      </div>
                      <Badge variant="blue">{hit.type}</Badge>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100"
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
                <div className="absolute right-0 top-11 z-50 w-80 rounded-lg border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-slate-900">Alerts & Notifications</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {state.notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id)
                          setNotifOpen(false)
                          const target =
                            n.route?.includes('batches')
                              ? '/products?tab=expiry'
                              : n.route?.includes('stock')
                                ? '/products?tab=low'
                                : n.route?.includes('receivables')
                                  ? '/customers'
                                  : '/'
                          navigate(target)
                        }}
                        className={cn(
                          'block w-full px-3.5 py-2.5 text-left hover:bg-slate-50',
                          !n.read && 'bg-blue-50/40'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                          <span className="text-[10px] text-slate-400">{n.timestamp}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">{n.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/admin/settings"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 hover:border-blue-300 hover:bg-slate-50 transition-colors"
              title="Open System & Company Settings"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
                FD
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-semibold text-slate-800">Fredna Admin</div>
                <div className="text-[10px] text-slate-500">System Settings</div>
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>

      {/* Reset Demo Confirmation */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Demo Data?</DialogTitle>
            <DialogDescription>
              Restores all 43 FDS products (13,257 units), orders, invoices, customer payments, batches, and accounting reports to their initial demo values.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                resetDemoData()
                setResetOpen(false)
              }}
            >
              Confirm Reset
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
