import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface FormPageLayoutProps {
  sectionLabel: string
  backLabel: string
  backPath: string
  title: string
  subtitle?: string
  children: React.ReactNode
  onSubmit: (e: React.FormEvent) => void
  onSaveDraft?: () => void
  submitLabel?: string
  draftLabel?: string
  submitDisabled?: boolean
}

export function FormPageLayout({
  sectionLabel,
  backLabel,
  backPath,
  title,
  subtitle,
  children,
  onSubmit,
  onSaveDraft,
  submitLabel = 'Save Record',
  draftLabel = 'Save as Draft',
  submitDisabled = false,
}: FormPageLayoutProps) {
  const navigate = useNavigate()

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-brand-text-secondary">
        <button
          type="button"
          onClick={() => navigate(backPath)}
          className="inline-flex items-center gap-1 font-medium text-brand-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
        </button>
        <span>/</span>
        <span>{sectionLabel}</span>
        <span>/</span>
        <span className="font-semibold text-brand-text">{title}</span>
      </div>

      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => navigate(backPath)}>
            <ArrowLeft className="h-4 w-4" /> Back to {backLabel}
          </Button>
        }
      />

      <form onSubmit={onSubmit} className="space-y-5">
        {children}

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white/95 px-4 py-3 shadow-md backdrop-blur">
          <Button type="button" variant="outline" onClick={() => navigate(backPath)}>
            Cancel
          </Button>
          <div className="flex flex-wrap gap-2">
            {onSaveDraft && (
              <Button type="button" variant="outline" onClick={onSaveDraft} disabled={submitDisabled}>
                {draftLabel}
              </Button>
            )}
            <Button type="submit" disabled={submitDisabled}>
              {submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}

export function FormSectionCard({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader className="border-b border-slate-100 pb-3">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pt-4">{children}</CardContent>
    </Card>
  )
}

export function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <label className="block text-xs font-medium text-slate-700">
      {label}
      {required && <span className="ml-0.5 text-red-600">*</span>}
    </label>
  )
}
