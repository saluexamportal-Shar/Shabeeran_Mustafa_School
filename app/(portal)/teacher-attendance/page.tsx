'use client'

import { privatePhotoUrl } from '@/lib/photo-url'
import { useState, useEffect, useCallback } from 'react'
import {
  ClipboardList,
  QrCode,
  CheckCircle2,
  Clock,
  XCircle,
  FileCheck2,
  Save,
  Filter,
  UserCheck,
  X,
  History,
  Users,
  ShieldCheck,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import toast from 'react-hot-toast'
import {
  KpiCard,
  Card,
  Button,
  Input,
  Select,
  ConfirmDialog,
  StatusChip,
  Badge,
} from '@/components/ui'

type StaffMemberRow = {
  staff: {
    id: number
    staffCode: string
    name: string
    phone: string
    designation: string | null
    photoUrl: string | null
    qrToken: string
  }
  attendance: {
    id: number
    status: string
    method: string
    scannedBy: string | null
    createdAt: string
  } | null
  status: string
  method: string | null
  leaveInfo: {
    type: string
    reason: string | null
  } | null
}

type TeacherAttendanceSummary = {
  total: number
  present: number
  late: number
  absent: number
  leave: number
  unmarked: number
  attendanceRate: number
}

type MarkerItem = {
  id: number
  staffId: number
  staff: {
    id: number
    name: string
    staffCode: string
    designation: string | null
    phone: string
  }
  markerType: string
  startDate: string
  endDate: string
  isActive: boolean
}

export default function TeacherAttendanceRegisterPage() {
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [loading, setLoading] = useState(false)
  const [summary, setSummary] = useState<TeacherAttendanceSummary | null>(null)
  const [staffList, setStaffList] = useState<StaffMemberRow[]>([])
  const [modifiedStatuses, setModifiedStatuses] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)

  // Confirm dialogs
  const [confirmMarkAbsentOpen, setConfirmMarkAbsentOpen] = useState(false)

  // Marker modal
  const [markerModalOpen, setMarkerModalOpen] = useState(false)
  const [markers, setMarkers] = useState<MarkerItem[]>([])
  const [loadingMarkers, setLoadingMarkers] = useState(false)
  const [newMarkerStaffId, setNewMarkerStaffId] = useState<string>('')
  const [newMarkerType, setNewMarkerType] = useState<'teacher' | 'student'>('teacher')
  const [newMarkerStartDate, setNewMarkerStartDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [newMarkerEndDate, setNewMarkerEndDate] = useState<string>(() => {
    const nextMonth = new Date()
    nextMonth.setDate(nextMonth.getDate() + 30)
    return nextMonth.toISOString().split('T')[0]
  })
  const [assigningMarker, setAssigningMarker] = useState(false)

  // Load Daily Teacher Attendance
  const loadAttendance = useCallback(async () => {
    setLoading(true)
    setModifiedStatuses({})

    try {
      const res = await fetch(`/api/teacher-attendance?date=${selectedDate}`)
      if (res.ok) {
        const data = await res.json()
        setStaffList(data.staff || [])
        setSummary(data.summary || null)
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to load teacher attendance')
      }
    } catch {
      toast.error('Network error loading teacher attendance')
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  // Load Markers
  const loadMarkers = async () => {
    setLoadingMarkers(true)
    try {
      const res = await fetch('/api/teacher-attendance/markers')
      if (res.ok) {
        const data = await res.json()
        setMarkers(data.markers || [])
      }
    } catch {
      // Non-headmaster/admin will simply ignore
    } finally {
      setLoadingMarkers(false)
    }
  }

  useEffect(() => {
    loadAttendance()
  }, [loadAttendance])

  // Handle local status change
  const handleStatusChange = (staffId: number, newStatus: string) => {
    setModifiedStatuses((prev) => ({
      ...prev,
      [staffId]: newStatus,
    }))
  }

  // Save manual modifications
  const handleSaveManual = async () => {
    const staffIds = Object.keys(modifiedStatuses).map(Number)
    if (staffIds.length === 0) return

    setSaving(true)
    const payload = staffIds.map((id) => ({
      staffId: id,
      status: modifiedStatuses[id],
    }))

    try {
      const res = await fetch('/api/teacher-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedDate,
          attendances: payload,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(data.message || 'Staff attendance updated')
        setModifiedStatuses({})
        loadAttendance()
      } else {
        toast.error(data.error || 'Failed to save staff attendance')
      }
    } catch {
      toast.error('Network error saving attendance')
    } finally {
      setSaving(false)
    }
  }

  // Mark all unscanned teachers as Absent
  const executeMarkAllUnscannedAbsent = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/teacher-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedDate,
          action: 'mark_unscanned_absent',
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(data.message)
        loadAttendance()
      } else {
        toast.error(data.error || 'Failed to mark unscanned as absent')
      }
    } catch {
      toast.error('Error processing attendance')
    } finally {
      setSaving(false)
      setConfirmMarkAbsentOpen(false)
    }
  }

  // Assign a new marker
  const handleCreateMarker = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMarkerStaffId) return
    setAssigningMarker(true)

    try {
      const res = await fetch('/api/teacher-attendance/markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: newMarkerStaffId,
          markerType: newMarkerType,
          startDate: newMarkerStartDate,
          endDate: newMarkerEndDate,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(data.message)
        setNewMarkerStaffId('')
        loadMarkers()
      } else {
        toast.error(data.error || 'Failed to assign marker')
      }
    } catch {
      toast.error('Network error assigning marker')
    } finally {
      setAssigningMarker(false)
    }
  }

  // Delete marker assignment
  const handleDeleteMarker = async (id: number) => {
    try {
      const res = await fetch(`/api/teacher-attendance/markers?id=${id}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        toast.success('Marker assignment removed')
        loadMarkers()
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to remove marker')
      }
    } catch {
      toast.error('Error deleting marker')
    }
  }

  const hasUnsaved = Object.keys(modifiedStatuses).length > 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card p-6 rounded-card border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary-tint text-primary rounded-[10px] border border-primary/20">
              <ClipboardList className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-heading text-2xl font-bold text-foreground tracking-tight">
                Teacher Attendance Register
              </h1>
              <p className="text-xs text-secondary mt-0.5">
                Faculty daily register, gate check-in scanner, and marker authorization
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            onClick={() => {
              loadMarkers()
              setMarkerModalOpen(true)
            }}
          >
            <ShieldCheck className="w-4 h-4 mr-1.5" />
            <span>Manage Markers</span>
          </Button>

          <Button variant="primary" asChild>
            <Link href="/teacher-attendance/scanner">
              <QrCode className="w-4 h-4 mr-1.5" />
              <span>Gate Scanner</span>
            </Link>
          </Button>

          <Button variant="secondary" asChild>
            <Link href="/teacher-attendance/reports">
              <History className="w-4 h-4 mr-1.5" />
              <span>Reports</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted" />
            <span className="text-xs font-semibold text-secondary uppercase">Date:</span>
          </div>

          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-auto h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-3">
          {summary && summary.unmarked > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmMarkAbsentOpen(true)}
              disabled={saving}
            >
              <FileCheck2 className="w-4 h-4 mr-1.5" />
              <span>Mark {summary.unmarked} Unscanned Absent</span>
            </Button>
          )}

          {hasUnsaved && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveManual}
              isLoading={saving}
            >
              <Save className="w-4 h-4 mr-1.5" />
              <span>Save Changes ({Object.keys(modifiedStatuses).length})</span>
            </Button>
          )}
        </div>
      </Card>

      {/* KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            title="Total Faculty"
            value={summary.total}
            icon={Users}
            accent="neutral"
            subtitle="Active staff members"
          />
          <KpiCard
            title="Present"
            value={summary.present}
            icon={CheckCircle2}
            accent="emerald"
            subtitle="Checked in on time"
          />
          <KpiCard
            title="Late"
            value={summary.late}
            icon={Clock}
            accent="amber"
            subtitle="Arrived after cutoff"
          />
          <KpiCard
            title="Absent"
            value={summary.absent}
            icon={XCircle}
            accent="rose"
            subtitle="Unexcused absence"
          />
          <KpiCard
            title="On Leave"
            value={summary.leave}
            icon={UserCheck}
            accent="sky"
            subtitle="Approved leave"
          />
          <KpiCard
            title="Rate"
            value={summary.attendanceRate}
            suffix="%"
            progress={summary.attendanceRate}
            accent="indigo"
            subtitle="Faculty turn-out"
          />
        </div>
      )}

      {/* Teacher Attendance Roster Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-secondary">Loading faculty attendance records...</div>
        ) : staffList.length === 0 ? (
          <div className="p-12 text-center text-xs text-secondary">No active staff members found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-border text-secondary font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Daily Status</th>
                  <th className="py-3 px-4">Method & Source</th>
                  <th className="py-3 px-4 text-right">Quick Mark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {staffList.map((row) => {
                  const currentStatus = modifiedStatuses[row.staff.id] || row.status
                  const isModified = !!modifiedStatuses[row.staff.id]

                  return (
                    <tr
                      key={row.staff.id}
                      className={`hover:bg-slate-50/50 transition-colors ${
                        isModified ? 'bg-amber-50/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center font-bold text-secondary overflow-hidden shrink-0 border border-border">
                            {row.staff.photoUrl ? (
                              <Image
                                src={privatePhotoUrl(row.staff.photoUrl)}
                                unoptimized
                                alt={row.staff.name}
                                width={36}
                                height={36}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              row.staff.name.charAt(0)
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground">{row.staff.name}</div>
                            <div className="text-secondary font-mono">{row.staff.staffCode}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-secondary">
                        <span className="font-medium text-foreground">{row.staff.designation || 'Faculty Member'}</span>
                        <div className="text-muted font-mono">{row.staff.phone}</div>
                      </td>

                      <td className="py-3 px-4">
                        <StatusChip
                          status={currentStatus.toLowerCase() as 'present' | 'absent' | 'late' | 'leave'}
                          label={currentStatus}
                        />
                        {row.leaveInfo && (
                          <div className="text-sky-700 mt-1 italic">
                            Approved {row.leaveInfo.type} Leave
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {row.method ? (
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                row.method === 'qr'
                                  ? 'bg-primary-tint text-primary border border-primary/20'
                                  : 'bg-slate-100 text-secondary border border-border'
                              }`}
                            >
                              {row.method === 'qr' && <QrCode className="w-3 h-3" />}
                              {row.method.toUpperCase()}
                            </span>
                            {row.attendance?.scannedBy && (
                              <div className="text-muted text-[11px]">
                                Marker: {row.attendance.scannedBy}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted font-mono">Unmarked</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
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
                                onClick={() => handleStatusChange(row.staff.id, st)}
                                className={`px-2 py-0.5 text-xs font-semibold rounded-[6px] transition-all cursor-pointer ${activeClass}`}
                              >
                                {st}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Marker Management Modal */}
      {markerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card rounded-card max-w-2xl w-full p-6 shadow-float border border-border animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-primary" />
                <h3 className="font-heading text-lg font-bold text-foreground">
                  Attendance Marker Assignments
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMarkerModalOpen(false)}
                className="p-1.5 rounded-[8px] text-muted hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto py-4 space-y-6 flex-1 pr-1">
              {/* Assign New Marker Form */}
              <form onSubmit={handleCreateMarker} className="p-4 rounded-card bg-slate-50 border border-border space-y-4">
                <h4 className="font-heading text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-primary" />
                  Assign New Attendance Marker
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-secondary font-medium mb-1">Staff Member</label>
                    <Select
                      value={newMarkerStaffId}
                      onChange={(e) => setNewMarkerStaffId(e.target.value)}
                      required
                    >
                      <option value="">Select Faculty / Staff</option>
                      {staffList.map((s) => (
                        <option key={s.staff.id} value={s.staff.id}>
                          {s.staff.name} ({s.staff.designation || 'Staff'})
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label className="block text-secondary font-medium mb-1">Marker Scope</label>
                    <Select
                      value={newMarkerType}
                      onChange={(e) => setNewMarkerType(e.target.value as 'teacher' | 'student')}
                    >
                      <option value="teacher">Faculty & Teacher Gate Scanner</option>
                      <option value="student">Student Class Scanner</option>
                    </Select>
                  </div>

                  <div>
                    <label className="block text-secondary font-medium mb-1">Start Date</label>
                    <Input
                      type="date"
                      value={newMarkerStartDate}
                      onChange={(e) => setNewMarkerStartDate(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-secondary font-medium mb-1">End Date</label>
                    <Input
                      type="date"
                      value={newMarkerEndDate}
                      onChange={(e) => setNewMarkerEndDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button type="submit" variant="primary" size="sm" isLoading={assigningMarker}>
                    <Plus className="w-4 h-4 mr-1" />
                    Authorize Marker
                  </Button>
                </div>
              </form>

              {/* Existing Active Markers List */}
              <div className="space-y-3">
                <h4 className="font-heading text-xs font-bold text-foreground uppercase tracking-wider">
                  Active & Past Authorizations ({markers.length})
                </h4>

                {loadingMarkers ? (
                  <p className="text-xs text-muted">Loading markers...</p>
                ) : markers.length === 0 ? (
                  <p className="text-xs text-muted">No attendance markers currently configured.</p>
                ) : (
                  <div className="space-y-2">
                    {markers.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-card border border-border bg-card flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary-tint text-primary font-bold flex items-center justify-center shrink-0">
                            {m.staff.name.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-foreground">{m.staff.name}</span>
                              <Badge variant={m.isActive ? 'success' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                {m.isActive ? 'Active' : 'Expired'}
                              </Badge>
                            </div>
                            <div className="text-secondary mt-0.5">
                              {m.markerType === 'teacher' ? 'Faculty Gate Scanner' : 'Student Scanner'}{' '}
                              • {m.startDate} to {m.endDate}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteMarker(m.id)}
                          className="p-1.5 text-danger hover:bg-rose-50 rounded-[6px] transition-colors cursor-pointer"
                          title="Revoke Assignment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-border flex justify-end">
              <Button variant="secondary" onClick={() => setMarkerModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Dialog for Mark Unscanned Absent */}
      <ConfirmDialog
        open={confirmMarkAbsentOpen}
        onCancel={() => setConfirmMarkAbsentOpen(false)}
        title="Mark Unscanned Teachers Absent"
        description="Are you sure you want to mark all remaining unscanned teachers as Absent for today? This will create unexcused absence records."
        confirmText="Mark as Absent"
        variant="danger"
        onConfirm={executeMarkAllUnscannedAbsent}
      />
    </div>
  )
}

