'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Calendar,
  Clock,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  UserCheck,
  BookOpen,
  FileText,
  UserX,
  Sparkles,
  X,
  ChevronRight,
  Filter,
  Users,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  PageHeader,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Select,
  Badge,
  Skeleton,
  EmptyState,
  ConfirmDialog,
  KpiCard,
  Input,
  Textarea,
} from '@/components/ui'
import { calculateWorkingDays, LEAVE_TYPES, type LeaveType } from '@/lib/leave-utils'

type Role = 'admin' | 'headmaster' | 'accountant' | 'teacher' | 'parent' | 'student' | 'attendanceMarker'

interface SessionUser {
  id: string
  name?: string
  role: Role
  staffId?: number | null
}

interface StaffSummary {
  id: number
  staffCode: string
  name: string
  designation?: string | null
  phone: string
  photoUrl?: string | null
}

interface LeaveRequestItem {
  id: number
  staffId: number
  type: string
  startDate: string
  endDate: string
  days: number
  reason: string
  status: 'Pending' | 'Approved' | 'Rejected'
  approvedBy?: number | null
  approvedAt?: string | null
  rejectionReason?: string | null
  createdAt: string
  staff: StaffSummary
  substituteAssignments?: {
    id: number
    date: string
    substituteStaff: { id: number; name: string; staffCode: string }
    timetableSlot: {
      class: { name: string }
      section: { name: string }
      subject: { name: string }
    }
  }[]
}

interface LeaveBalance {
  monthlyQuota: number
  yearlyQuota: number
  usedThisMonth: number
  usedThisYear: number
  remainingThisMonth: number
  remainingThisYear: number
  vacationMonths: string[]
}

interface ImpactedSlot {
  date: string
  dayOfWeek: number
  slotId: number
  period: number
  startTime: string
  endTime: string
  className: string
  sectionName: string
  subjectName: string
  availableSubstitutes: {
    id: number
    name: string
    staffCode: string
    designation: string | null
  }[]
}

