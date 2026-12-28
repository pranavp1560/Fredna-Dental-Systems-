import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, MapPin, Phone, Plus, Search, Users } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getCustomerOutstanding } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function SalesmanCustomersPage() {
  const { state, activeUser, getScopedSalesmanCustomers } = useERP()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  const assignedCustomers = getScopedSalesmanCustomers()
  const canViewBal = Boolean(activeUser?.canViewOutstanding ?? true)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return assignedCustomers
    return assignedCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    )
  }, [assignedCustomers, search])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">My Assigned Customers</h1>
          <p className="text-xs text-slate-500">{assignedCustomers.length} dental clinics & dealers assigned to you</p>
        </div>
        <Badge variant="blue">{filtered.length}</Badge>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name, code, city, or phone..."
          className="h-11 rounded-xl bg-white pl-9 text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          No assigned customers match your search.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const stats = canViewBal
              ? getCustomerOutstanding(c, state.salesInvoices, state.creditNotes, state.receipts)
              : null
            return (
              <div
                key={c.id}
                onClick={() => navigate(`/salesman/customers/${c.id}`)}
                className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-blue-300 active:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-blue-600">{c.code}</span>
                      <Badge variant="slate" className="text-[10px]">
                        {c.type}
                      </Badge>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-slate-900">{c.name}</h3>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                </div>

                <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {c.contactPerson} • {c.phone}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-2">{c.billingAddress}</span>
                  </div>
                </div>

                <div
                  className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  {stats ? (
                    <div className="text-xs">
                      <span className="text-slate-500">Outstanding: </span>
                      <strong className={stats.outstanding > 0 ? 'text-red-600' : 'text-emerald-700'}>
                        {formatINR(stats.outstanding)}
                      </strong>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">Assigned Account</span>
                  )}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg text-xs"
                      onClick={() => navigate(`/salesman/customers/${c.id}`)}
                    >
                      Details
                    </Button>
                    <Button
                      size="sm"
                      className="h-8 rounded-lg bg-blue-600 text-xs hover:bg-blue-700"
                      onClick={() => navigate(`/salesman/new-order?customer=${c.id}`)}
                    >
                      <Plus className="h-3.5 w-3.5" /> Order
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
