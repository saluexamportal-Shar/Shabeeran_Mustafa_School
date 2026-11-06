import * as React from 'react'
import { cn } from '@/lib/cn'

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ComponentType<{ className?: string }>
  label: string
  size?: 'sm' | 'md' | 'lg'
  variant?: 'ghost' | 'secondary' | 'outline'
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon: Icon, label, size = 'md', variant = 'ghost', className, ...props }, ref) => {
    return (
      <button
        ref={ref}
        aria-label={label}
        title={label}
        className={cn(
          'inline-flex items-center justify-center rounded-[10px] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:pointer-events-none disabled:opacity-50 active:scale-95',
          {
            'h-8 w-8 text-xs': size === 'sm',
            'h-10 w-10 text-sm': size === 'md',
            'h-12 w-12 text-base': size === 'lg',
            'text-secondary hover:bg-slate-100 hover:text-foreground': variant === 'ghost',
            'bg-slate-100 text-secondary hover:bg-slate-200 hover:text-foreground border border-border':
              variant === 'secondary',
            'border border-border bg-card text-foreground hover:bg-slate-50':
              variant === 'outline',
          },
          className
        )}
        {...props}
      >
        <Icon className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      </button>
    )
  }
)

IconButton.displayName = 'IconButton'

