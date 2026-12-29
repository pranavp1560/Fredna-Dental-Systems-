import React, { useCallback, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const DEFAULT_PAGE_SIZE_OPTIONS = [12, 25, 50, 100, 200]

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
  emptyMessage?: string
  onRowClick?: (row: T) => void
  compact?: boolean
  selectable?: boolean
  selectedKeys?: Set<string>
  onSelectionChange?: (nextSelected: Set<string>) => void
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  pageSize = 12,
  emptyMessage = 'No matching records found.',
  onRowClick,
  compact = false,
  selectable = false,
  selectedKeys,
  onSelectionChange,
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
    <div className="w-full overflow-hidden rounded-lg border border-brand-border bg-brand-surface shadow-card">
      <div className="overflow-x-auto">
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

      {sortedData.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border bg-brand-bg/80 px-3.5 py-2 text-xs text-brand-text-secondary no-print">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Showing {(safePage - 1) * currentPageSize + 1}–{Math.min(safePage * currentPageSize, sortedData.length)} of{' '}
              <strong className="text-brand-text">{sortedData.length}</strong> records
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px]">
              <span>Rows:</span>
              <select
                value={currentPageSize}
                onChange={(e) => {
                  setCurrentPageSize(Number(e.target.value))
                  setPage(1)
                }}
                aria-label="Rows per page"
                className="rounded border border-brand-border-strong bg-white px-1.5 py-0.5 text-[11px] font-medium text-brand-text"
              >
                {pageSizeOptions.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <span className="px-2 font-medium text-brand-text">
              Page {safePage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
