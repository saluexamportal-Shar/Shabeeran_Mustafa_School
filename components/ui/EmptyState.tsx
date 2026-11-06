import * as React from 'react'
import { FolderOpen } from 'lucide-react'
import { cn } from '@/lib/cn'

interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ComponentType<{ className?: string }>
  title: string
  description?: string
  action?: React.ReactNode
}

export function EmptyState({
  icon: Icon = FolderOpen,
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center rounded-card border border-dashed border-border bg-card/50',
        className
      )}
      {...props}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-slate-100 text-muted mb-3">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="font-heading text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="text-sm text-secondary mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

