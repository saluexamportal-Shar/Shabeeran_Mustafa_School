'use client'

import { SCHOOL_SHORT_NAME } from '@/lib/school'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  DollarSign,
  QrCode,
  CalendarCheck,
  ScanLine,
  ClipboardList,
  BookOpenText,
  BookOpen,
  Calendar,
  MessageSquare,
  BarChart3,
  Settings,
  UserCog,
  ChevronDown,
  ChevronRight,
  Layers,
} from 'lucide-react'
import { STAFF_ROLES, type StaffRole } from '@/lib/staff-roles'
import { useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/cn'

type NavItem = {
  label: string
  href?: string
  icon: React.ComponentType<{ className?: string }>
  roles: readonly StaffRole[]
  children?: { label: string; href: string; badge?: string; roles?: readonly StaffRole[] }[]
  badge?: string
}

type NavGroup = {
  group: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'MAIN',
    items: [
      {
        label: 'Dashboard',
        href: '/dashboard',
        icon: LayoutDashboard,
        roles: STAFF_ROLES,
      },
      {
        label: 'Users',
        href: '/users',
        icon: UserCog,
        roles: ['admin'],
      },
    ],
  },
  {
    group: 'ACADEMICS & ROSTER',
    items: [
      {
        label: 'Academic Structure',
        icon: Layers,
        roles: ['admin', 'headmaster'],
        children: [
          { label: 'Classes & Sections', href: '/classes' },
          { label: 'Subjects', href: '/subjects' },
          { label: 'Teacher Assignments', href: '/assignments' },
          { label: 'Syllabus Coverage', href: '/syllabus' },
        ],
      },
      {
        label: 'Syllabus & Topics',
        href: '/syllabus',
        icon: BookOpen,
        roles: ['teacher'],
      },
      {
        label: 'General Register',
        href: '/general-register',
        icon: BookOpenText,
        roles: ['admin', 'headmaster'],
      },
      {
        label: 'Students Registry',
        href: '/students',
        icon: GraduationCap,
        roles: ['admin', 'headmaster', 'teacher'],
      },
      {
        label: 'Families & Sibling',
        href: '/families',
        icon: Users,
        roles: ['admin', 'headmaster'],
      },
      {
        label: 'QR Tokens & ID Cards',
        href: '/qr',
        icon: QrCode,
        roles: ['admin', 'headmaster'],
        badge: 'Batch PDF',
      },
    ],
  },
  {
    group: 'ATTENDANCE MANAGEMENT',
    items: [
      {
        label: 'Student Attendance',
        icon: CalendarCheck,
        roles: ['admin', 'headmaster', 'teacher', 'attendanceMarker'],
        children: [
          { label: 'Daily Register & Mark', href: '/attendance' },
          { label: 'Live QR Scanner', href: '/attendance/scanner', badge: 'Live' },
          { label: 'Reports & Analytics', href: '/attendance/reports', roles: ['admin', 'headmaster', 'teacher'] },
        ],
      },
      {
        label: 'Exam Attendance',
        href: '/exam-attendance',
        icon: ScanLine,
        roles: ['admin', 'headmaster', 'teacher', 'attendanceMarker'],
      },
      {
        label: 'Teacher Attendance',
        icon: ClipboardList,
        roles: ['admin', 'headmaster', 'attendanceMarker'],
        children: [
          { label: 'Staff Register', href: '/teacher-attendance' },
          { label: 'Teacher Scanner', href: '/teacher-attendance/scanner' },
          { label: 'Staff Reports', href: '/teacher-attendance/reports' },
        ],
      },
    ],
  },
  {
    group: 'ADMINISTRATION & OPERATIONS',
    items: [
      {
        label: 'Timetable',
        href: '/timetable',
        icon: Calendar,
        roles: ['admin', 'headmaster', 'teacher'],
      },
      {
        label: 'Staff Leave',
        href: '/leave',
        icon: BookOpen,
        roles: ['admin', 'headmaster', 'teacher'],
      },
      {
        label: 'Fees & Invoicing',
        href: '/fees',
        icon: DollarSign,
        roles: ['admin', 'headmaster', 'accountant'],
      },
      {
        label: 'WhatsApp Gateway',
        href: '/whatsapp',
        icon: MessageSquare,
        roles: ['admin', 'accountant'],
      },
      {
        label: 'Exams & Marks',
        href: '/results',
        icon: BarChart3,
        roles: ['admin', 'headmaster', 'teacher'],
      },
      {
        label: 'School Settings',
        href: '/settings',
        icon: Settings,
        roles: ['admin', 'headmaster'],
      },
    ],
  },
]

interface SidebarProps {
  open: boolean
  mobileOpen: boolean
  onNavigate: () => void
  role: StaffRole
  user?: {
    username: string
    role: StaffRole
  }
}

