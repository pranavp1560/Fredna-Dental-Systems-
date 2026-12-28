import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ClipboardList, Home, PlusCircle, User, Users } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { cn } from '@/lib/utils'
import { BrandLogo } from '@/components/shared/BrandLogo'

const NAV_ITEMS = [
  { label: 'Home', path: '/salesman/dashboard', icon: Home },
  { label: 'Customers', path: '/salesman/customers', icon: Users },
  { label: 'New Order', path: '/salesman/new-order', icon: PlusCircle, highlight: true },
  { label: 'Orders', path: '/salesman/orders', icon: ClipboardList },
  { label: 'Profile', path: '/salesman/profile', icon: User },
]

export function SalesmanShell({ children }: { children: React.ReactNode }) {
  const { activeUser } = useERP()
  const location = useLocation()

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text">
      {/* Top Mobile App Bar */}
      <header className="sticky top-0 z-30 border-b border-brand-border bg-brand-surface/95 shadow-2xs backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link to="/salesman/dashboard" className="flex items-center gap-2.5" aria-label="FDS Salesman Portal">
            <BrandLogo size="sm" />
            <div className="hidden border-l border-brand-border pl-2.5 leading-tight sm:block">
              <div className="text-[11px] font-semibold text-brand-blue">Salesman Portal</div>
            </div>
          </Link>

          <Link
            to="/salesman/profile"
            className="flex items-center gap-2 rounded-full border border-brand-border bg-brand-bg px-2.5 py-1 text-right transition-colors hover:border-brand-blue-border"
          >
            <div className="leading-tight">
              <div className="text-[11px] font-semibold text-brand-text">{activeUser?.name}</div>
              <div className="font-mono text-[10px] text-brand-blue">{activeUser?.employeeId || 'SALES'}</div>
            </div>
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-blue text-[11px] font-bold text-white">
              {(activeUser?.name || 'S')
                .split(' ')
                .map((p) => p[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
          </Link>
        </div>
        <div className="fds-accent-bar h-[2px] w-full" />
      </header>

      {/* Mobile-First Main Viewport (Centered on Desktop) */}
      <main className="mx-auto max-w-2xl px-3.5 pb-24 pt-4 sm:px-5">{children}</main>

      {/* Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-border bg-brand-surface/95 shadow-[0_-4px_16px_rgba(38,55,70,0.06)] backdrop-blur">
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 items-center px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active =
              item.path === '/salesman/dashboard'
                ? location.pathname === '/salesman/dashboard'
                : location.pathname.startsWith(item.path)

            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors',
                  active ? 'font-semibold text-brand-blue' : 'text-brand-text-secondary hover:text-brand-text'
                )}
              >
                {item.highlight ? (
                  <div
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
                      active ? 'bg-brand-blue text-white shadow-sm' : 'bg-brand-blue-light text-brand-blue'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                ) : (
                  <Icon className={cn('h-5 w-5', active && 'stroke-[2.3]')} />
                )}
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
