import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRightCircle, Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateLineItem } from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import type { LineItemBase, Quotation } from '@/types/erp'

export function QuotationsPage() {
  const { state, createQuotation, convertQuotationToOrder } = useERP()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [quoteDate, setQuoteDate] = useState(toISODate())
  const [validUntil, setValidUntil] = useState(addDaysISO(toISODate(), 30))
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const p = state.products[0]
    const c = state.customers[0]
    return p && c
      ? [calculateLineItem({ id: 'Q-1', product: p, qty: 10 }, state.companySettings.stateCode, c.stateCode)]
      : []
  })

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const selectedCustomer = customerMap.get(customerId)

  const handleSave = () => {
    if (!customerId || items.length === 0) return
    createQuotation({
      customerId,
      quoteDate,
      validUntil,
      salesperson: selectedCustomer?.salesperson || 'Rohan Deshpande',
      items,
    })
    setOpen(false)
  }

  const columns: ColumnDef<Quotation>[] = [
    { key: 'num', header: 'Quote #', render: (q) => <span className="font-mono font-semibold text-navy-900">{q.quoteNumber}</span> },
    { key: 'date', header: 'Date', render: (q) => formatDate(q.quoteDate) },
    { key: 'valid', header: 'Valid Until', render: (q) => formatDate(q.validUntil) },
    { key: 'cust', header: 'Customer', render: (q) => customerMap.get(q.customerId)?.name || q.customerId },
    { key: 'amt', header: 'Total', align: 'right', render: (q) => <span className="font-semibold">{formatINR(q.grandTotal)}</span> },
    { key: 'status', header: 'Status', render: (q) => <StatusBadge status={q.status} /> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      render: (q) =>
        q.status !== 'Converted' ? (
          <Button
            size="sm"
            variant="accent"
            onClick={() => {
              const ord = convertQuotationToOrder(q.id)
              if (ord) navigate(`/sales/orders?order=${ord.id}`)
            }}
          >
            <ArrowRightCircle className="h-3.5 w-3.5" /> Convert to Order
          </Button>
        ) : (
          <span className="text-[11px] text-emerald-700 font-medium">Converted</span>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales Quotations"
        subtitle="Create dental rate quotes for clinics & hospitals and convert approved quotes to orders"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New Quotation
          </Button>
        }
      />

      <DataTable data={state.quotations} columns={columns} keyExtractor={(q) => q.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Create Sales Quotation</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Customer</label>
                <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Quote Date</label>
                <Input type="date" value={quoteDate} onChange={(e) => setQuoteDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Valid Until</label>
                <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </div>
            </div>
            <LineItemsEditor
              products={state.products}
              items={items}
              onChange={setItems}
              companyStateCode={state.companySettings.stateCode}
              partyStateCode={selectedCustomer?.stateCode || '27'}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="accent" onClick={handleSave}>Save Quotation</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
