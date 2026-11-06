'use client'

import { signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import {
  Menu,
  LogOut,
  ChevronDown,
  RefreshCw,
  Search,
  Calendar,
  Bell,
  CheckCircle2,
  X,
  ArrowRight,
} from 'lucide-react'
import { useState, useEffect, useRef, useMemo } from 'react'
import type { Role } from '@prisma/client'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  headmaster: 'Headmaster',
  accountant: 'Accountant',
  teacher: 'Teacher',
  parent: 'Parent',
  student: 'Student',
  attendanceMarker: 'Attendance Marker',
}

type User = {
  id: string
  username: string
  role: Role
  staffId: number | null
  studentId: number | null
  familyId: number | null
}

interface SearchablePage {
  title: string
  href: string
  group: string
  roles: Role[]
  description: string
}

const SEARCHABLE_PAGES: SearchablePage[] = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    group: 'Overview',
    roles: ['admin', 'headmaster', 'accountant', 'teacher', 'parent', 'student', 'attendanceMarker'],
    description: 'Portal overview & KPI summaries',
  },
  {
    title: 'Users Management',
    href: '/users',
    group: 'Administration',
    roles: ['admin'],
    description: 'Manage system users, credentials & roles',
  },
  {
    title: 'Classes & Sections',
    href: '/classes',
    group: 'Academics',
    roles: ['admin', 'headmaster'],
    description: 'View & organize classes and grade sections',
  },
  {
    title: 'Subjects',
    href: '/subjects',
    group: 'Academics',
    roles: ['admin', 'headmaster'],
    description: 'School curriculum and course subjects',
  },
  {
    title: 'Teacher Assignments',
    href: '/assignments',
    group: 'Academics',
    roles: ['admin', 'headmaster'],
    description: 'Assign teachers to classes and subjects',
  },
  {
    title: 'Students Registry',
    href: '/students',
    group: 'Students',
    roles: ['admin', 'headmaster', 'teacher'],
    description: 'Student directory, GR numbers, admissions',
  },
  {
    title: 'Import Students',
    href: '/students/import',
    group: 'Students',
    roles: ['admin', 'headmaster'],
    description: 'Batch import student records from Excel',
  },
  {
    title: 'Families & Siblings',
    href: '/families',
    group: 'Students',
    roles: ['admin', 'headmaster', 'parent'],
    description: 'Family grouping, guardians & sibling links',
  },
  {
    title: 'QR Tokens & ID Cards',
    href: '/qr',
    group: 'Students',
    roles: ['admin', 'headmaster'],
    description: 'Generate & print QR ID cards',
  },
  {
    title: 'Daily Attendance Register',
    href: '/attendance',
    group: 'Attendance',
    roles: ['admin', 'headmaster', 'teacher', 'parent', 'student', 'attendanceMarker'],
    description: 'Mark and review daily student attendance',
  },
  {
    title: 'Live QR Scanner',
    href: '/attendance/scanner',
    group: 'Attendance',
    roles: ['admin', 'headmaster', 'teacher', 'parent', 'student', 'attendanceMarker'],
    description: 'Scan student badges with camera or barcode reader',
  },
  {
    title: 'Attendance Reports & Analytics',
    href: '/attendance/reports',
    group: 'Attendance',
    roles: ['admin', 'headmaster', 'teacher', 'parent', 'student', 'attendanceMarker'],
    description: 'Attendance rate trends, breakdowns, exports',
  },
  {
    title: 'Staff Attendance Register',
    href: '/teacher-attendance',
    group: 'Attendance',
    roles: ['admin', 'headmaster', 'attendanceMarker'],
    description: 'Daily staff attendance roster, counters & manual register',
  },
  {
    title: 'Staff QR Scanner',
    href: '/teacher-attendance/scanner',
    group: 'Attendance',
    roles: ['admin', 'headmaster', 'attendanceMarker'],
    description: 'Scan staff badges and verify attendance',
  },
  {
    title: 'Staff Attendance Reports',
    href: '/teacher-attendance/reports',
    group: 'Attendance',
    roles: ['admin', 'headmaster'],
    description: 'Teacher punctuality, monthly working days & analytics',
  },
  {
    title: 'Academic Timetable',
    href: '/timetable',
    group: 'Academics',
    roles: ['admin', 'headmaster', 'teacher', 'parent', 'student'],
    description: 'Weekly schedule matrix, period timings & printable PDF',
  },
  {
    title: 'Faculty Leave Management',
    href: '/leave',
    group: 'Operations',
    roles: ['admin', 'headmaster', 'teacher'],
    description: 'Leave applications, quotas, working days & substitutes',
  },
  {
    title: 'Fee Management & Accounting',
    href: '/fees',
    group: 'Finance',
    roles: ['admin', 'headmaster', 'accountant', 'parent', 'student'],
    description: 'Monthly fee roster, payment receipts & challan generation',
  },
  {
    title: 'WhatsApp Gateway & Queue',
    href: '/whatsapp',
    group: 'Operations',
    roles: ['admin', 'accountant'],
    description: 'Bilingual fee reminders, queue dispatch & delivery logs',
  },
  {
    title: 'Exams & Marks Results',
    href: '/results',
    group: 'Academics',
    roles: ['admin', 'headmaster', 'teacher', 'parent', 'student'],
    description: 'Class gazette rankings, marks entry register & PDF report cards',
  },
  {
    title: 'Syllabus & Curriculum Coverage',
    href: '/syllabus',
    group: 'Academics',
    roles: ['admin', 'headmaster', 'teacher'],
    description: 'Curriculum coverage matrix, chapter pacing & completion tracking',
  },
  {
    title: 'School Settings',
    href: '/settings',
    group: 'Settings',
    roles: ['admin', 'headmaster'],
    description: 'Institution identity, timings & contact info',
  },
  {
    title: 'Change Password',
    href: '/change-password',
    group: 'Account',
    roles: ['admin', 'headmaster', 'accountant', 'teacher', 'parent', 'student', 'attendanceMarker'],
    description: 'Update current login password',
  },
]

