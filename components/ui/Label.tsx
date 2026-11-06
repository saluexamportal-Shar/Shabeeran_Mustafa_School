import * as React from 'react'
import { cn } from '@/lib/cn'

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean
}

export function Label({ className, required, children, ...props }: LabelProps) {
  return (
    <label
      className={cn(
        'block text-sm font-medium text-foreground mb-1.5 select-none leading-none',
        className
      )}
      {...props}
    >
      {children}
      {required && <span className="ml-1 text-danger font-bold">*</span>}
    </label>
  )
}

