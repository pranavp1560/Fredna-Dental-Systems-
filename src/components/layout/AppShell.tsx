import React, { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  ChevronRight,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { buildCompanyBranches } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'

interface NavChild {
  label: string
  path: string
}

interface NavGroup {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  path?: string
  children?: NavChild[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    path: '/',
  },
  {
    id: 'sales',
    label: 'Sales & Orders',
    icon: ShoppingCart,
    children: [
      { label: 'Sales Orders', path: '/sales/orders' },
      { label: 'Quotations', path: '/sales/quotations' },
      { label: 'Delivery / Dispatch', path: '/sales/dispatch' },
      { label: 'Sales Invoices', path: '/sales/invoices' },
      { label: 'Sales Returns', path: '/sales/returns' },
      { label: 'Credit Notes', path: '/sales/credit-notes' },
    ],
  },
  {
    id: 'purchase',
    label: 'Purchase',
    icon: ShoppingBag,
    children: [
      { label: 'Suppliers', path: '/purchase/suppliers' },
      { label: 'Purchase Orders', path: '/purchase/orders' },
      { label: 'Goods Receipt', path: '/purchase/grn' },
      { label: 'Purchase Invoices', path: '/purchase/invoices' },
      { label: 'Purchase Returns', path: '/purchase/returns' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Boxes,
    children: [
      { label: 'Product Master', path: '/inventory/products' },
      { label: 'Stock Overview', path: '/inventory/stock' },
      { label: 'Batch & Expiry', path: '/inventory/batches' },
      { label: 'Stock Ledger', path: '/inventory/ledger' },
      { label: 'Stock Adjustment', path: '/inventory/adjustments' },
      { label: 'Stock Transfer', path: '/inventory/transfers' },
    ],
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: Wallet,
    children: [
      { label: 'Customer Ledger', path: '/accounts/customer-ledger' },
      { label: 'Supplier Ledger', path: '/accounts/supplier-ledger' },
      { label: 'Receipt Entry', path: '/accounts/receipts' },
      { label: 'Payment Entry', path: '/accounts/payments' },
      { label: 'Outstanding Receivables', path: '/accounts/receivables' },
      { label: 'Outstanding Payables', path: '/accounts/payables' },
      { label: 'Cash & Bank', path: '/accounts/cash-bank' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    children: [
      { label: 'Sales Reports', path: '/reports/sales' },
      { label: 'Purchase Reports', path: '/reports/purchase' },
      { label: 'Stock Reports', path: '/reports/stock' },
      { label: 'Profit & Loss', path: '/reports/profit-loss' },
      { label: 'Trial Balance', path: '/reports/trial-balance' },
      { label: 'Balance Sheet', path: '/reports/balance-sheet' },
      { label: 'GST Reports', path: '/reports/gst' },
      { label: 'Tally Export', path: '/reports/tally-export' },
    ],
  },
  {
    id: 'masters',
    label: 'Masters',
    icon: Database,
    children: [
      { label: 'Customers', path: '/masters/customers' },
      { label: 'Suppliers', path: '/masters/suppliers' },
      { label: 'Products & Categories', path: '/masters/categories' },
      { label: 'Price Lists', path: '/masters/price-lists' },
      { label: 'Tax & HSN', path: '/masters/tax-hsn' },
      { label: 'Warehouses', path: '/masters/warehouses' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    children: [
      { label: 'Company Profile', path: '/settings/company' },
      { label: 'Invoice Configuration', path: '/settings/invoice' },
      { label: 'Users & Permissions', path: '/settings/users' },
      { label: 'Financial Year', path: '/settings/financial-year' },
    ],
  },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, updateCompanySettings, markNotificationRead, markAllNotificationsRead } = useERP()
  const location = useLocation()
  const navigate = useNavigate()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  // Auto-expand active module group
  const activeGroupId = useMemo(() => {
    const found = NAV_GROUPS.find(
      (g) => g.children?.some((c) => location.pathname === c.path || location.pathname.startsWith(c.path + '/'))
    )
    return found?.id || 'sales'
  }, [location.pathname])

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    sales: true,
    inventory: true,
    accounts: true,
    reports: true,
    purchase: false,
    masters: false,
    settings: false,
  })

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const branches = buildCompanyBranches(state.companySettings)
  const unreadCount = state.notifications.filter((n) => !n.read).length

  // Global search across Products, Customers, Sales Orders, Invoices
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
          route: `/inventory/products/${p.id}`,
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
          route: `/masters/customers/${c.id}`,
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
          route: `/sales/invoices?view=${i.id}`,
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
          route: `/sales/orders?order=${o.id}`,
        })
      )

    return hits.slice(0, 10)
  }, [searchQuery, state.products, state.customers, state.salesInvoices, state.salesOrders])

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-950 text-slate-200">
      {/* Brand Block */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 font-bold text-white shadow-sm">
            FD
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold tracking-wider text-white">FREDNA DENTAL SYSTEMS</div>
            <div className="text-[10px] text-blue-300">Dental Business Management ERP</div>
          </div>
        </Link>
        <button className="lg:hidden text-slate-400 hover:text-white" onClick={() => setMobileOpen(false)}>
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {NAV_GROUPS.map((group) => {
          const Icon = group.icon
          if (group.path) {
            const isActive = location.pathname === group.path
            return (
              <Link
                key={group.id}
                to={group.path}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{group.label}</span>
              </Link>
            )
          }

          const isOpen = openGroups[group.id] ?? activeGroupId === group.id
          const hasActiveChild = group.children?.some(
            (c) => location.pathname === c.path || location.pathname.startsWith(c.path + '/')
          )

          return (
            <div key={group.id} className="pt-0.5">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-3 py-2 text-xs font-medium transition-colors',
                  hasActiveChild ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0 text-blue-300" />
                  <span>{group.label}</span>
                </span>
                {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
              </button>

              {isOpen && group.children && (
                <div className="ml-4 mt-0.5 space-y-0.5 border-l border-white/15 pl-2.5">
                  {group.children.map((child) => {
                    const active =
                      location.pathname === child.path || location.pathname.startsWith(child.path + '/')
                    return (
                      <Link
                        key={child.path}
                        to={child.path}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'block rounded-md px-2.5 py-1.5 text-[11.5px] transition-colors',
                          active
                            ? 'bg-blue-600 font-medium text-white'
                            : 'text-slate-400 hover:bg-white/5 hover:text-white'
                        )}
                      >
                        {child.label}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* Footer Demo Note */}
      <div className="border-t border-white/10 p-3 text-[11px] text-slate-400">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-200">FY 2026–27</span>
          <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
            LOCAL DEMO
          </span>
        </div>
        <div className="mt-1 text-[10px] text-slate-400">
          Simulated ERP data stored in browser localStorage.
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block no-print">
        <div className="fixed inset-y-0 left-0 z-30 w-64">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 shadow-2xs no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-800">
              DEMO ENVIRONMENT
            </span>

            {/* Global Search */}
            <div className="relative hidden md:block w-72 lg:w-96">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search SKUs, dental products, customers, invoices..."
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

          {/* Right Controls: Branch Selector, Notifications, Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Company / Branch Selector */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">
              <Building2 className="h-3.5 w-3.5 text-navy-700" />
              <select
                value={state.companySettings.activeBranchId}
                onChange={(e) => {
                  const chosen = branches.find((b) => b.id === e.target.value)
                  if (chosen) {
                    updateCompanySettings({ activeBranchId: chosen.id, branchName: chosen.name })
                  }
                }}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Tally Export Shortcut */}
            <Link
              to="/reports/tally-export"
              className="hidden xl:inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Tally Reports
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o)
                  setProfileOpen(false)
                }}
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
                    <span className="text-xs font-semibold text-slate-900">ERP Alerts & Notifications</span>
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
                          if (n.route) navigate(n.route)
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

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o)
                  setNotifOpen(false)
                }}
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 hover:bg-slate-50"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
                  RS
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <div className="text-xs font-semibold text-slate-800">Rajiv Sharma</div>
                  <div className="text-[10px] text-slate-500">Managing Director</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 z-50 w-56 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl text-xs">
                  <div className="border-b border-slate-100 px-2.5 py-2">
                    <div className="font-semibold text-slate-900">Rajiv Sharma (Demo)</div>
                    <div className="text-[11px] text-slate-500">rajiv.sharma@frednadental.demo</div>
                  </div>
                  <Link
                    to="/settings/company"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-md px-2.5 py-2 text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5" /> Company & Reset Demo
                  </Link>
                  <Link
                    to="/settings/users"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-md px-2.5 py-2 text-slate-700 hover:bg-slate-50"
                  >
                    <UserCheck className="h-3.5 w-3.5" /> Users & Permissions
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>
    </div>
  )
}
