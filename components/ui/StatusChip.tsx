'use client'

import * as React from 'react'
import {
  CheckCircle2,
  Clock,
  XCircle,
  UserCheck,
  AlertCircle,
  AlertTriangle,
  Lock,
  Archive,
  MinusCircle,
  Check,
} from 'lucide-react'
import { cn } from '@/lib/cn'

export type StatusType =
  | 'present'
  | 'absent'
  | 'late'
  | 'leave'
  | 'on leave'
  | 'paid'
  | 'partial'
  | 'unpaid'
  | 'active'
  | 'inactive'
  | 'archived'
  | 'locked'
  | string

interface StatusConfig {
  label: string
  icon: React.ComponentType<{ className?: string }>
  badgeClasses: string
  iconClasses: string
}

const statusConfigs: Record<string, StatusConfig> = {
  present: {
    label: 'Present',
    icon: CheckCircle2,
    badgeClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    iconClasses: 'text-emerald-600',
  },
  late: {
    label: 'Late',
    icon: Clock,
    badgeClasses: 'bg-amber-50 text-amber-700 border-amber-200/80',
    iconClasses: 'text-amber-600',
  },
  absent: {
    label: 'Absent',
    icon: XCircle,
    badgeClasses: 'bg-rose-50 text-rose-700 border-rose-200/80',
    iconClasses: 'text-rose-600',
  },
  leave: {
    label: 'On Leave',
    icon: UserCheck,
    badgeClasses: 'bg-sky-50 text-sky-700 border-sky-200/80',
    iconClasses: 'text-sky-600',
  },
  'on leave': {
    label: 'On Leave',
    icon: UserCheck,
    badgeClasses: 'bg-sky-50 text-sky-700 border-sky-200/80',
    iconClasses: 'text-sky-600',
  },
  paid: {
    label: 'Paid',
    icon: Check,
    badgeClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    iconClasses: 'text-emerald-600',
  },
  partial: {
    label: 'Partial',
    icon: AlertCircle,
    badgeClasses: 'bg-amber-50 text-amber-700 border-amber-200/80',
    iconClasses: 'text-amber-600',
  },
  unpaid: {
    label: 'Unpaid',
    icon: AlertTriangle,
    badgeClasses: 'bg-rose-50 text-rose-700 border-rose-200/80',
    iconClasses: 'text-rose-600',
  },
  active: {
    label: 'Active',
    icon: CheckCircle2,
    badgeClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    iconClasses: 'text-emerald-600',
  },
  inactive: {
    label: 'Inactive',
    icon: MinusCircle,
    badgeClasses: 'bg-muted/30 text-secondary border-border',
    iconClasses: 'text-secondary',
  },
  archived: {
    label: 'Archived',
    icon: Archive,
    badgeClasses: 'bg-muted/30 text-secondary border-border',
    iconClasses: 'text-secondary',
  },
  locked: {
    label: 'Locked',
    icon: Lock,
    badgeClasses: 'bg-rose-50 text-rose-700 border-rose-200/80',
    iconClasses: 'text-rose-600',
  },
}

export interface StatusChipProps {
  status: StatusType
  label?: string
  size?: 'sm' | 'md'
  showIcon?: boolean
  className?: string
}

export function StatusChip({
  status,
  label,
  size = 'md',
  showIcon = true,
  className,
}: StatusChipProps) {
  const normalizedKey = (status || '').toLowerCase().trim()
  const config = statusConfigs[normalizedKey] || {
    label: status,
    icon: MinusCircle,
    badgeClasses: 'bg-muted/30 text-secondary border-border',
    iconClasses: 'text-secondary',
  }

  const Icon = config.icon
  const displayLabel = label ?? config.label

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-semibold rounded-full border shadow-2xs select-none transition-colors',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs',
        config.badgeClasses,
        className
      )}
    >
      {showIcon && (
        <Icon
          className={cn(
            'shrink-0',
            size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5',
            config.iconClasses
          )}
        />
      )}
      <span className="leading-none">{displayLabel}</span>
    </span>
  )
}