export function Topbar({
  user,
  onToggleSidebar,
}: {
  user: User
  sidebarOpen?: boolean
  onToggleSidebar: () => void
}) {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const menuRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Filter searchable items by role and query
  const filteredPages = useMemo(() => {
    const rolePages = SEARCHABLE_PAGES.filter((p) => p.roles.includes(user.role))
    if (!searchQuery.trim()) return rolePages
    const q = searchQuery.toLowerCase().trim()
    return rolePages.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    )
  }, [user.role, searchQuery])

  // Reset selected index when query changes
  useEffect(() => {
    setSelectedIndex(0)
  }, [searchQuery])

  // Global Cmd+K / Ctrl+K listener and Escape listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setMenuOpen(false)
        setNotifOpen(false)
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Auto-focus search input when palette opens
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
    } else {
      setSearchQuery('')
    }
  }, [searchOpen])

  // Keyboard navigation within command palette
  const handlePaletteKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredPages.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + filteredPages.length) % Math.max(1, filteredPages.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = filteredPages[selectedIndex]
      if (target) {
        setSearchOpen(false)
        router.push(target.href)
      }
    }
  }

  const navigateTo = (href: string) => {
    setSearchOpen(false)
    router.push(href)
  }

  return (
    <>
      <header className="h-16 bg-card border-b border-border flex items-center justify-between px-4 sm:px-6 gap-3 shrink-0 z-20">
        {/* Left: Sidebar toggle + Academic Year Badge */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-[8px] hover:bg-slate-100 text-secondary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
            aria-label="Toggle navigation sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Academic Session Badge */}
          <div className="hidden sm:flex items-center gap-2">
            <Badge variant="secondary" className="px-3 py-1 font-mono text-xs">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span>Academic Session: 2026-27</span>
            </Badge>
          </div>
        </div>

        {/* Center / Search Trigger Slot */}
        <div className="hidden md:flex items-center flex-1 max-w-md mx-4">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full relative flex items-center pl-9 pr-12 py-1.5 bg-slate-50 border border-border rounded-[10px] text-xs text-secondary cursor-pointer hover:bg-slate-100/80 transition-colors focus:outline-none text-left"
          >
            <Search className="w-4 h-4 text-muted absolute left-3 pointer-events-none" />
            <span>Search pages, roster, attendance...</span>
            <kbd className="absolute right-2.5 px-1.5 py-0.5 text-xs font-mono bg-card border border-border text-muted rounded">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Right: Notifications & User Profile Menu */}
        <div className="flex items-center gap-3" ref={menuRef}>
          {/* Notifications Icon Slot */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v)
                setMenuOpen(false)
              }}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              className="relative p-2 rounded-[10px] text-secondary hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
            </button>

            {notifOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-80 bg-card rounded-card shadow-float border border-border z-20 overflow-hidden animate-in zoom-in-95 duration-150">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-slate-50/50">
                    <p className="text-xs font-heading font-bold text-foreground">Notifications</p>
                    <span className="text-xs text-muted">0 Unread</span>
                  </div>
                  <div className="p-4">
                    <EmptyState
                      icon={CheckCircle2}
                      title="All caught up!"
                      description="No unread alerts or notifications for this session."
                      className="border-none bg-transparent p-4"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* User Profile Chip */}
          <div className="relative">
            <button
              onClick={() => {
                setMenuOpen((v) => !v)
                setNotifOpen(false)
              }}
              aria-expanded={menuOpen}
              className="flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-[10px] hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
            >
              <Avatar fallback={user.username} size="sm" status="online" />
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-heading font-semibold text-foreground">{user.username}</p>
                <p className="text-xs text-secondary">{ROLE_LABELS[user.role]}</p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-muted" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div
                  className="absolute right-0 top-full mt-2 w-56 bg-card rounded-card shadow-float border border-border z-20 overflow-hidden animate-in zoom-in-95 duration-150"
                  role="menu"
                >
                  <div className="px-4 py-3 border-b border-border bg-slate-50/50">
                    <p className="text-xs font-heading font-bold text-foreground">{user.username}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <Badge variant="default" className="text-xs px-2 py-0">
                        {ROLE_LABELS[user.role]}
                      </Badge>
                    </div>
                  </div>

                  <div className="py-1">
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        router.push('/change-password')
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-foreground hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-muted" />
                      <span>Change Password</span>
                    </button>

                    <button
                      role="menuitem"
                      onClick={() => signOut({ callbackUrl: '/login' })}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-danger hover:bg-rose-50 transition-colors cursor-pointer font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Cmd+K Quick Navigation Command Palette */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className="w-full max-w-lg bg-card rounded-card shadow-float border border-border overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[70vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Header */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-slate-50/60">
              <Search className="w-4 h-4 text-muted shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handlePaletteKeyDown}
                placeholder="Jump to any page... (e.g. attendance, students, settings)"
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-muted hover:text-foreground rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd className="px-1.5 py-0.5 text-xs font-mono bg-card border border-border text-muted rounded">
                ESC
              </kbd>
            </div>

            {/* Results List */}
            <div className="overflow-y-auto p-2 space-y-1 flex-1">
              {filteredPages.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">
                  No matching portal pages found for &quot;{searchQuery}&quot;
                </div>
              ) : (
                filteredPages.map((page, idx) => {
                  const isSelected = idx === selectedIndex
                  return (
                    <button
                      key={page.href}
                      type="button"
                      onClick={() => navigateTo(page.href)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[8px] text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-primary text-white'
                          : 'text-foreground hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-foreground'}`}>
                            {page.title}
                          </span>
                          <span
                            className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-secondary border border-border'
                            }`}
                          >
                            {page.group}
                          </span>
                        </div>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isSelected ? 'text-indigo-100' : 'text-secondary'
                          }`}
                        >
                          {page.description}
                        </p>
                      </div>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? 'text-white translate-x-0.5' : 'text-muted'
                        }`}
                      />
                    </button>
                  )
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2 border-t border-border bg-slate-50/50 flex items-center justify-between text-xs text-muted">
              <span>Navigate with ↑ / ↓ arrows</span>
              <span>Press Enter to select</span>
            </div>
          </div>
          {/* Backdrop Click */}
          <div className="fixed inset-0 -z-10" onClick={() => setSearchOpen(false)} />
        </div>
      )}
    </>
  )
}
