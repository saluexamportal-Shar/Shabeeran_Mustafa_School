import * as React from 'react'
import { cn } from '@/lib/cn'

export interface PhoneFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string
  onChange: (value: string) => void
  error?: string
}

export const PhoneField = React.forwardRef<HTMLInputElement, PhoneFieldProps>(
  ({ className, value, onChange, error, disabled, placeholder = '300 1234567', ...props }, ref) => {
    // Normalizes input to keep raw or formatted digits
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value
      onChange(raw)
    }

    return (
      <div className="relative flex w-full rounded-[10px] border border-input bg-card shadow-xs transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        <div className="flex items-center gap-1.5 border-r border-border bg-slate-50 px-3 text-xs font-semibold text-secondary select-none rounded-l-[9px]">
          <span>🇵🇰</span>
          <span>+92</span>
        </div>
        <input
          ref={ref}
          type="tel"
          inputMode="tel"
          value={value}
          onChange={handleChange}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(
            'flex h-[44px] w-full bg-transparent px-3.5 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
            error && 'text-danger',
            className
          )}
          {...props}
        />
      </div>
    )
  }
)

PhoneField.displayName = 'PhoneField'

