import React, { useCallback, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200]

export interface ColumnDef<T> {
  key: string
  header: string
  align?: 'left' | 'right' | 'center'
  sortValue?: (row: T) => string | number
  render: (row: T) => React.ReactNode
  className?: string
}

interface DataTableProps<T> {
  data: T[]
  columns: ColumnDef<T>[]
  keyExtractor: (row: T) => string
  pageSize?: number
  itemLabel?: string
  emptyMessage?: string
  onRowClick?: (row: T) => void
  compact?: boolean
  selectable?: boolean
  selectedKeys?: Set<string>
  onSelectionChange?: (nextSelected: Set<string>) => void
  bulkBar?: React.ReactNode
  showFooterAlways?: boolean
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  pageSize = 12,
  itemLabel = 'record(s)',
  emptyMessage = 'No matching records found.',
  onRowClick,
  compact = false,
  selectable = false,
  selectedKeys,
  onSelectionChange,
  bulkBar,
  showFooterAlways = true,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [currentPageSize, setCurrentPageSize] = useState(pageSize)

  const pageSizeOptions = useMemo(() => {
    const set = new Set<number>(DEFAULT_PAGE_SIZE_OPTIONS)
    set.add(pageSize)
    return Array.from(set).sort((a, b) => a - b)
  }, [pageSize])

  const sortedData = useMemo(() => {
    if (!sortKey) return data
    const col = columns.find((c) => c.key === sortKey)
    if (!col?.sortValue) return data
    const getVal = col.sortValue
    return [...data].sort((a, b) => {
      const va = getVal(a)
      const vb = getVal(b)
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va))
    })
  }, [data, columns, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(sortedData.length / currentPageSize))
  const safePage = Math.min(page, totalPages)
  const pagedData = useMemo(
    () => sortedData.slice((safePage - 1) * currentPageSize, safePage * currentPageSize),
    [sortedData, safePage, currentPageSize]
  )

  const allPageSelected = useMemo(
    () =>
      selectable &&
      pagedData.length > 0 &&
      pagedData.every((row) => selectedKeys?.has(keyExtractor(row))),
    [selectable, pagedData, selectedKeys, keyExtractor]
  )

  const toggleAllOnPage = useCallback(() => {
    if (!onSelectionChange) return
    const next = new Set(selectedKeys || [])
    if (allPageSelected) {
      pagedData.forEach((r) => next.delete(keyExtractor(r)))
    } else {
      pagedData.forEach((r) => next.add(keyExtractor(r)))
    }
    onSelectionChange(next)
  }, [onSelectionChange, selectedKeys, allPageSelected, pagedData, keyExtractor])

  const toggleRow = useCallback(
    (key: string) => {
      if (!onSelectionChange) return
      const next = new Set(selectedKeys || [])
      if (next.has(key)) next.delete(key)
      else next.add(key)
      onSelectionChange(next)
    },
    [onSelectionChange, selectedKeys]
  )

  const handleSort = useCallback(
    (key: string, sortable: boolean) => {
      if (!sortable) return
      if (sortKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      } else {
        setSortKey(key)
        setSortDir('asc')
      }
      setPage(1)
    },
    [sortKey]
  )

  return (
    <div className="w-full rounded-lg border border-brand-border bg-brand-surface shadow-card">
      {bulkBar}
      <div className={cn('overflow-x-auto', !(selectedKeys && selectedKeys.size > 0 && bulkBar) && 'rounded-t-lg')}>
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-brand-border bg-brand-bg text-brand-text-secondary">
              {selectable && (
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={Boolean(allPageSelected)}
                    onChange={toggleAllOnPage}
                    aria-label="Select all rows on page"
                    className="rounded border-brand-border-strong text-brand-blue"
                  />
                </th>
              )}
              {columns.map((col) => {
                const sortable = Boolean(col.sortValue)
                return (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key, sortable)}
                    className={cn(
                      'whitespace-nowrap font-semibold uppercase tracking-wider text-[11px]',
                      compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      sortable && 'cursor-pointer select-none hover:bg-brand-blue-light/60 hover:text-brand-blue',
                      col.className
                    )}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.header}
                      {sortable &&
                        (sortKey === col.key ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-brand-blue" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-brand-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 text-brand-text-secondary/70" />
                        ))}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border/70">
            {pagedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="px-4 py-10 text-center text-sm text-brand-text-secondary">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pagedData.map((row) => {
                const rowKey = keyExtractor(row)
                const isSelected = Boolean(selectedKeys?.has(rowKey))
                return (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    'transition-colors hover:bg-brand-blue-light/55',
                    isSelected && 'bg-brand-blue-light/85',
                    onRowClick && 'cursor-pointer'
                  )}
                >
                  {selectable && (
                    <td
                      className="w-10 px-3 py-2.5 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(rowKey)}
                        aria-label="Select row"
                        className="rounded border-brand-border-strong text-brand-blue"
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'align-middle text-brand-text',
                        compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5',
                        col.align === 'right' && 'text-right tabular-nums',
                        col.align === 'center' && 'text-center',
                        col.className
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              )})
            )}
          </tbody>
        </table>
      </div>

      {(showFooterAlways || sortedData.length > pageSize) && (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-b-lg border-t border-brand-border bg-white px-4 py-2.5 text-xs text-brand-text-secondary shadow-[0_-2px_8px_rgba(15,23,42,0.06)] no-print">
          <span>
            Showing {pagedData.length} of {sortedData.length} {itemLabel}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
                aria-label="First page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-brand-border bg-white text-brand-text transition-colors hover:bg-brand-bg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-brand-border bg-white text-brand-text transition-colors hover:bg-brand-bg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="px-1.5 text-xs font-medium text-brand-text-secondary">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-brand-border bg-white text-brand-text transition-colors hover:bg-brand-bg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                aria-label="Last page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-brand-border bg-white text-brand-text transition-colors hover:bg-brand-bg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-brand-text-secondary">
              <span>Show</span>
              <select
                value={currentPageSize}
                onChange={(e) => {
                  setCurrentPageSize(Number(e.target.value))
                  setPage(1)
                }}
                aria-label="Rows per page"
                className="h-7 rounded-md border border-brand-border bg-white px-2 text-xs font-medium text-brand-text focus:border-brand-blue focus:outline-none"
              >
                {pageSizeOptions.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
              <span>per page</span>
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
