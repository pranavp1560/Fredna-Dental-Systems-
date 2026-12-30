import React, { useState } from 'react'
import { Calendar, ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type DatePresetKey =
  | ''
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisFY'
  | 'lastFY'

export interface FilterChipOption {
  value: string
  label: string
  count?: number
}

export interface FilterChipGroup {
  label: string
  value: string
  onChange: (nextValue: string) => void
  options: FilterChipOption[]
  allValue?: string
}

export const DATE_PRESET_OPTIONS: Array<{ key: Exclude<DatePresetKey, ''>; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7d' },
  { key: 'thisMonth', label: 'This Month' },
  { key: 'lastMonth', label: 'Last Month' },
  { key: 'thisFY', label: 'This FY' },
  { key: 'lastFY', label: 'Last FY' },
]

function formatLocalISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function getDatePresetRange(preset: DatePresetKey): { from: string; to: string } {
  if (!preset) return { from: '', to: '' }
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  if (preset === 'today') {
    const s = formatLocalISO(today)
    return { from: s, to: s }
  }
  if (preset === 'yesterday') {
    const y = new Date(today)
    y.setDate(y.getDate() - 1)
    const s = formatLocalISO(y)
    return { from: s, to: s }
  }
  if (preset === 'last7') {
    const start = new Date(today)
    start.setDate(start.getDate() - 6)
    return { from: formatLocalISO(start), to: formatLocalISO(today) }
  }
  if (preset === 'thisMonth') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    return { from: formatLocalISO(start), to: formatLocalISO(end) }
  }
  if (preset === 'lastMonth') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    const end = new Date(today.getFullYear(), today.getMonth(), 0)
    return { from: formatLocalISO(start), to: formatLocalISO(end) }
  }
  // Indian Financial Year: 1 April – 31 March
  const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1
  if (preset === 'thisFY') {
    return {
      from: `${fyStartYear}-04-01`,
      to: `${fyStartYear + 1}-03-31`,
    }
  }
  // lastFY
  return {
    from: `${fyStartYear - 1}-04-01`,
    to: `${fyStartYear}-03-31`,
  }
}

interface OperationsFilterBarProps {
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  groups: FilterChipGroup[]
  dateFilter?: {
    preset: DatePresetKey
    fromDate: string
    toDate: string
    onPresetChange: (preset: DatePresetKey, range: { from: string; to: string }) => void
    onFromDateChange: (val: string) => void
    onToDateChange: (val: string) => void
  }
  advancedFilters?: React.ReactNode
  advancedActiveCount?: number
  onResetAll: () => void
  hasActiveFilters: boolean
}

export function OperationsFilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  groups,
  dateFilter,
  advancedFilters,
  advancedActiveCount = 0,
  onResetAll,
  hasActiveFilters,
}: OperationsFilterBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  const hasDrawerContent = Boolean(advancedFilters || dateFilter)
  const dateCustomActive =
    Boolean(dateFilter) &&
    !dateFilter!.preset &&
    (Boolean(dateFilter!.fromDate) || Boolean(dateFilter!.toDate))
  const totalDrawerBadge = advancedActiveCount + (dateCustomActive ? 1 : 0)

  return (
    <div className="no-print overflow-hidden rounded-xl border border-brand-border bg-brand-surface shadow-card">
      {/* Row 1: Search & Filter Controls */}
      <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-text-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-9 w-full rounded-lg border border-brand-border-strong bg-brand-bg/60 pl-9 pr-8 text-xs text-brand-text placeholder:text-brand-text-secondary/80 transition-colors focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-brand-text-secondary hover:bg-brand-surface-subtle hover:text-brand-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetAll}
              className="h-9 gap-1.5 text-xs text-brand-text-secondary hover:text-brand-text"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
          {hasDrawerContent && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors',
                drawerOpen || totalDrawerBadge > 0
                  ? 'border-brand-blue-border bg-brand-blue-light text-brand-blue'
                  : 'border-brand-border-strong bg-white text-brand-text hover:bg-brand-bg'
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {totalDrawerBadge > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-blue px-1 text-[10px] font-bold text-white">
                  {totalDrawerBadge}
                </span>
              )}
              <ChevronDown
                className={cn('h-3.5 w-3.5 transition-transform', drawerOpen && 'rotate-180')}
              />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Quick Filter Chip Strip (FDS branded, compact horizontal scroll on narrow screens) */}
      <div className="overflow-x-auto border-t border-brand-blue-border/70 bg-brand-blue-light/65 px-3.5 py-2">
        <div className="flex min-w-max items-center gap-3">
          {groups.map((group, gIdx) => {
            const allVal = group.allValue ?? 'ALL'
            return (
              <React.Fragment key={group.label}>
                {gIdx > 0 && <span className="h-4 w-px shrink-0 bg-brand-blue-border" />}
                <div className="flex items-center gap-1.5">
                  <span className="mr-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-blue-dark/75">
                    {group.label}
                  </span>
                  {group.options.map((opt) => {
                    const active = group.value === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => group.onChange(active ? allVal : opt.value)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all',
                          active
                            ? 'bg-brand-blue text-white shadow-sm'
                            : 'bg-white/80 text-brand-text hover:bg-white hover:text-brand-blue'
                        )}
                      >
                        <span>{opt.label}</span>
                        {typeof opt.count === 'number' && (
                          <span
                            className={cn(
                              'rounded-full px-1.5 text-[10px] font-semibold tabular-nums',
                              active
                                ? 'bg-white/25 text-white'
                                : 'bg-brand-bg text-brand-text-secondary'
                            )}
                          >
                            {opt.count}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </React.Fragment>
            )
          })}

          {dateFilter && (
            <>
              {groups.length > 0 && <span className="h-4 w-px shrink-0 bg-brand-blue-border" />}
              <div className="flex items-center gap-1.5">
                <span className="mr-0.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-blue-dark/75">
                  <Calendar className="h-3 w-3" />
                  Date
                </span>
                {DATE_PRESET_OPTIONS.map((opt) => {
                  const active = dateFilter.preset === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        const next: DatePresetKey = active ? '' : opt.key
                        dateFilter.onPresetChange(next, getDatePresetRange(next))
                      }}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px] font-medium transition-all',
                        active
                          ? 'bg-brand-blue text-white shadow-sm'
                          : 'bg-white/80 text-brand-text hover:bg-white hover:text-brand-blue'
                      )}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Row 3: Expandable Advanced Filters Drawer */}
      {drawerOpen && hasDrawerContent && (
        <div className="grid grid-cols-1 gap-3 border-t border-brand-border bg-brand-bg/50 px-3.5 py-3 sm:grid-cols-12">
          {advancedFilters}
          {dateFilter && (
            <>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-brand-text-secondary">
                  From Date
                </label>
                <Input
                  type="date"
                  value={dateFilter.fromDate}
                  onChange={(e) => dateFilter.onFromDateChange(e.target.value)}
                  className="h-8 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-brand-text-secondary">
                  To Date
                </label>
                <Input
                  type="date"
                  value={dateFilter.toDate}
                  onChange={(e) => dateFilter.onToDateChange(e.target.value)}
                  className="h-8 bg-white text-xs"
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
