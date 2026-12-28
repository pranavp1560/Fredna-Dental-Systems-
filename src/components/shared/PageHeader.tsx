import React from 'react'
import { Badge } from '@/components/ui/badge'

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-brand-blue">{title}</h1>
        {subtitle && <p className="mt-0.5 text-xs text-brand-text-secondary">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase()
  if (
    s === 'paid' ||
    s === 'completed' ||
    s === 'approved' ||
    s === 'good stock' ||
    s === 'optimal' ||
    s === 'active' ||
    s === 'received' ||
    s === 'converted' ||
    s === 'adjusted' ||
    s === 'resalable' ||
    s === 'goods return' ||
    s === 'purchase' ||
    s === 'credit note return' ||
    s === 'purchase receipt' ||
    s === 'sales return' ||
    s === 'valid' ||
    s === 'payment received'
  ) {
    return <Badge variant="green">{status}</Badge>
  }
  if (
    s === 'overdue' ||
    s === 'expired' ||
    s === 'out of stock' ||
    s === 'critical low' ||
    s === 'cancelled' ||
    s === 'reversed' ||
    s === 'damaged' ||
    s === 'debit note return' ||
    s === 'purchase reversal' ||
    s === 'sales invoice' ||
    s === 'sales dispatch' ||
    s === 'failed' ||
    s === 'invalid' ||
    s === 'duplicate'
  ) {
    return <Badge variant="red">{status}</Badge>
  }
  if (
    s.includes('expiring') ||
    s === 'partially paid' ||
    s === 'partial receipt' ||
    s === 'low stock' ||
    s === 'unpaid' ||
    s === 'pending' ||
    s === 'processing' ||
    s === 'completed with errors' ||
    s === 'purchase edit' ||
    s === 'stock adjustment'
  ) {
    return <Badge variant="orange">{status}</Badge>
  }
  if (
    s === 'confirmed' ||
    s === 'dispatched' ||
    s === 'invoiced' ||
    s === 'sent' ||
    s === 'accepted' ||
    s === 'financial adjustment' ||
    s === 'credit note' ||
    s === 'opening balance'
  ) {
    return <Badge variant="blue">{status}</Badge>
  }
  return <Badge variant="slate">{status}</Badge>
}
