import * as React from 'react'
import { Button } from './Button'
import { cn } from '@/lib/cn'

interface StickyFormActionsProps {
  onCancel?: () => void
  isSubmitting?: boolean
  saveLabel?: string
  cancelLabel?: string
  hasChanges?: boolean
  className?: string
}

export function StickyFormActions({
  onCancel,
  isSubmitting,
  saveLabel = 'Save Changes',
  cancelLabel = 'Cancel',
  hasChanges,
  className,
}: StickyFormActionsProps) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-10 -mx-6 -mb-6 mt-6 flex items-center justify-between border-t border-border bg-card/95 p-4 px-6 backdrop-blur-xs rounded-b-card shadow-float',
        className
      )}
    >
      <div className="text-xs text-secondary">
        {hasChanges ? (
          <span className="font-semibold text-amber-600">● You have unsaved changes</span>
        ) : (
          <span>All changes saved</span>
        )}
      </div>

      <div className="flex items-center gap-3">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {cancelLabel}
          </Button>
        )}
        <Button type="submit" variant="primary" isLoading={isSubmitting}>
          {saveLabel}
        </Button>
      </div>
    </div>
  )
}

