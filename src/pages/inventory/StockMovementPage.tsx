import React, { useMemo, useState } from 'react'
import { Download, Plus, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { StockLedgerEntry } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'

export function StockMovementPage() {
  const { state, can, createStockAdjustment, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [productFilter, setProductFilter] = useState('ALL')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [adjOpen, setAdjOpen] = useState(false)

  const [adjProductId, setAdjProductId] = useState(state.products[0]?.id || '')
  const [adjType, setAdjType] = useState<'Increase' | 'Decrease'>('Increase')
  const [adjQty, setAdjQty] = useState(5)
  const [adjReason, setAdjReason] = useState('Physical cycle count reconciliation')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])
  const uniqueTypes = useMemo(
    () => Array.from(new Set(state.stockLedger.map((e) => e.type))),
    [state.stockLedger]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.stockLedger.filter((entry) => {
      if (productFilter !== 'ALL' && entry.productId !== productFilter) return false
      if (typeFilter !== 'ALL' && entry.type !== typeFilter) return false
      if (fromDate && entry.date < fromDate) return false
      if (toDate && entry.date > toDate) return false
      if (!q) return true
      const p = productMap.get(entry.productId)
      return (
        entry.referenceNumber.toLowerCase().includes(q) ||
        (entry.remarks?.toLowerCase().includes(q) ?? false) ||
        (p?.name.toLowerCase().includes(q) ?? false) ||
        (p?.sku.toLowerCase().includes(q) ?? false)
      )
    })
  }, [state.stockLedger, productFilter, typeFilter, fromDate, toDate, search, productMap])

  const handleSaveAdj = (e: React.FormEvent) => {
    e.preventDefault()
    if (!adjProductId || adjQty <= 0) return
    createStockAdjustment({
      date: toISODate(),
      productId: adjProductId,
      warehouseId: productMap.get(adjProductId)?.defaultWarehouseId || 'WH-MUM',
      adjustmentType: adjType,
      quantity: adjQty,
      reason: adjReason,
    })
    setAdjOpen(false)
  }

  const handleExport = () => {
    const rows = filtered.map((r) => {
      const p = productMap.get(r.productId)
      return {
        Date: r.date,
        'Product Name': p?.name || r.productId,
        SKU: p?.sku || '-',
        'Transaction Type': r.type,
        'Reference Doc #': r.referenceNumber,
        'Stock In': r.qtyIn,
        'Stock Out': r.qtyOut,
        'Previous Stock': r.previousStock ?? Math.max(0, r.runningBalance - r.qtyIn + r.qtyOut),
        'Updated Stock': r.updatedStock ?? r.runningBalance,
        Remarks: r.remarks || '',
      }
    })
    const fname = `fds-stock-movement-${toISODate()}`
    exportToExcel(rows, fname, 'StockMovement')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Stock Movement',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify(rows),
    })
    notify('Exported', `Downloaded ${rows.length} stock movement rows.`)
  }

  const columns: ColumnDef<StockLedgerEntry>[] = [
    {
      key: 'date',
      header: 'Transaction Date',
      sortValue: (r) => r.date,
      render: (r) => formatDate(r.date),
    },
    {
      key: 'prod',
      header: 'Product Name & SKU',
      render: (r) => {
        const p = productMap.get(r.productId)
        return (
          <div>
            <div className="font-medium text-slate-900">{p?.name || r.productId}</div>
            <div className="text-[11px] font-mono text-slate-500">{p?.sku || '-'}</div>
          </div>
        )
      },
    },
    { key: 'type', header: 'Transaction Type', render: (r) => <StatusBadge status={r.type} /> },
    {
      key: 'ref',
      header: 'Ref Doc #',
      sortValue: (r) => r.referenceNumber,
      render: (r) => <span className="font-mono font-semibold text-navy-900">{r.referenceNumber}</span>,
    },
    {
      key: 'in',
      header: 'Stock In',
      align: 'right',
      render: (r) => (r.qtyIn > 0 ? <span className="font-semibold text-emerald-700">+{r.qtyIn}</span> : '-'),
    },
    {
      key: 'out',
      header: 'Stock Out',
      align: 'right',
      render: (r) => (r.qtyOut > 0 ? <span className="font-semibold text-red-600">-{r.qtyOut}</span> : '-'),
    },
    {
      key: 'prev',
      header: 'Previous Stock',
      align: 'right',
      render: (r) => (
        <span className="text-slate-600">
          {r.previousStock ?? Math.max(0, r.runningBalance - r.qtyIn + r.qtyOut)}
        </span>
      ),
    },
    {
      key: 'upd',
      header: 'Updated Stock',
      align: 'right',
      render: (r) => <span className="font-bold text-slate-900">{r.updatedStock ?? r.runningBalance}</span>,
    },
    {
      key: 'rem',
      header: 'Remarks',
      render: (r) => <span className="text-[11px] text-slate-500">{r.remarks || '-'}</span>,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stock Movement Ledger"
        subtitle="Centralized movement audit trail from purchases, sales invoices, credit/debit note returns, and manual adjustments"
        actions={
          <>
            {can('stockMovement', 'special') && (
              <Button variant="outline" size="sm" onClick={() => setAdjOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Adjust Stock
              </Button>
            )}
            {can('stockMovement', 'export') && (
              <Button variant="accent" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> Export Excel
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-12">
        <div className="relative sm:col-span-3">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref #, SKU, remarks..."
            className="pl-8"
          />
        </div>
        <div className="sm:col-span-3">
          <Select value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
            <option value="ALL">All Products</option>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="ALL">All Types</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(r) => r.id} pageSize={15} />

      <Dialog open={adjOpen} onOpenChange={setAdjOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Manual Stock Adjustment</DialogTitle>
            <DialogDescription>Adjust stock balance and record a Stock Movement entry.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAdj} className="space-y-3 text-xs">
            <div>
              <label className="font-medium text-slate-700">Product</label>
              <Select value={adjProductId} onChange={(e) => setAdjProductId(e.target.value)}>
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Current: {p.currentStock})
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-slate-700">Adjustment Type</label>
                <Select value={adjType} onChange={(e) => setAdjType(e.target.value as 'Increase' | 'Decrease')}>
                  <option value="Increase">Increase (+)</option>
                  <option value="Decrease">Decrease (-)</option>
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Quantity</label>
                <Input type="number" min={1} value={adjQty} onChange={(e) => setAdjQty(Number(e.target.value))} />
              </div>
            </div>
            <div>
              <label className="font-medium text-slate-700">Reason / Remarks</label>
              <Input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => setAdjOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Apply Adjustment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
