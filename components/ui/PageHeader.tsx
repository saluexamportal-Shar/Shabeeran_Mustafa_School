import * as React from 'react'
import { cn } from '@/lib/cn'

interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string
  description?: string
  icon?: React.ComponentType<{ className?: string }>
  actions?: React.ReactNode
  breadcrumbs?: React.ReactNode
}

export function PageHeader({
  title,
  description,
  icon: Icon,
  actions,
  breadcrumbs,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card p-6 rounded-card border border-border shadow-card mb-6',
        className
      )}
      {...props}
    >
      <div className="space-y-1">
        {breadcrumbs && <div className="mb-2 text-xs text-muted">{breadcrumbs}</div>}
        <div className="flex items-center gap-3">
          {Icon && (
            <div className="p-2.5 bg-primary-tint text-primary rounded-[10px] shrink-0">
              <Icon className="w-6 h-6" />
            </div>
          )}
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              {title}
            </h1>
            {description && <p className="text-sm text-secondary">{description}</p>}
          </div>
        </div>
      </div>

      {actions && <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>}
    </div>
  )
}

