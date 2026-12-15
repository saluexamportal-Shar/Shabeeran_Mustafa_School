'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  Minus,
  GraduationCap,
  Users,
  UserCheck,
  CalendarCheck,
  QrCode,
  CheckCircle2,
  Clock,
  XCircle,
  DollarSign,
  CreditCard,
  BookOpen,
  Calendar,
  MessageSquare,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { Skeleton } from './Skeleton'
import { FlipCard } from './FlipCard'

const ICON_MAP = {
  students: GraduationCap,
  families: Users,
  staff: UserCheck,
  calendar: CalendarCheck,
  qr: QrCode,
  check: CheckCircle2,
  clock: Clock,
  absent: XCircle,
  leave: UserCheck,
  dollar: DollarSign,
  card: CreditCard,
  users: Users,
  book: BookOpen,
  timetable: Calendar,
  trend: TrendingUp,
  message: MessageSquare,
} as const

export type KpiIconName = keyof typeof ICON_MAP

export type KpiAccent =
  | 'primary'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'indigo'
  | 'neutral'

export interface KpiCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon?: React.ComponentType<{ className?: string }>
  iconName?: KpiIconName
  accent?: KpiAccent
  trend?: {
    value: string | number
    label?: string
    direction?: 'up' | 'down' | 'neutral'
  }
  progress?: number // 0 - 100
  href?: string
  badge?: string
  isLoading?: boolean
  className?: string
  prefix?: string
  suffix?: string
  flipBack?: React.ReactNode
}

const accentMap: Record<
  KpiAccent,
  {
    gradient: string
    border: string
    badgeBg: string
    badgeText: string
    text: string
    ringStroke: string
  }
> = {
  primary: {
    gradient: 'from-card via-card to-primary-tint/50',
    border: 'border-border hover:border-primary/40',
    badgeBg: 'bg-primary-tint',
    badgeText: 'text-primary',
    text: 'text-foreground',
    ringStroke: 'var(--primary)',
  },
  emerald: {
    gradient: 'from-card via-card to-emerald-500/10',
    border: 'border-border hover:border-emerald-500/40',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    text: 'text-emerald-700',
    ringStroke: '#10b981',
  },
  amber: {
    gradient: 'from-card via-card to-amber-500/10',
    border: 'border-border hover:border-amber-500/40',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    text: 'text-amber-800',
    ringStroke: '#f59e0b',
  },
  rose: {
    gradient: 'from-card via-card to-rose-500/10',
    border: 'border-border hover:border-rose-500/40',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700',
    text: 'text-rose-700',
    ringStroke: '#f43f5e',
  },
  sky: {
    gradient: 'from-card via-card to-sky-500/10',
    border: 'border-border hover:border-sky-500/40',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-700',
    text: 'text-sky-800',
    ringStroke: '#0ea5e9',
  },
  indigo: {
    gradient: 'from-card via-card to-indigo-500/10',
    border: 'border-border hover:border-indigo-500/40',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-700',
    text: 'text-indigo-800',
    ringStroke: '#4f46e5',
  },
  neutral: {
    gradient: 'from-card via-card to-muted/20',
    border: 'border-border hover:border-secondary/30',
    badgeBg: 'bg-muted/40',
    badgeText: 'text-secondary',
    text: 'text-foreground',
    ringStroke: 'var(--muted)',
  },
}

function ProgressRing({ progress, strokeColor }: { progress: number; strokeColor: string }) {
  const size = 42
  const strokeWidth = 3.5
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(100, Math.max(0, progress))
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
      <svg className="w-11 h-11 transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="none"
          className="text-border"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="none"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold text-foreground">
        {Math.round(clamped)}%
      </span>
    </div>
  )
}

