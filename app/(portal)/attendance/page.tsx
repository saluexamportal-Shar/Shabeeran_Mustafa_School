'use client'

import { privatePhotoUrl } from '@/lib/photo-url'
import { useState, useEffect, useCallback } from 'react'
import {
  CalendarCheck,
  QrCode,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  FileCheck2,
  Save,
  Filter,
  UserCheck,
  Check,
  X,
  History,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import {
  KpiCard,
  Card,
  Button,
  Input,
  Select,
  Textarea,
  ConfirmDialog,
} from '@/components/ui'

type ClassItem = {
  id: number
  name: string
  sections: { id: number; name: string }[]
}

type StudentAttendanceRow = {
  student: {
    id: number
    studentCode: string
    name: string
    fatherName: string
    rollNumber: number
    photoUrl: string | null
    qrToken: string
  }
  attendance: {
    id: number
    status: string
    method: string
    isLate: boolean
    lateMinutes: number | null
    editReason: string | null
    editRequestedAt: string | null
    editApprovedBy: number | null
  } | null
  status: string
  method: string | null
  isLate: boolean
  lateMinutes: number | null
  markedBy: string | null
  editReason: string | null
  editRequestedAt: string | null
  editApprovedBy: number | null
}

type AttendanceSummary = {
  total: number
  present: number
  late: number
  absent: number
  leave: number
  unmarked: number
  attendanceRate: number
}

type EditRequest = {
  id: number
  student: { id: number; name: string; rollNumber: number }
  section: { name: string; class: { name: string } }
  status: string
  editReason: string | null
  editRequestedAt: string | null
}

export default function AttendanceRegisterPage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | ''>('')
  const [selectedSectionId, setSelectedSectionId] = useState<number | ''>('')
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0])

  const [loading, setLoading] = useState(false)
  const [summary, setSummary] = useState<AttendanceSummary | null>(null)
  const [students, setStudents] = useState<StudentAttendanceRow[]>([])
  const [modifiedStatuses, setModifiedStatuses] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Edit request modal
  const [editModalStudent, setEditModalStudent] = useState<StudentAttendanceRow | null>(null)
  const [requestedStatus, setRequestedStatus] = useState<string>('Present')
  const [editReason, setEditReason] = useState<string>('')
  const [submittingEdit, setSubmittingEdit] = useState(false)

  // Confirm dialog state for marking unscanned students absent
  const [confirmMarkAbsentOpen, setConfirmMarkAbsentOpen] = useState(false)

  // Headmaster pending edit requests
  const [pendingRequests, setPendingRequests] = useState<EditRequest[]>([])

  // Load Classes & Sections
  useEffect(() => {
    async function loadClasses() {
      try {
        const res = await fetch('/api/classes')
        if (res.ok) {
          const { classes: classList }: { classes: ClassItem[] } = await res.json()
          setClasses(classList)
          setSelectedClassId(classList[0]?.id ?? '')
          setSelectedSectionId(classList[0]?.sections[0]?.id ?? '')
        }
      } catch (err) {
        console.error('Failed to load classes:', err)
      }
    }
    loadClasses()
    loadPendingRequests()
  }, [])

  // Update sections when class changes
  const handleClassChange = (newClassId: number) => {
    setSelectedClassId(newClassId)
    const cls = classes.find((c) => c.id === newClassId)
    if (cls && cls.sections.length > 0) {
      setSelectedSectionId(cls.sections[0].id)
    } else {
      setSelectedSectionId('')
    }
  }

  // Load Attendance data for selected class/section/date
  const loadAttendance = useCallback(async () => {
    if (!selectedSectionId) return
    setLoading(true)
    setMessage(null)
    setModifiedStatuses({})

    try {
      const res = await fetch(`/api/attendance?sectionId=${selectedSectionId}&date=${selectedDate}`)
      if (res.ok) {
        const data = await res.json()
        setStudents(data.students || [])
        setSummary(data.summary || null)
      } else {
        const err = await res.json()
        setMessage({ type: 'error', text: err.error || 'Failed to load attendance' })
        setStudents([])
        setSummary(null)
      }
    } catch {
      setMessage({ type: 'error', text: 'Error connecting to server' })
    } finally {
      setLoading(false)
    }
  }, [selectedSectionId, selectedDate])

  const loadPendingRequests = async () => {
    try {
      const res = await fetch('/api/attendance/edit-request')
      if (res.ok) {
        const data = await res.json()
        setPendingRequests(data.requests || [])
      }
    } catch {
      // Ignored if user has no permission
    }
  }

  useEffect(() => {
    if (selectedSectionId) {
      loadAttendance()
    }
  }, [selectedSectionId, selectedDate, loadAttendance])

  // Handle local status change
  const handleStatusChange = (studentId: number, newStatus: string) => {
    setModifiedStatuses((prev) => ({
      ...prev,
      [studentId]: newStatus,
    }))
  }

  // Save manual changes
  const handleSaveManualChanges = async () => {
    const studentIds = Object.keys(modifiedStatuses).map(Number)
    if (studentIds.length === 0) return

    setSaving(true)
    setMessage(null)

    const payload = studentIds.map((id) => ({
      studentId: id,
      status: modifiedStatuses[id],
    }))

    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: selectedSectionId,
          date: selectedDate,
          attendances: payload,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: data.message || 'Attendance updated successfully' })
        setModifiedStatuses({})
        loadAttendance()
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save attendance' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error saving attendance' })
    } finally {
      setSaving(false)
    }
  }

  // Mark all unscanned students as Absent
  const handleMarkAllUnscannedAbsent = () => {
    setConfirmMarkAbsentOpen(true)
  }

  const executeMarkAllUnscannedAbsent = async () => {
    setSaving(true)
    setMessage(null)

    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: selectedSectionId,
          date: selectedDate,
          action: 'mark_unscanned_absent',
        }),
      })

      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: data.message })
        loadAttendance()
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to mark unscanned as absent' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error processing request' })
    } finally {
      setSaving(false)
      setConfirmMarkAbsentOpen(false)
    }
  }

  // Submit edit request
  const handleSubmitEditRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editModalStudent || !editModalStudent.attendance) return

    setSubmittingEdit(true)
    try {
      const res = await fetch('/api/attendance/edit-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attendanceId: editModalStudent.attendance.id,
          targetStatus: requestedStatus,
          reason: editReason,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: data.message })
        setEditModalStudent(null)
        setEditReason('')
        loadAttendance()
        loadPendingRequests()
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to submit edit request' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error submitting request' })
    } finally {
      setSubmittingEdit(false)
    }
  }

  // Headmaster approve/reject
  const handleApproveReject = async (attendanceId: number, action: 'approve' | 'reject') => {
    try {
      const res = await fetch('/api/attendance/edit-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attendanceId, action }),
      })
      const data = await res.json()
      if (res.ok) {
        setMessage({ type: 'success', text: data.message })
        loadPendingRequests()
        loadAttendance()
      } else {
        setMessage({ type: 'error', text: data.error || 'Action failed' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Error updating request' })
    }
  }

  const selectedClass = classes.find((c) => c.id === selectedClassId)
  const hasUnsavedChanges = Object.keys(modifiedStatuses).length > 0

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card p-6 rounded-card border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary-tint text-primary rounded-[10px] border border-primary/20">
              <CalendarCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-heading text-2xl font-bold text-foreground tracking-tight">Student Attendance Register</h1>
              <p className="text-xs text-secondary mt-0.5">Live section register, QR scanning, and manual status recording</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="primary" asChild>
            <Link href={`/attendance/scanner?sectionId=${selectedSectionId || ''}`}>
              <QrCode className="w-4 h-4 mr-1.5" />
              <span>Open QR Scanner</span>
            </Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/attendance/reports">
              <History className="w-4 h-4 mr-1.5" />
              <span>Reports</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Filter & Controls Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted" />
            <span className="text-xs font-semibold text-secondary uppercase">Filters:</span>
          </div>

          {/* Date Picker */}
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-auto h-9 text-xs"
          />

          {/* Class Select */}
          <Select
            value={selectedClassId}
            onChange={(e) => handleClassChange(Number(e.target.value))}
            className="w-auto h-9 text-xs"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                Class: {cls.name}
              </option>
            ))}
          </Select>

          {/* Section Select */}
          <Select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(Number(e.target.value))}
            className="w-auto h-9 text-xs"
          >
            {selectedClass?.sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                Section: {sec.name}
              </option>
            ))}
          </Select>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          {summary && summary.unmarked > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={handleMarkAllUnscannedAbsent}
              disabled={saving}
            >
              <FileCheck2 className="w-4 h-4 mr-1.5" />
              <span>Mark {summary.unmarked} Unscanned Absent</span>
            </Button>
          )}

          {hasUnsavedChanges && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveManualChanges}
              isLoading={saving}
            >
              <Save className="w-4 h-4 mr-1.5" />
              <span>Save ({Object.keys(modifiedStatuses).length})</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Alert Notification */}
      {message && (
        <div
          className={`p-3.5 rounded-card flex items-center justify-between text-xs font-medium border ${
            message.type === 'success'
              ? 'bg-success-tint text-success border-emerald-200'
              : 'bg-danger-tint text-danger border-rose-200'
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-muted hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            title="Total"
            value={summary.total}
            icon={Users}
            accent="neutral"
            subtitle="Enrolled roster"
          />
          <KpiCard
            title="Present"
            value={summary.present}
            icon={CheckCircle2}
            accent="emerald"
            subtitle="Marked on time"
          />
          <KpiCard
            title="Late"
            value={summary.late}
            icon={Clock}
            accent="amber"
            subtitle="Arrived late"
          />
          <KpiCard
            title="Absent"
            value={summary.absent}
            icon={XCircle}
            accent="rose"
            subtitle="Unexcused"
          />
          <KpiCard
            title="Leave"
            value={summary.leave}
            icon={UserCheck}
            accent="sky"
            subtitle="Authorized"
          />
          <KpiCard
            title="Rate"
            value={summary.attendanceRate}
            suffix="%"
            progress={summary.attendanceRate}
            accent="indigo"
            subtitle="Attendance rate"
            flipBack={
              <div className="space-y-1.5 h-full flex flex-col justify-center">
                <p className="font-heading font-bold text-foreground text-xs uppercase tracking-wider mb-0.5">
                  Daily Breakdown
                </p>
                <div className="grid grid-cols-2 gap-1 text-xs tabular-nums">
                  <div className="text-emerald-700">Present: <strong>{summary.present}</strong></div>
                  <div className="text-amber-700">Late: <strong>{summary.late}</strong></div>
                  <div className="text-rose-700">Absent: <strong>{summary.absent}</strong></div>
                  <div className="text-sky-700">Leave: <strong>{summary.leave}</strong></div>
                </div>
              </div>
            }
          />
        </div>
      )}

      {/* Pending Edit Requests Banner (For Headmaster / Admin) */}
      {pendingRequests.length > 0 && (
        <div className="bg-warning-tint border border-amber-200 rounded-card p-4 shadow-xs">
          <div className="flex items-center gap-2 text-amber-900 font-semibold mb-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span className="font-heading text-sm">Pending Attendance Edit Requests ({pendingRequests.length})</span>
          </div>
          <div className="space-y-2">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="bg-card p-3 rounded-[10px] border border-amber-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-semibold text-foreground">{req.student.name}</span>{' '}
                  <span className="text-secondary">(Roll #{req.student.rollNumber}, {req.section.class.name}-{req.section.name})</span>
                  <div className="text-amber-800 mt-0.5">
                    <strong>Reason:</strong> {req.editReason}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleApproveReject(req.id, 'approve')}
                    className="bg-emerald-600 hover:bg-emerald-700 text-xs py-1"
                  >
                    <Check className="w-3.5 h-3.5 mr-1" /> Approve
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleApproveReject(req.id, 'reject')}
                    className="text-xs py-1"
                  >
                    <X className="w-3.5 h-3.5 mr-1" /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Student Attendance Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-secondary text-xs">Loading student attendance records...</div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center text-secondary text-xs">No active students found in this section.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-border text-secondary font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4 w-16 text-center">Roll #</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Status & Action</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((row) => {
                  const currentStatus = modifiedStatuses[row.student.id] || row.status
                  const isModified = !!modifiedStatuses[row.student.id]

                  return (
                    <tr
                      key={row.student.id}
                      className={`hover:bg-slate-50/50 transition-colors ${
                        isModified ? 'bg-amber-50/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-foreground text-center">
                        {row.student.rollNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center font-bold text-secondary overflow-hidden shrink-0 border border-border">
                            {row.student.photoUrl ? (
                              <Image
                                src={privatePhotoUrl(row.student.photoUrl)}
                                unoptimized
                                alt={row.student.name}
                                width={36}
                                height={36}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              row.student.name.charAt(0)
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground">{row.student.name}</div>
                            <div className="text-secondary">S/O {row.student.fatherName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex rounded-[8px] p-0.5 bg-slate-100 border border-border gap-1">
                          {(['Present', 'Late', 'Absent', 'Leave'] as const).map((st) => {
                            const isSelected = currentStatus === st
                            let activeClass = ''
                            if (isSelected) {
                              if (st === 'Present') activeClass = 'bg-emerald-600 text-white shadow-xs'
                              else if (st === 'Late') activeClass = 'bg-amber-500 text-white shadow-xs'
                              else if (st === 'Absent') activeClass = 'bg-rose-600 text-white shadow-xs'
                              else if (st === 'Leave') activeClass = 'bg-sky-600 text-white shadow-xs'
                            } else {
                              activeClass = 'text-secondary hover:text-foreground hover:bg-slate-200/60'
                            }

                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleStatusChange(row.student.id, st)}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-[6px] transition-all cursor-pointer ${activeClass}`}
                              >
                                {st}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {row.method ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              row.method === 'qr'
                                ? 'bg-primary-tint text-primary border border-primary/20'
                                : 'bg-slate-100 text-secondary border border-border'
                            }`}
                          >
                            {row.method === 'qr' ? <QrCode className="w-3 h-3" /> : null}
                            {row.method.toUpperCase()}
                          </span>
                        ) : (
                          <span className="text-xs text-muted font-mono">Unmarked</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-secondary">
                        {row.isLate && (
                          <span className="text-amber-600 font-medium block">
                            Late: {row.lateMinutes ? `${row.lateMinutes} mins` : 'After Cutoff'}
                          </span>
                        )}
                        {row.markedBy && <span>Marked by: {row.markedBy}</span>}
                        {row.editReason && (
                          <span className="block text-amber-700 italic text-xs mt-0.5">
                            {row.editReason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.attendance ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditModalStudent(row)
                              setRequestedStatus(row.status === 'Present' ? 'Absent' : 'Present')
                              setEditReason('')
                            }}
                            className="text-xs font-medium text-primary hover:underline px-2.5 py-1 rounded-[6px] hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                        ) : (
                          <span className="text-xs text-muted">-</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Request Edit Modal */}
      {editModalStudent && editModalStudent.attendance && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card rounded-card max-w-md w-full p-6 shadow-float border border-border animate-in fade-in zoom-in-95 duration-150">
            <h3 className="font-heading text-lg font-bold text-foreground">Request Attendance Adjustment</h3>
            <p className="text-xs text-secondary mt-1">
              Adjust attendance record for <strong>{editModalStudent.student.name}</strong> (Roll #{editModalStudent.student.rollNumber}).
            </p>

            <form onSubmit={handleSubmitEditRequest} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">Target Status</label>
                <Select
                  value={requestedStatus}
                  onChange={(e) => setRequestedStatus(e.target.value)}
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Absent">Absent</option>
                  <option value="Leave">Leave</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">
                  Justification / Reason (Required)
                </label>
                <Textarea
                  required
                  rows={3}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Student arrived 15 mins late due to medical appointment..."
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEditModalStudent(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={submittingEdit}
                >
                  Submit Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Dialog for Mark All Unscanned Absent */}
      <ConfirmDialog
        open={confirmMarkAbsentOpen}
        onCancel={() => setConfirmMarkAbsentOpen(false)}
        title="Mark Unscanned Students Absent"
        description="Are you sure you want to mark all remaining unscanned students in this section as Absent? This will generate absent records for all pending roster entries."
        confirmText="Mark as Absent"
        variant="danger"
        onConfirm={executeMarkAllUnscannedAbsent}
      />
    </div>
  )
}
