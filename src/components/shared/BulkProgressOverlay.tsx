import React from 'react'
import { Loader2 } from 'lucide-react'

export interface BulkProgressState {
  title: string
  subtitle?: string
  done: number
  total: number
  updated?: number
  skipped?: number
  failed?: number
}

interface BulkProgressOverlayProps {
  progress: BulkProgressState | null
}

export function BulkProgressOverlay({ progress }: BulkProgressOverlayProps) {
  if (!progress) return null

  const pct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0

  return (
    <div
      className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-md rounded-xl border border-brand-border bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-blue-light text-brand-blue">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-brand-text">{progress.title}</h3>
            {progress.subtitle && (
              <p className="mt-0.5 text-xs text-brand-text-secondary">{progress.subtitle}</p>
            )}
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-brand-text">
            <span>
              {progress.total > 0 ? `${progress.done} of ${progress.total}` : 'Processing...'}
            </span>
            {progress.total > 0 && <span className="tabular-nums text-brand-blue">{pct}%</span>}
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-brand-surface-subtle">
            <div
              className={
                progress.total > 0
                  ? 'h-full rounded-full bg-brand-blue transition-all duration-150 ease-out'
                  : 'h-full w-1/2 animate-pulse rounded-full bg-brand-blue'
              }
              style={progress.total > 0 ? { width: `${pct}%` } : undefined}
            />
          </div>
        </div>

        {(typeof progress.updated === 'number' ||
          typeof progress.skipped === 'number' ||
          typeof progress.failed === 'number') && (
          <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-medium">
            {typeof progress.updated === 'number' && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 tabular-nums">
                Updated: {progress.updated}
              </span>
            )}
            {typeof progress.skipped === 'number' && progress.skipped > 0 && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 tabular-nums">
                Skipped: {progress.skipped}
              </span>
            )}
            {typeof progress.failed === 'number' && progress.failed > 0 && (
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-red-700 tabular-nums">
                Failed: {progress.failed}
              </span>
            )}
          </div>
        )}

        <p className="mt-4 text-[11px] text-brand-text-secondary">
          Please keep this tab open until the operation completes.
        </p>
      </div>
    </div>
  )
}