function AnimatedNumber({ value }: { value: number }) {
  const [current, setCurrent] = React.useState(0)

  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCurrent(value)
      return
    }

    let startTime: number | null = null
    const duration = 600

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / duration, 1)
      const ease = 1 - Math.pow(1 - progress, 3)
      setCurrent(Math.floor(value * ease))

      if (progress < 1) {
        requestAnimationFrame(step)
      } else {
        setCurrent(value)
      }
    }

    const animId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(animId)
  }, [value])

  return <>{current.toLocaleString()}</>
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconName,
  accent = 'neutral',
  trend,
  progress,
  href,
  badge,
  isLoading,
  className,
  prefix,
  suffix,
  flipBack,
}: KpiCardProps) {
  const ResolvedIcon = Icon || (iconName ? ICON_MAP[iconName] : null)

  if (isLoading) {
    return (
      <div className={cn('bg-card rounded-card border border-border p-5 shadow-card', className)}>
        <div className="flex items-center justify-between mb-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-10 rounded-[10px]" />
        </div>
        <Skeleton className="h-8 w-20 mb-2" />
        <Skeleton className="h-3 w-32" />
      </div>
    )
  }

  const styles = accentMap[accent] || accentMap.neutral
  const isNumber = typeof value === 'number'

  const content = (
    <div
      className={cn(
        'relative bg-gradient-to-br rounded-card border p-5 shadow-card transition-all duration-200',
        styles.gradient,
        styles.border,
        href && 'group hover:shadow-float hover:-translate-y-0.5 cursor-pointer',
        className
      )}
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold text-secondary uppercase tracking-wider truncate">
            {title}
          </span>
          {badge && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-muted/30 text-secondary border border-border">
              {badge}
            </span>
          )}
        </div>

        {progress !== undefined ? (
          <ProgressRing progress={progress} strokeColor={styles.ringStroke} />
        ) : ResolvedIcon ? (
          <div
            className={cn(
              'p-2.5 rounded-[10px] shrink-0 border border-border/50 shadow-2xs transition-transform duration-200',
              styles.badgeBg,
              styles.badgeText,
              href && 'group-hover:scale-110'
            )}
          >
            <ResolvedIcon className="w-5 h-5" />
          </div>
        ) : href ? (
          <ArrowUpRight className="w-4 h-4 text-muted group-hover:text-primary transition-colors" />
        ) : null}
      </div>

      <div className="space-y-1">
        <div className="flex items-baseline gap-1.5">
          {prefix && <span className="text-sm font-semibold text-secondary">{prefix}</span>}
          <div
            className={cn(
              'font-heading text-2xl sm:text-3xl font-bold tabular-nums tracking-tight',
              accent === 'neutral' ? 'text-foreground' : styles.text
            )}
          >
            {isNumber ? <AnimatedNumber value={value} /> : value}
          </div>
          {suffix && <span className="text-sm font-semibold text-secondary">{suffix}</span>}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {subtitle && (
            <p className="text-xs text-secondary truncate">{subtitle}</p>
          )}

          {trend && (
            <div
              className={cn(
                'inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full shrink-0',
                trend.direction === 'up'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : trend.direction === 'down'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-muted/30 text-secondary border border-border'
              )}
            >
              {trend.direction === 'up' && <TrendingUp className="w-3 h-3" />}
              {trend.direction === 'down' && <TrendingDown className="w-3 h-3" />}
              {trend.direction === 'neutral' && <Minus className="w-3 h-3" />}
              <span>{trend.value}</span>
              {trend.label && <span className="text-secondary font-normal ml-0.5">{trend.label}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  )

  if (flipBack) {
    return (
      <FlipCard
        front={content}
        back={
          <div
            className={cn(
              'relative h-full bg-gradient-to-br rounded-card border p-4 shadow-card flex flex-col justify-between text-xs',
              styles.gradient,
              styles.border,
              className
            )}
          >
            {flipBack}
          </div>
        }
        className={className}
        flipHint="Click to flip"
        backFlipHint="Click to return"
      />
    )
  }

  if (href) {
    return (
      <Link href={href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-card">
        {content}
      </Link>
    )
  }

  return content
}

