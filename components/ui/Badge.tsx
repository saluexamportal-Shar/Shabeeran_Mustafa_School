import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/cn'

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-chip px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default:
          'border border-primary-tint bg-primary-tint text-primary font-medium',
        secondary:
          'border border-border bg-slate-100 text-secondary',
        success:
          'border border-success-tint bg-success-tint text-success-foreground font-medium',
        warning:
          'border border-warning-tint bg-warning-tint text-warning-foreground font-medium',
        danger:
          'border border-danger-tint bg-danger-tint text-danger-foreground font-medium',
        info:
          'border border-info-tint bg-info-tint text-info-foreground font-medium',
        outline:
          'border border-border text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean
}

export function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', {
            'bg-primary': variant === 'default',
            'bg-secondary': variant === 'secondary',
            'bg-success': variant === 'success',
            'bg-warning': variant === 'warning',
            'bg-danger': variant === 'danger',
            'bg-info': variant === 'info',
            'bg-foreground': variant === 'outline',
          })}
        />
      )}
      {children}
    </div>
  )
}