export function Sidebar({ open, mobileOpen, onNavigate, role, user }: SidebarProps) {
  const pathname = usePathname()
  const [expanded, setExpanded] = useState<string[]>([
    'Academic Structure',
    'Student Attendance',
  ])

  const toggle = (label: string) =>
    setExpanded((prev) =>
      prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]
    )

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 w-64 bg-sidebar text-sidebar-foreground flex flex-col border-r border-sidebar-border transition-transform duration-200 select-none',
        mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
        open ? 'lg:visible lg:translate-x-0' : 'lg:invisible lg:-translate-x-full'
      )}
    >
      {/* School Branding Header */}
      <div className="px-5 py-4 border-b border-sidebar-border flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-primary/20 text-sidebar-accent border border-sidebar-accent/30 rounded-[10px] flex items-center justify-center shrink-0 shadow-xs">
            <GraduationCap className="w-5 h-5 text-indigo-400" />
          </div>
          <div className="leading-tight">
            <p className="text-white font-heading font-bold text-sm tracking-tight">{SCHOOL_SHORT_NAME}</p>
            <p className="text-sidebar-muted text-xs">Staff Portal</p>
          </div>
        </div>
      </div>

      {/* Grouped Nav Items */}
      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => item.roles.includes(role))
          if (visibleItems.length === 0) return null

          return (
            <div key={group.group} className="space-y-1">
              <div className="px-3 text-xs font-bold tracking-wider text-sidebar-muted uppercase font-heading">
                {group.group}
              </div>

              {visibleItems.map((item) => {
                const Icon = item.icon
                const isExpanded = expanded.includes(item.label)
                const children = item.children?.filter(child => !child.roles || child.roles.includes(role))
                const isActive = item.href
                  ? pathname === item.href || pathname.startsWith(item.href + '/')
                  : children?.some((c) => pathname.startsWith(c.href))

                if (children) {
                  return (
                    <div key={item.label}>
                      <button
                        onClick={() => toggle(item.label)}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-sm transition-all duration-150 cursor-pointer',
                          isActive
                            ? 'bg-sidebar-hover text-white font-medium'
                            : 'text-sidebar-foreground hover:bg-sidebar-hover/80 hover:text-white'
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0 text-sidebar-muted" />
                        <span className="flex-1 text-left">{item.label}</span>
                        {item.badge && (
                          <span className="px-1.5 py-0.5 bg-primary/30 text-sidebar-accent rounded-full text-xs font-semibold">
                            {item.badge}
                          </span>
                        )}
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-sidebar-muted" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-sidebar-muted" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="ml-5 mt-1 space-y-0.5 border-l border-sidebar-border pl-2.5">
                          {children.map((child) => {
                            const childActive =
                              pathname === child.href || pathname.startsWith(child.href + '/')
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                onNavigate={onNavigate}
                                className={cn(
                                  'flex items-center justify-between px-2.5 py-1.5 rounded-[6px] text-xs transition-colors',
                                  childActive
                                    ? 'text-sidebar-accent font-semibold bg-primary/15 border-l-2 border-sidebar-accent -ml-[11px] pl-[9px]'
                                    : 'text-sidebar-muted hover:text-white hover:bg-sidebar-hover/50'
                                )}
                              >
                                <span>{child.label}</span>
                                {child.badge && (
                                  <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 rounded-full text-xs font-bold">
                                    {child.badge}
                                  </span>
                                )}
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href!}
                    onNavigate={onNavigate}
                    className={cn(
                      'flex items-center justify-between px-3 py-2 rounded-[8px] text-sm transition-all duration-150',
                      isActive
                        ? 'bg-primary text-white font-medium shadow-xs'
                        : 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-white'
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className="px-1.5 py-0.5 bg-sidebar-active/30 text-indigo-300 rounded-full text-xs font-semibold">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          )
        })}
      </nav>

      {/* Bottom User Profile Section */}
      <div className="p-3 border-t border-sidebar-border bg-sidebar-bg/50">
        <div className="flex items-center gap-3 p-2 rounded-[8px] bg-sidebar-hover/40 border border-sidebar-border/60">
          <Avatar
            fallback={user?.username || role}
            size="sm"
            status="online"
            className="border-sidebar-accent/30"
          />
          <div className="leading-tight overflow-hidden flex-1">
            <p className="text-xs font-semibold text-white truncate">{user?.username || 'Current User'}</p>
            <p className="text-xs text-sidebar-muted capitalize truncate">{role}</p>
          </div>
          <Badge variant="outline" className="text-xs border-sidebar-border text-sidebar-muted px-1.5 py-0">
            PRO
          </Badge>
        </div>
      </div>
    </aside>
  )
}
