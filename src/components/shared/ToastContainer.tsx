import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { cn } from '@/lib/utils'

export function ToastContainer() {
  const { toasts, dismissToast } = useERP()

  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex max-w-sm flex-col gap-2 no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'flex items-start gap-2.5 rounded-lg border bg-brand-surface p-3 shadow-lg',
            t.type === 'success' && 'border-brand-green-border',
            t.type === 'error' && 'border-red-200',
            t.type === 'warning' && 'border-amber-200',
            t.type === 'info' && 'border-brand-blue-border'
          )}
        >
          {t.type === 'success' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />}
          {t.type === 'error' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
          {t.type === 'warning' && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
          {t.type === 'info' && <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />}
          <div className="flex-1 text-xs">
            <div className="font-semibold text-brand-text">{t.title}</div>
            {t.description && <div className="mt-0.5 text-brand-text-secondary">{t.description}</div>}
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            className="rounded p-0.5 text-brand-text-secondary hover:bg-brand-bg hover:text-brand-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
