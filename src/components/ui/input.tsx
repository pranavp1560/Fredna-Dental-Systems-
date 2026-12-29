import * as React from 'react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, maxLength, ...props }, ref) => {
    const resolvedMaxLength =
      maxLength !== undefined
        ? maxLength
        : type === 'password'
          ? 128
          : type === 'email'
            ? 254
            : type === 'search'
              ? 150
              : !type || type === 'text'
                ? 250
                : undefined
    return (
      <input
        type={type}
        maxLength={resolvedMaxLength}
        className={cn(
          'flex h-9 w-full rounded-md border border-brand-border-strong bg-brand-surface px-3 py-1.5 text-sm text-brand-text shadow-2xs transition-colors placeholder:text-brand-text-secondary/75 focus-visible:border-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/20 disabled:cursor-not-allowed disabled:bg-brand-bg disabled:opacity-60',
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      className={cn(
        'flex h-9 w-full rounded-md border border-brand-border-strong bg-brand-surface px-2.5 py-1.5 text-sm text-brand-text shadow-2xs transition-colors focus-visible:border-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/20 disabled:cursor-not-allowed disabled:bg-brand-bg',
        className
      )}
      ref={ref}
      {...props}
    >
      {children}
    </select>
  )
)
Select.displayName = 'Select'

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, maxLength = 1000, ...props }, ref) => (
  <textarea
    maxLength={maxLength}
    className={cn(
      'flex min-h-[72px] w-full rounded-md border border-brand-border-strong bg-brand-surface px-3 py-2 text-sm text-brand-text shadow-2xs transition-colors placeholder:text-brand-text-secondary/75 focus-visible:border-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/20',
      className
    )}
    ref={ref}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

export function CharCounter({ value, maxLength }: { value: string | undefined; maxLength: number }) {
  const len = (value || '').length
  const nearLimit = len >= Math.floor(maxLength * 0.9)
  return (
    <div className={cn('text-right text-[10px] tabular-nums', nearLimit ? 'text-amber-600 font-medium' : 'text-slate-400')}>
      {len}/{maxLength}
    </div>
  )
}
