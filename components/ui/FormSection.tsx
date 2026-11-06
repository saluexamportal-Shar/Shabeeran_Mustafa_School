import * as React from 'react'
import { cn } from '@/lib/cn'

interface FormSectionProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string
  description?: string
}

export function FormSection({ title, description, children, className, ...props }: FormSectionProps) {
  return (
    <div className={cn('space-y-4 py-3', className)} {...props}>
      <div className="border-b border-border pb-2">
        <h4 className="font-heading text-sm font-bold text-foreground uppercase tracking-wide">
          {title}
        </h4>
        {description && <p className="text-xs text-secondary mt-0.5">{description}</p>}
      </div>
      <div className="pt-1">{children}</div>
    </div>
  )
}

