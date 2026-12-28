import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-brand-blue text-white hover:bg-brand-blue-hover shadow-xs',
        accent: 'bg-brand-blue-dark text-white hover:bg-brand-blue-darker shadow-xs',
        destructive: 'bg-red-600 text-white hover:bg-red-700 shadow-xs',
        success: 'bg-brand-green-action text-white hover:bg-brand-green-action-hover shadow-xs',
        outline: 'border border-brand-border-strong bg-brand-surface text-brand-text hover:bg-brand-bg hover:border-brand-blue-border',
        secondary: 'bg-brand-green-light text-brand-green-dark border border-brand-green-border hover:bg-brand-green-tint',
        ghost: 'text-brand-text-secondary hover:bg-brand-blue-light hover:text-brand-blue',
        link: 'text-brand-blue underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-3.5 py-2',
        sm: 'h-8 rounded-md px-2.5 text-xs',
        lg: 'h-10 rounded-md px-5',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  }
)
Button.displayName = 'Button'