export default function LeaveManagementPage() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loadingUser, setLoadingUser] = useState(true)

  // Data state
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestItem[]>([])
  const [balance, setBalance] = useState<LeaveBalance | null>(null)
  const [staffList, setStaffList] = useState<StaffSummary[]>([])
  const [loading, setLoading] = useState(true)

  // Filter state
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [staffFilter, setStaffFilter] = useState<string>('all')

  // Apply Modal state
  const [applyModalOpen, setApplyModalOpen] = useState(false)
  const [applyStaffId, setApplyStaffId] = useState<number | ''>('')
  const [applyType, setApplyType] = useState<LeaveType>('Casual')
  const [applyStartDate, setApplyStartDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  )
  const [applyEndDate, setApplyEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  )
  const [applyReason, setApplyReason] = useState<string>('')
  const [submittingApply, setSubmittingApply] = useState(false)

  // Review / Approval Modal state (Headmaster / Admin)
  const [reviewModalOpen, setReviewModalOpen] = useState(false)
  const [reviewItem, setReviewItem] = useState<LeaveRequestItem | null>(null)
  const [impactedSlots, setImpactedSlots] = useState<ImpactedSlot[]>([])
  const [loadingImpacted, setLoadingImpacted] = useState(false)
  const [selectedSubstitutes, setSelectedSubstitutes] = useState<
    Record<string, number> // key: `${slotId}-${date}` -> substituteStaffId
  >({})
  const [rejectionReason, setRejectionReason] = useState<string>('')
  const [showRejectInput, setShowRejectInput] = useState(false)
  const [submittingReview, setSubmittingReview] = useState(false)

  // Cancel / Delete Confirm Dialog state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [leaveToCancel, setLeaveToCancel] = useState<number | null>(null)
  const [cancellingLeave, setCancellingLeave] = useState(false)

  // Counters for Headmaster
  const [counters, setCounters] = useState<{
    pending: number
    approved: number
    rejected: number
    total: number
  } | null>(null)

  // 1. Load Session User
  useEffect(() => {
    fetch('/api/auth/session')
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) {
          setUser(d.user)
          if (d.user.staffId) {
            setApplyStaffId(d.user.staffId)
          }
        }
        setLoadingUser(false)
      })
      .catch((err) => {
        console.error(err)
        setLoadingUser(false)
      })
  }, [])

  // 2. Load Staff list for Headmaster dropdowns
  useEffect(() => {
    fetch('/api/staff')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) setStaffList(d)
      })
      .catch(console.error)
  }, [])

  // 3. Fetch Leave Requests
  const fetchLeaveData = useCallback(async () => {
    setLoading(true)
    try {
      let url = '/api/leave?'
      if (statusFilter !== 'all') url += `status=${statusFilter}&`
      if (staffFilter !== 'all') url += `staffId=${staffFilter}&`

      const res = await fetch(url)
      const data = await res.json()
      if (res.ok) {
        setLeaveRequests(data.leaveRequests || [])
        if (data.balance) setBalance(data.balance)
        if (data.counters) setCounters(data.counters)
      } else {
        toast.error(data.error || 'Failed to load leave records')
      }
    } catch {
      toast.error('Network error loading leave records')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, staffFilter])

  useEffect(() => {
    if (!loadingUser) {
      fetchLeaveData()
    }
  }, [loadingUser, fetchLeaveData])

  const isPrivileged = user?.role === 'admin' || user?.role === 'headmaster'

  // Working days calculation for the Apply Modal
  const calculatedApplyDays = useMemo(() => {
    if (!applyStartDate || !applyEndDate) return 0
    const start = new Date(applyStartDate)
    const end = new Date(applyEndDate)
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return 0
    return calculateWorkingDays(start, end).days
  }, [applyStartDate, applyEndDate])

  // Quota warning check for Apply Modal
  const isExceedingQuota = useMemo(() => {
    if (!balance) return false
    return (
      calculatedApplyDays > balance.remainingThisMonth ||
      calculatedApplyDays > balance.remainingThisYear
    )
  }, [balance, calculatedApplyDays])

  // Handle Submit Apply
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!applyReason.trim()) {
      toast.error('Please provide a reason for the leave application')
      return
    }

    if (calculatedApplyDays === 0) {
      toast.error('Selected date range contains 0 working days (Sundays/vacations excluded)')
      return
    }

    setSubmittingApply(true)
    try {
      const res = await fetch('/api/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: applyStaffId,
          type: applyType,
          startDate: applyStartDate,
          endDate: applyEndDate,
          reason: applyReason,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to submit leave application')
        return
      }

      toast.success('Leave application submitted successfully')
      if (data.quotaWarning) {
        toast(data.quotaWarning, { icon: '⚠️', duration: 6000 })
      }

      setApplyModalOpen(false)
      setApplyReason('')
      fetchLeaveData()
    } catch {
      toast.error('Network error submitting leave application')
    } finally {
      setSubmittingApply(false)
    }
  }

  // Open Review Modal (Headmaster)
  const handleOpenReview = async (item: LeaveRequestItem) => {
    setReviewItem(item)
    setShowRejectInput(false)
    setRejectionReason('')
    setSelectedSubstitutes({})
    setReviewModalOpen(true)
    setLoadingImpacted(true)

    try {
      const res = await fetch(`/api/leave/${item.id}`)
      const data = await res.json()
      if (res.ok) {
        setImpactedSlots(data.impactedSlots || [])

        // Pre-select first available substitute for each impacted slot if available
        const initialSubs: Record<string, number> = {}
        data.impactedSlots?.forEach((slot: ImpactedSlot) => {
          if (slot.availableSubstitutes.length > 0) {
            initialSubs[`${slot.slotId}-${slot.date}`] = slot.availableSubstitutes[0].id
          }
        })
        setSelectedSubstitutes(initialSubs)
      } else {
        toast.error(data.error || 'Failed to load impacted timetable slots')
      }
    } catch {
      toast.error('Error fetching timetable impact')
    } finally {
      setLoadingImpacted(false)
    }
  }

  // Handle Approve
  const handleApproveLeave = async () => {
    if (!reviewItem) return
    setSubmittingReview(true)

    try {
      const assignments = impactedSlots.map((slot) => ({
        timetableSlotId: slot.slotId,
        date: slot.date,
        substituteStaffId: selectedSubstitutes[`${slot.slotId}-${slot.date}`],
      })).filter((a) => a.substituteStaffId)

      const res = await fetch(`/api/leave/${reviewItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          substituteAssignments: assignments,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success('Leave approved and substitute teachers assigned!')
        setReviewModalOpen(false)
        fetchLeaveData()
      } else {
        toast.error(data.error || 'Failed to approve leave')
      }
    } catch {
      toast.error('Network error approving leave')
    } finally {
      setSubmittingReview(false)
    }
  }

  // Handle Reject
  const handleRejectLeave = async () => {
    if (!reviewItem) return
    if (!rejectionReason.trim()) {
      toast.error('Please enter a rejection reason')
      return
    }

    setSubmittingReview(true)
    try {
      const res = await fetch(`/api/leave/${reviewItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          rejectionReason,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success('Leave request rejected')
        setReviewModalOpen(false)
        fetchLeaveData()
      } else {
        toast.error(data.error || 'Failed to reject leave')
      }
    } catch {
      toast.error('Network error rejecting leave')
    } finally {
      setSubmittingReview(false)
    }
  }

  // Handle Cancel Leave
  const handleCancelLeave = async () => {
    if (!leaveToCancel) return
    setCancellingLeave(true)
    try {
      const res = await fetch(`/api/leave/${leaveToCancel}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (res.ok) {
        toast.success('Leave application cancelled')
        setDeleteConfirmOpen(false)
        setLeaveToCancel(null)
        fetchLeaveData()
      } else {
        toast.error(data.error || 'Failed to cancel leave')
      }
    } catch {
      toast.error('Network error cancelling leave')
    } finally {
      setCancellingLeave(false)
    }
  }

  const getStatusBadge = (status: string) => {
    if (status === 'Approved') return <Badge variant="success">Approved</Badge>
    if (status === 'Pending') return <Badge variant="warning">Pending Review</Badge>
    if (status === 'Rejected') return <Badge variant="danger">Rejected</Badge>
    return <Badge variant="default">{status}</Badge>
  }

  if (loadingUser) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageHeader
        title="Faculty Leave Management"
        description="Quota compliance, working-day calculations, automatic substitute allocation & headmaster approval workflow"
        icon={BookOpen}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              if (user?.staffId) setApplyStaffId(user.staffId)
              setApplyModalOpen(true)
            }}
            className="gap-2 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Apply for Leave</span>
          </Button>
        }
      />

      {/* KPI Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {balance ? (
          <>
            <KpiCard
              title="Monthly Balance"
              value={`${balance.remainingThisMonth} Days`}
              subtitle={`Quota: ${balance.monthlyQuota}/month • Used: ${balance.usedThisMonth}`}
              iconName="calendar"
            />
            <KpiCard
              title="Yearly Balance"
              value={`${balance.remainingThisYear} Days`}
              subtitle={`Quota: ${balance.yearlyQuota}/year • Used: ${balance.usedThisYear}`}
              iconName="clock"
            />
          </>
        ) : (
          <>
            <KpiCard
              title="Pending Requests"
              value={counters?.pending ?? 0}
              subtitle="Faculty applications awaiting review"
              iconName="clock"
            />
            <KpiCard
              title="Approved This Month"
              value={counters?.approved ?? 0}
              subtitle="Active leaves granted this session"
              iconName="check"
            />
          </>
        )}
        <KpiCard
          title="Total Applications"
          value={leaveRequests.length}
          subtitle="All recorded leave submissions"
          iconName="staff"
        />
        <KpiCard
          title="Pending Approvals"
          value={counters?.pending ?? leaveRequests.filter((l) => l.status === 'Pending').length}
          subtitle="Action required by Headmaster"
          iconName="calendar"
        />
      </div>

      {/* Filter Ribbon */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              {/* Status Filter */}
              <div className="w-40 sm:w-48">
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="Pending">Pending Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </Select>
              </div>

              {/* Staff Member Filter for Privileged Users */}
              {isPrivileged && staffList.length > 0 && (
                <div className="w-56 sm:w-64">
                  <Select
                    value={staffFilter}
                    onChange={(e) => setStaffFilter(e.target.value)}
                  >
                    <option value="all">All Faculty Staff</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.staffCode})
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            <Badge variant="outline" className="hidden sm:inline-flex items-center gap-1.5 py-1 text-secondary">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>Approved leave auto-marks daily attendance as On Leave</span>
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Main Leave Register Table */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border bg-slate-50/50">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold">Leave Requests Register</CardTitle>
              <CardDescription className="text-xs">
                History of faculty leave applications, status badges, and substitute assignments
              </CardDescription>
            </div>
            <span className="text-xs font-semibold text-secondary">
              {leaveRequests.length} Record{leaveRequests.length === 1 ? '' : 's'}
            </span>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-8 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : leaveRequests.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={BookOpen}
                title="No Leave Requests Found"
                description="No faculty leave applications match the selected status or staff filters."
              />
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 border-b border-border text-foreground font-semibold">
                  <th className="p-3.5 font-bold">Faculty Member</th>
                  <th className="p-3.5 font-bold">Leave Type</th>
                  <th className="p-3.5 font-bold">Duration & Dates</th>
                  <th className="p-3.5 font-bold">Reason</th>
                  <th className="p-3.5 font-bold">Status</th>
                  <th className="p-3.5 font-bold">Substitutes</th>
                  <th className="p-3.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {leaveRequests.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                    {/* Faculty Member */}
                    <td className="p-3.5">
                      <div className="font-bold text-foreground">{item.staff.name}</div>
                      <div className="text-[11px] text-secondary mt-0.5">
                        {item.staff.designation || 'Faculty'} • {item.staff.staffCode}
                      </div>
                    </td>

                    {/* Leave Type */}
                    <td className="p-3.5">
                      <span className="inline-flex px-2 py-0.5 rounded-md font-semibold text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {item.type}
                      </span>
                    </td>

                    {/* Duration & Dates */}
                    <td className="p-3.5">
                      <div className="font-semibold text-foreground">
                        {item.days} Working Day{item.days === 1 ? '' : 's'}
                      </div>
                      <div className="text-[11px] text-secondary mt-0.5">
                        {new Date(item.startDate).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                        })}{' '}
                        –{' '}
                        {new Date(item.endDate).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </td>

                    {/* Reason */}
                    <td className="p-3.5 max-w-xs truncate" title={item.reason}>
                      <span className="text-secondary">{item.reason}</span>
                      {item.rejectionReason && (
                        <div className="text-[11px] text-rose-600 mt-0.5 font-medium">
                          Note: {item.rejectionReason}
                        </div>
                      )}
                    </td>

                    {/* Status */}
                    <td className="p-3.5">{getStatusBadge(item.status)}</td>

                    {/* Substitutes */}
                    <td className="p-3.5">
                      {item.substituteAssignments && item.substituteAssignments.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          <UserCheck className="w-3 h-3" />
                          <span>{item.substituteAssignments.length} Assigned</span>
                        </span>
                      ) : (
                        <span className="text-muted text-[11px]">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {isPrivileged && item.status === 'Pending' && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleOpenReview(item)}
                            className="gap-1 shadow-xs"
                          >
                            <span>Review & Assign</span>
                          </Button>
                        )}

                        {item.status === 'Pending' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setLeaveToCancel(item.id)
                              setDeleteConfirmOpen(true)
                            }}
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Apply Leave Modal */}
      {applyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-card w-full max-w-lg rounded-card shadow-float border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-foreground">
                  Faculty Leave Application
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  Submit dates, quota calculations & institutional justification
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-slate-200/60 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleApplyLeave} className="p-6 space-y-4">
              {/* Quota Warning Banner */}
              {isExceedingQuota && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <span className="font-bold">Quota Warning: </span>
                    This application requests {calculatedApplyDays} working days, which exceeds your current balance (Remaining: {balance?.remainingThisMonth} this month, {balance?.remainingThisYear} this year). Headmaster approval is required.
                  </div>
                </div>
              )}

              {/* Staff Member Selector (For Admin/Headmaster) */}
              {isPrivileged && (
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Staff Applicant <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={applyStaffId}
                    onChange={(e) => {
                      const val = e.target.value
                      setApplyStaffId(val ? Number(val) : '')
                    }}
                  >
                    <option value="">Select Faculty Member</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.staffCode}) — {s.designation || 'Faculty'}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {/* Leave Type Selector */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Leave Category <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={applyType}
                  onChange={(e) => setApplyType(e.target.value as LeaveType)}
                >
                  {LEAVE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t} Leave
                    </option>
                  ))}
                </Select>
              </div>

              {/* Start & End Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    value={applyStartDate}
                    onChange={(e) => setApplyStartDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    value={applyEndDate}
                    onChange={(e) => setApplyEndDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Working Days Calculation Indicator */}
              <div className="p-3 rounded-lg bg-slate-50 border border-border flex items-center justify-between text-xs">
                <span className="text-secondary">Calculated Working Days (excl. Sundays):</span>
                <span className="font-bold text-foreground text-sm">
                  {calculatedApplyDays} Day{calculatedApplyDays === 1 ? '' : 's'}
                </span>
              </div>

              {/* Reason Textarea */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Reason & Comments <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  value={applyReason}
                  onChange={(e) => setApplyReason(e.target.value)}
                  placeholder="Provide brief official reason for absence..."
                  rows={3}
                  required
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setApplyModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={submittingApply}
                >
                  Submit Application
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review & Assign Substitutes Modal (Headmaster) */}
      {reviewModalOpen && reviewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-card w-full max-w-2xl rounded-card shadow-float border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-foreground">
                  Review Leave Application & Allocate Substitutes
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  {reviewItem.staff.name} ({reviewItem.staff.staffCode}) • {reviewItem.days} working day{reviewItem.days === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-slate-200/60 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Applicant Justification Card */}
              <div className="p-4 rounded-lg bg-slate-50 border border-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground">
                    {reviewItem.type} Leave Request
                  </span>
                  <span className="text-secondary">
                    {new Date(reviewItem.startDate).toLocaleDateString('en-GB')} to{' '}
                    {new Date(reviewItem.endDate).toLocaleDateString('en-GB')}
                  </span>
                </div>
                <p className="text-xs text-secondary leading-relaxed bg-card p-3 rounded-md border border-border">
                  &ldquo;{reviewItem.reason}&rdquo;
                </p>
              </div>

              {/* Impacted Timetable Periods & Substitute Suggestions */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-indigo-600" />
                    <span>Impacted Classes & Suggested Substitutes</span>
                  </h4>
                  <span className="text-[11px] text-secondary">
                    {impactedSlots.length} affected slot{impactedSlots.length === 1 ? '' : 's'}
                  </span>
                </div>

                {loadingImpacted ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ) : impactedSlots.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed border-border text-center text-xs text-secondary">
                    No scheduled timetable slots overlap with this leave period.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {impactedSlots.map((slot) => {
                      const key = `${slot.slotId}-${slot.date}`
                      return (
                        <div
                          key={key}
                          className="p-3 rounded-lg border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-bold text-foreground">
                              Class {slot.className} ({slot.sectionName}) — {slot.subjectName}
                            </div>
                            <div className="text-[11px] text-secondary mt-0.5">
                              {new Date(slot.date).toLocaleDateString('en-GB', {
                                weekday: 'short',
                                day: '2-digit',
                                month: 'short',
                              })}{' '}
                              • Period {slot.period} ({slot.startTime}–{slot.endTime})
                            </div>
                          </div>

                          {/* Substitute Selector */}
                          <div className="w-full sm:w-56">
                            {slot.availableSubstitutes.length > 0 ? (
                              <Select
                                value={selectedSubstitutes[key] || ''}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setSelectedSubstitutes((prev) => ({
                                    ...prev,
                                    [key]: val ? Number(val) : 0,
                                  }))
                                }}
                              >
                                <option value="">Select Free Substitute</option>
                                {slot.availableSubstitutes.map((cand) => (
                                  <option key={cand.id} value={cand.id}>
                                    {cand.name} ({cand.staffCode})
                                  </option>
                                ))}
                              </Select>
                            ) : (
                              <span className="text-amber-700 bg-amber-50 px-2 py-1 rounded text-[11px] font-semibold border border-amber-200">
                                No Free Teachers
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Rejection Input if toggled */}
              {showRejectInput && (
                <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 space-y-2 animate-in fade-in duration-150">
                  <label className="block text-xs font-bold text-rose-800">
                    Rejection Justification <span className="text-rose-500">*</span>
                  </label>
                  <Textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="State reason for rejecting this leave request..."
                    rows={2}
                    className="bg-card text-xs"
                  />
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="bg-slate-50 px-6 py-4 border-t border-border flex items-center justify-between">
              <div>
                {!showRejectInput ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowRejectInput(true)}
                    className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                  >
                    Reject Application...
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleRejectLeave}
                    isLoading={submittingReview}
                  >
                    Confirm Rejection
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReviewModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleApproveLeave}
                  isLoading={submittingReview}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve & Assign Substitutes</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Leave Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleCancelLeave}
        title="Cancel Leave Application"
        description="Are you sure you want to cancel this pending leave request? This action cannot be undone."
        confirmText="Cancel Application"
        variant="danger"
        isLoading={cancellingLeave}
      />
    </div>
  )
}

