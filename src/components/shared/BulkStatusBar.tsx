import React, { useState } from 'react'
import { CheckSquare, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'

export interface BulkStatusOption {
  value: string
  label: string
  disabled?: boolean
}

interface BulkStatusBarProps {
  selectedCount: number
  totalCount?: number
  itemLabel: string
  statusOptions: BulkStatusOption[]
  onApplyStatus: (status: string) => void | Promise<void>
  onClearSelection: () => void
  onSelectAllFiltered?: () => void
  busy?: boolean
  extraActions?: React.ReactNode
}

export function BulkStatusBar({
  selectedCount,
  totalCount,
  itemLabel,
  statusOptions,
  onApplyStatus,
  onClearSelection,
  onSelectAllFiltered,
  busy = false,
  extraActions,
}: BulkStatusBarProps) {
  const [targetStatus, setTargetStatus] = useState('')

  if (selectedCount <= 0) return null

  const handleApply = async () => {
    if (!targetStatus) return
    await onApplyStatus(targetStatus)
    setTargetStatus('')
  }

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-t-lg border-b border-brand-blue/25 bg-brand-blue-light/70 px-3.5 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-brand-blue">
          <CheckSquare className="h-3.5 w-3.5" />
          <span>
            {selectedCount} {itemLabel} selected
          </span>
        </span>
        {onSelectAllFiltered && typeof totalCount === 'number' && totalCount > selectedCount && (
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className="rounded-md border border-brand-blue/30 bg-white px-2 py-0.5 text-[11px] font-semibold text-brand-blue transition-colors hover:bg-brand-blue hover:text-white"
          >
            Select all {totalCount} {itemLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onClearSelection}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-brand-text-secondary transition-colors hover:bg-white/80 hover:text-brand-text"
        >
          <X className="h-3 w-3" /> Clear
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-brand-text-secondary">Change status:</span>
          <Select
            value={targetStatus}
            onChange={(e) => setTargetStatus(e.target.value)}
            disabled={busy}
            aria-label="Select bulk status"
            className="h-8 w-40 bg-white text-xs"
          >
            <option value="">Select status...</option>
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            variant="accent"
            disabled={!targetStatus || busy}
            onClick={handleApply}
            className="h-8"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Apply
          </Button>
        </div>
      </div>
    </div>
  )
}
