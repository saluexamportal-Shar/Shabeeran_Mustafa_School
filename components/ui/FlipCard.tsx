'use client'

import * as React from 'react'
import { RotateCcw } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface FlipCardProps {
  front: React.ReactNode
  back: React.ReactNode
  className?: string
  innerClassName?: string
  aspectRatio?: string // e.g. 'aspect-[85.6/53.98]' for CR80 card or min-h
  flipHint?: string
  backFlipHint?: string
  isFlipped?: boolean
  onFlipChange?: (flipped: boolean) => void
  disabled?: boolean
  ariaLabel?: string
}

export function FlipCard({
  front,
  back,
  className,
  innerClassName,
  aspectRatio,
  flipHint = 'Click to flip',
  backFlipHint = 'Click to see front',
  isFlipped: controlledFlipped,
  onFlipChange,
  disabled = false,
  ariaLabel = 'Interactive flip card',
}: FlipCardProps) {
  const [uncontrolledFlipped, setUncontrolledFlipped] = React.useState(false)
  const isControlled = controlledFlipped !== undefined
  const flipped = isControlled ? controlledFlipped : uncontrolledFlipped

  const toggleFlip = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (disabled) return
    e?.stopPropagation()
    const next = !flipped
    if (!isControlled) {
      setUncontrolledFlipped(next)
    }
    onFlipChange?.(next)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      toggleFlip(e)
    }
  }

  return (
    <div
      className={cn(
        'group relative select-none [perspective:1000px] outline-none',
        !disabled && 'cursor-pointer focus-visible:ring-2 focus-visible:ring-primary rounded-card',
        aspectRatio,
        className
      )}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={flipped}
      aria-label={ariaLabel}
      onClick={toggleFlip}
      onKeyDown={handleKeyDown}
    >
      {/* 3D Transform Flipper */}
      <div
        className={cn(
          'relative w-full h-full transition-transform duration-500 [transform-style:preserve-3d]',
          flipped && '[transform:rotateY(180deg)]',
          innerClassName
        )}
      >
        {/* Front Face */}
        <div
          className={cn(
            'w-full h-full [backface-visibility:hidden] [-webkit-backface-visibility:hidden]',
            flipped && 'pointer-events-none'
          )}
        >
          {front}

          {/* Flip Hint on Front */}
          {flipHint && !disabled && (
            <div className="absolute bottom-2.5 right-2.5 z-10 opacity-70 group-hover:opacity-100 transition-opacity">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/60 backdrop-blur-xs text-xs font-medium text-white shadow-2xs">
                <RotateCcw className="w-2.5 h-2.5" />
                {flipHint}
              </span>
            </div>
          )}
        </div>

        {/* Back Face */}
        <div
          className={cn(
            'absolute inset-0 w-full h-full [transform:rotateY(180deg)] [backface-visibility:hidden] [-webkit-backface-visibility:hidden]',
            !flipped && 'pointer-events-none'
          )}
        >
          {back}

          {/* Flip Hint on Back */}
          {backFlipHint && !disabled && (
            <div className="absolute bottom-2.5 right-2.5 z-10 opacity-70 group-hover:opacity-100 transition-opacity">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/60 backdrop-blur-xs text-xs font-medium text-white shadow-2xs">
                <RotateCcw className="w-2.5 h-2.5" />
                {backFlipHint}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

