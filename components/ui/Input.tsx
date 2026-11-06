import * as React from 'react'
import { cn } from '@/lib/cn'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string
  leadingIcon?: React.ComponentType<{ className?: string }>
  trailingIcon?: React.ComponentType<{ className?: string }>
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', error, leadingIcon: LeadingIcon, trailingIcon: TrailingIcon, disabled, ...props }, ref) => {
    return (
      <div className="relative w-full">
        {LeadingIcon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted">
            <LeadingIcon className="h-4 w-4" />
          </div>
        )}

        <input
          type={type}
          ref={ref}
          disabled={disabled}
          className={cn(
            'flex h-[44px] w-full rounded-[10px] border border-input bg-card px-3.5 py-2 text-sm text-foreground transition-all duration-150 placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50',
            LeadingIcon && 'pl-10',
            TrailingIcon && 'pr-10',
            error && 'border-danger focus-visible:border-danger focus-visible:ring-danger/20',
            className
          )}
          {...props}
        />

        {TrailingIcon && (
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-muted">
            <TrailingIcon className="h-4 w-4" />
          </div>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'

