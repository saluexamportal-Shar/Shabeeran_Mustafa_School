'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Calendar,
  Clock,
  Printer,
  Plus,
  Trash2,
  AlertTriangle,
  UserCheck,
  GraduationCap,
  Sparkles,
  BookOpen,
  Coffee,
  X,
  ChevronRight,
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
} from '@/components/ui'
import { DEFAULT_PERIODS, DAYS_OF_WEEK, getDayName, getPeriodConfig } from '@/lib/timetable'

type Role = 'admin' | 'headmaster' | 'accountant' | 'teacher' | 'parent' | 'student' | 'attendanceMarker'

interface SessionUser {
  id: string
  name?: string
  role: Role
  staffId?: number | null
  studentId?: number | null
  familyId?: number | null
}

interface ClassItem {
  id: number
  name: string
  sections: { id: number; name: string }[]
}

interface SubjectItem {
  id: number
  name: string
  code?: string | null
}

interface StaffItem {
  id: number
  staffCode: string
  name: string
  designation?: string | null
  phone: string
}

interface TimetableSlotData {
  id: number
  classId: number
  sectionId: number
  subjectId: number
  staffId: number
  dayOfWeek: number
  period: number
  startTime: string
  endTime: string
  academicYear: string
  class: { id: number; name: string }
  section: { id: number; name: string }
  subject: { id: number; name: string; code?: string | null }
  staff: { id: number; name: string; staffCode: string; designation?: string | null }
}

export default function TimetablePage() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loadingUser, setLoadingUser] = useState(true)

  // Filters & View State
  const [viewMode, setViewMode] = useState<'class' | 'teacher'>('class')
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [subjects, setSubjects] = useState<SubjectItem[]>([])
  const [staffList, setStaffList] = useState<StaffItem[]>([])

  const [selectedClassId, setSelectedClassId] = useState<number | ''>('')
  const [selectedSectionId, setSelectedSectionId] = useState<number | ''>('')
  const [selectedStaffId, setSelectedStaffId] = useState<number | ''>('')

  // Timetable Data
  const [slots, setSlots] = useState<TimetableSlotData[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [weeklyLoad, setWeeklyLoad] = useState<number>(0)

  // Slot Edit/Create Modal State
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedDay, setSelectedDay] = useState<number>(1)
  const [selectedPeriod, setSelectedPeriod] = useState<number>(1)
  const [activeSlot, setActiveSlot] = useState<TimetableSlotData | null>(null)

  // Modal Form Inputs
  const [formClassId, setFormClassId] = useState<number | ''>('')
  const [formSectionId, setFormSectionId] = useState<number | ''>('')
  const [formSubjectId, setFormSubjectId] = useState<number | ''>('')
  const [formStaffId, setFormStaffId] = useState<number | ''>('')
  const [savingSlot, setSavingSlot] = useState(false)
  const [conflictError, setConflictError] = useState<string | null>(null)

  // Delete Confirm Dialog State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [slotToDelete, setSlotToDelete] = useState<number | null>(null)
  const [deletingSlot, setDeletingSlot] = useState(false)

  // Load Session User
  useEffect(() => {
    fetch('/api/auth/session')
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) {
          setUser(d.user)
          if (d.user.role === 'teacher' && d.user.staffId) {
            setViewMode('teacher')
            setSelectedStaffId(d.user.staffId)
          }
        }
        setLoadingUser(false)
      })
      .catch((err) => {
        console.error(err)
        setLoadingUser(false)
      })
  }, [])

  // Load Reference Data: Classes, Subjects, Staff
  useEffect(() => {
    // Fetch classes
    fetch('/api/classes')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setClasses(data)
          if (data.length > 0) {
            setSelectedClassId(data[0].id)
            if (data[0].sections?.length > 0) {
              setSelectedSectionId(data[0].sections[0].id)
            }
          }
        }
      })
      .catch(console.error)

    // Fetch subjects
    fetch('/api/subjects')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setSubjects(data)
      })
      .catch(console.error)

    // Fetch staff
    fetch('/api/staff')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setStaffList(data)
      })
      .catch(console.error)
  }, [])

  // Fetch Timetable Slots
  const fetchTimetable = useCallback(async () => {
    if (viewMode === 'class' && !selectedSectionId) {
      setSlots([])
      return
    }
    if (viewMode === 'teacher' && !selectedStaffId) {
      setSlots([])
      return
    }

    setLoadingSlots(true)
    try {
      const url =
        viewMode === 'class'
          ? `/api/timetable?classId=${selectedClassId}&sectionId=${selectedSectionId}`
          : `/api/timetable?staffId=${selectedStaffId}`

      const res = await fetch(url)
      const data = await res.json()
      if (res.ok) {
        setSlots(data.slots || [])
        setWeeklyLoad(data.weeklyTeachingPeriods || (data.slots ? data.slots.length : 0))
      } else {
        toast.error(data.error || 'Failed to load timetable')
      }
    } catch {
      toast.error('Network error loading timetable')
    } finally {
      setLoadingSlots(false)
    }
  }, [viewMode, selectedClassId, selectedSectionId, selectedStaffId])

  useEffect(() => {
    fetchTimetable()
  }, [fetchTimetable])

  // Can manage slots (Admin & Headmaster only)
  const canManage = user?.role === 'admin' || user?.role === 'headmaster'

  // Map slots for fast grid lookup: key = `${dayOfWeek}-${period}`
  const slotGrid = useMemo(() => {
    const map = new Map<string, TimetableSlotData>()
    slots.forEach((s) => {
      map.set(`${s.dayOfWeek}-${s.period}`, s)
    })
    return map
  }, [slots])

  // Available sections for chosen class
  const availableSections = useMemo(() => {
    if (!selectedClassId) return []
    const c = classes.find((item) => item.id === Number(selectedClassId))
    return c?.sections || []
  }, [classes, selectedClassId])

  // Available sections in Modal
  const modalAvailableSections = useMemo(() => {
    if (!formClassId) return []
    const c = classes.find((item) => item.id === Number(formClassId))
    return c?.sections || []
  }, [classes, formClassId])

  // Open Edit/Create Modal
  const handleOpenSlotModal = (day: number, period: number) => {
    if (!canManage) return

    const existing = slotGrid.get(`${day}-${period}`) || null
    setSelectedDay(day)
    setSelectedPeriod(period)
    setActiveSlot(existing)
    setConflictError(null)

    if (existing) {
      setFormClassId(existing.classId)
      setFormSectionId(existing.sectionId)
      setFormSubjectId(existing.subjectId)
      setFormStaffId(existing.staffId)
    } else {
      if (viewMode === 'class') {
        setFormClassId(Number(selectedClassId) || (classes[0]?.id ?? ''))
        setFormSectionId(Number(selectedSectionId) || (availableSections[0]?.id ?? ''))
        setFormSubjectId(subjects[0]?.id ?? '')
        setFormStaffId(staffList[0]?.id ?? '')
      } else {
        setFormClassId(classes[0]?.id ?? '')
        setFormSectionId(classes[0]?.sections[0]?.id ?? '')
        setFormSubjectId(subjects[0]?.id ?? '')
        setFormStaffId(Number(selectedStaffId) || (staffList[0]?.id ?? ''))
      }
    }

    setModalOpen(true)
  }

  // Save Timetable Slot
  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formClassId || !formSectionId || !formSubjectId || !formStaffId) {
      toast.error('Please select Class, Section, Subject, and Faculty')
      return
    }

    setSavingSlot(true)
    setConflictError(null)

    try {
      const periodConfig = getPeriodConfig(selectedPeriod)
      const payload = {
        id: activeSlot?.id,
        classId: Number(formClassId),
        sectionId: Number(formSectionId),
        subjectId: Number(formSubjectId),
        staffId: Number(formStaffId),
        dayOfWeek: selectedDay,
        period: selectedPeriod,
        startTime: periodConfig?.startTime || '08:00',
        endTime: periodConfig?.endTime || '08:45',
      }

      const res = await fetch('/api/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 409) {
          setConflictError(data.error)
          toast.error('Scheduling Conflict Detected')
        } else {
          toast.error(data.error || 'Failed to save period slot')
        }
        return
      }

      toast.success(activeSlot ? 'Period slot updated' : 'Period assigned successfully')
      setModalOpen(false)
      fetchTimetable()
    } catch {
      toast.error('Network error saving timetable slot')
    } finally {
      setSavingSlot(false)
    }
  }

  // Confirm and Delete Slot
  const handleDeleteSlot = async () => {
    if (!slotToDelete) return
    setDeletingSlot(true)
    try {
      const res = await fetch(`/api/timetable/${slotToDelete}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (res.ok) {
        toast.success('Period assignment cleared')
        setDeleteConfirmOpen(false)
        setSlotToDelete(null)
        setModalOpen(false)
        fetchTimetable()
      } else {
        toast.error(data.error || 'Failed to delete slot')
      }
    } catch {
      toast.error('Network error deleting slot')
    } finally {
      setDeletingSlot(false)
    }
  }

  // Download PDF Trigger
  const handleDownloadPdf = () => {
    let url = ''
    if (viewMode === 'class') {
      if (!selectedSectionId) {
        toast.error('Please select a class and section to print')
        return
      }
      url = `/api/timetable/pdf?classId=${selectedClassId}&sectionId=${selectedSectionId}`
    } else {
      if (!selectedStaffId) {
        toast.error('Please select a faculty member to print')
        return
      }
      url = `/api/timetable/pdf?staffId=${selectedStaffId}`
    }

    window.open(url, '_blank')
  }

  // Color mapper for subject pills
  const getSubjectColor = (subjectName: string) => {
    const s = subjectName.toLowerCase()
    if (s.includes('math')) return 'bg-blue-50 text-blue-700 border-blue-200'
    if (s.includes('eng')) return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    if (s.includes('sci') || s.includes('phy') || s.includes('chem') || s.includes('bio'))
      return 'bg-violet-50 text-violet-700 border-violet-200'
    if (s.includes('urdu') || s.includes('sindh'))
      return 'bg-amber-50 text-amber-700 border-amber-200'
    if (s.includes('islam') || s.includes('quran'))
      return 'bg-teal-50 text-teal-700 border-teal-200'
    if (s.includes('comp') || s.includes('it'))
      return 'bg-indigo-50 text-indigo-700 border-indigo-200'
    return 'bg-slate-50 text-slate-700 border-slate-200'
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
        title="Weekly Academic Timetable"
        description="Comprehensive schedule matrix, automated conflict prevention, faculty workloads & printable PDF gazettes"
        icon={Calendar}
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleDownloadPdf}
              className="gap-2 shadow-xs"
              disabled={
                (viewMode === 'class' && !selectedSectionId) ||
                (viewMode === 'teacher' && !selectedStaffId)
              }
            >
              <Printer className="w-4 h-4 text-secondary" />
              <span>Print Official PDF</span>
            </Button>
          </div>
        }
      />

      {/* KPI & Metric Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Active Schedule"
          value={viewMode === 'class' ? 'Class Matrix' : 'Faculty Workload'}
          subtitle={
            viewMode === 'class'
              ? `Viewing Section ${classes.find((c) => c.id === Number(selectedClassId))?.name || ''}`
              : `Teacher: ${staffList.find((s) => s.id === Number(selectedStaffId))?.name || 'Assigned'}`
          }
          iconName="students"
        />
        <KpiCard
          title="Teaching Periods / Wk"
          value={slots.length}
          subtitle={viewMode === 'class' ? 'Periods scheduled in this section' : 'Faculty assigned weekly load'}
          iconName="staff"
        />
        <KpiCard
          title="Daily Average"
          value={`${(slots.length / 6).toFixed(1)}`}
          subtitle="Periods per working day (Mon–Sat)"
          iconName="calendar"
        />
        <KpiCard
          title="Unassigned Slots"
          value={Math.max(0, 48 - slots.length)}
          subtitle="Open periods available for allocation"
          iconName="clock"
        />
      </div>

      {/* Control Card: View Mode Switcher & Filters */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* View Mode Switcher (Tab pills) */}
            <div className="flex items-center p-1 bg-slate-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setViewMode('class')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'class'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-secondary hover:text-foreground'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Class Timetable</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('teacher')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'teacher'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-secondary hover:text-foreground'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>Teacher Workload</span>
              </button>
            </div>

            {/* Filter Selects */}
            <div className="flex flex-wrap items-center gap-3">
              {viewMode === 'class' ? (
                <>
                  <div className="w-40 sm:w-48">
                    <Select
                      value={selectedClassId}
                      onChange={(e) => {
                        const val = e.target.value
                        setSelectedClassId(val ? Number(val) : '')
                        const c = classes.find((item) => item.id === Number(val))
                        if (c?.sections?.length) {
                          setSelectedSectionId(c.sections[0].id)
                        } else {
                          setSelectedSectionId('')
                        }
                      }}
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Class {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="w-36 sm:w-44">
                    <Select
                      value={selectedSectionId}
                      onChange={(e) => {
                        const val = e.target.value
                        setSelectedSectionId(val ? Number(val) : '')
                      }}
                    >
                      {availableSections.map((s) => (
                        <option key={s.id} value={s.id}>
                          Section {s.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              ) : (
                <div className="w-64 sm:w-72">
                  <Select
                    value={selectedStaffId}
                    onChange={(e) => {
                      const val = e.target.value
                      setSelectedStaffId(val ? Number(val) : '')
                    }}
                  >
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.designation || s.staffCode})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {canManage && (
                <Badge variant="outline" className="hidden sm:inline-flex items-center gap-1.5 py-1">
                  <Sparkles className="w-3 h-3 text-indigo-600" />
                  <span>Click any cell to assign or edit</span>
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Timetable Grid */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold">
                {viewMode === 'class'
                  ? `Weekly Schedule — Class ${classes.find((c) => c.id === Number(selectedClassId))?.name || ''} (${availableSections.find((s) => s.id === Number(selectedSectionId))?.name || 'Section'})`
                  : `Personal Schedule — ${staffList.find((s) => s.id === Number(selectedStaffId))?.name || 'Faculty Member'}`}
              </CardTitle>
              <CardDescription className="text-xs">
                Monday through Saturday • 8 Academic Periods daily • 11:00 AM Recess
              </CardDescription>
            </div>
            {weeklyLoad > 0 && (
              <Badge variant="info">
                {weeklyLoad} Periods / Week
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {loadingSlots ? (
            <div className="p-8 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : (
            <div className="min-w-[900px]">
              <table className="w-full border-collapse text-left text-xs">
                {/* Table Header: Period Columns */}
                <thead>
                  <tr className="bg-slate-100/80 border-b border-border text-foreground font-semibold">
                    <th className="p-3 w-28 border-r border-border font-bold">Working Day</th>
                    {/* Periods 1 to 4 */}
                    {DEFAULT_PERIODS.slice(0, 4).map((p) => (
                      <th key={p.period} className="p-2.5 border-r border-border text-center">
                        <div className="font-bold text-foreground">{p.label}</div>
                        <div className="text-[11px] font-normal text-secondary">
                          {p.startTime}–{p.endTime}
                        </div>
                      </th>
                    ))}

                    {/* Break / Recess Column */}
                    <th className="p-2.5 w-20 border-r border-border text-center bg-slate-200/60 text-secondary">
                      <div className="flex items-center justify-center gap-1 font-bold">
                        <Coffee className="w-3.5 h-3.5" />
                        <span>Break</span>
                      </div>
                      <div className="text-[11px] font-normal">11:00–11:30</div>
                    </th>

                    {/* Periods 5 to 8 */}
                    {DEFAULT_PERIODS.slice(4, 8).map((p) => (
                      <th key={p.period} className="p-2.5 border-r border-border text-center">
                        <div className="font-bold text-foreground">{p.label}</div>
                        <div className="text-[11px] font-normal text-secondary">
                          {p.startTime}–{p.endTime}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                {/* Table Body: Days x Periods */}
                <tbody className="divide-y divide-border">
                  {DAYS_OF_WEEK.map((day) => (
                    <tr key={day.day} className="hover:bg-slate-50/50 transition-colors">
                      {/* Day Label */}
                      <td className="p-3 border-r border-border font-bold text-foreground bg-slate-50/60">
                        {day.name}
                      </td>

                      {/* Periods 1 to 4 */}
                      {[1, 2, 3, 4].map((pNum) => {
                        const slot = slotGrid.get(`${day.day}-${pNum}`)
                        return (
                          <td
                            key={pNum}
                            onClick={() => handleOpenSlotModal(day.day, pNum)}
                            className={`p-2 border-r border-border align-top transition-all ${
                              canManage ? 'cursor-pointer hover:bg-indigo-50/40' : ''
                            } ${slot ? 'bg-card' : 'bg-slate-50/20'}`}
                          >
                            {slot ? (
                              <div
                                className={`p-2 rounded-lg border shadow-2xs space-y-1 transition-all ${getSubjectColor(
                                  slot.subject.name
                                )}`}
                              >
                                <div className="font-bold leading-tight truncate">
                                  {slot.subject.name}
                                </div>
                                <div className="flex items-center justify-between text-[11px] opacity-90 truncate">
                                  <span>
                                    {viewMode === 'class'
                                      ? slot.staff.name
                                      : `${slot.class.name}-${slot.section.name}`}
                                  </span>
                                  {canManage && (
                                    <span className="text-[10px] opacity-60">✎</span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="h-14 flex items-center justify-center rounded-md border border-dashed border-border/80 text-muted hover:border-indigo-300 hover:text-indigo-600 transition-colors">
                                {canManage ? (
                                  <div className="flex items-center gap-1 text-[11px] font-medium">
                                    <Plus className="w-3 h-3" />
                                    <span>Assign</span>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Free</span>
                                )}
                              </div>
                            )}
                          </td>
                        )
                      })}

                      {/* Recess Column */}
                      <td className="p-2 border-r border-border text-center bg-slate-100/60 text-secondary align-middle">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                          Recess
                        </span>
                      </td>

                      {/* Periods 5 to 8 */}
                      {[5, 6, 7, 8].map((pNum) => {
                        const slot = slotGrid.get(`${day.day}-${pNum}`)
                        return (
                          <td
                            key={pNum}
                            onClick={() => handleOpenSlotModal(day.day, pNum)}
                            className={`p-2 border-r border-border align-top transition-all ${
                              canManage ? 'cursor-pointer hover:bg-indigo-50/40' : ''
                            } ${slot ? 'bg-card' : 'bg-slate-50/20'}`}
                          >
                            {slot ? (
                              <div
                                className={`p-2 rounded-lg border shadow-2xs space-y-1 transition-all ${getSubjectColor(
                                  slot.subject.name
                                )}`}
                              >
                                <div className="font-bold leading-tight truncate">
                                  {slot.subject.name}
                                </div>
                                <div className="flex items-center justify-between text-[11px] opacity-90 truncate">
                                  <span>
                                    {viewMode === 'class'
                                      ? slot.staff.name
                                      : `${slot.class.name}-${slot.section.name}`}
                                  </span>
                                  {canManage && (
                                    <span className="text-[10px] opacity-60">✎</span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="h-14 flex items-center justify-center rounded-md border border-dashed border-border/80 text-muted hover:border-indigo-300 hover:text-indigo-600 transition-colors">
                                {canManage ? (
                                  <div className="flex items-center gap-1 text-[11px] font-medium">
                                    <Plus className="w-3 h-3" />
                                    <span>Assign</span>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Free</span>
                                )}
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Interactive Slot Modal for Admins & Headmasters */}
      {modalOpen && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-card w-full max-w-lg rounded-card shadow-float border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-foreground">
                  {activeSlot ? 'Edit Scheduled Period' : 'Assign Timetable Period'}
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  {getDayName(selectedDay)} • Period {selectedPeriod} (
                  {getPeriodConfig(selectedPeriod)?.startTime}–{getPeriodConfig(selectedPeriod)?.endTime})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-slate-200/60 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveSlot} className="p-6 space-y-4">
              {/* Conflict Alert Banner */}
              {conflictError && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <span className="font-bold">Scheduling Conflict: </span>
                    {conflictError}
                  </div>
                </div>
              )}

              {/* Class & Section Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Academic Class <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={formClassId}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormClassId(val ? Number(val) : '')
                      const c = classes.find((item) => item.id === Number(val))
                      if (c?.sections?.length) {
                        setFormSectionId(c.sections[0].id)
                      } else {
                        setFormSectionId('')
                      }
                    }}
                  >
                    <option value="">Select Class</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Section <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={formSectionId}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormSectionId(val ? Number(val) : '')
                    }}
                  >
                    <option value="">Select Section</option>
                    {modalAvailableSections.map((s) => (
                      <option key={s.id} value={s.id}>
                        Section {s.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Subject Selection */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Subject Curriculum <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={formSubjectId}
                  onChange={(e) => {
                    const val = e.target.value
                    setFormSubjectId(val ? Number(val) : '')
                  }}
                >
                  <option value="">Select Subject</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} {sub.code ? `(${sub.code})` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              {/* Faculty Teacher Selection */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Assigned Teacher / Faculty <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={formStaffId}
                  onChange={(e) => {
                    const val = e.target.value
                    setFormStaffId(val ? Number(val) : '')
                  }}
                >
                  <option value="">Select Faculty Member</option>
                  {staffList.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} — {st.designation || st.staffCode}
                    </option>
                  ))}
                </Select>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 flex items-center justify-between border-t border-border">
                {activeSlot ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setSlotToDelete(activeSlot.id)
                      setDeleteConfirmOpen(true)
                    }}
                    className="gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Slot</span>
                  </Button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={savingSlot}
                    className="gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{activeSlot ? 'Update Period' : 'Save Assignment'}</span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Slot Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteSlot}
        title="Clear Period Assignment"
        description="Are you sure you want to remove this subject and teacher assignment from the timetable? This slot will become free."
        confirmText="Remove Slot"
        variant="danger"
        isLoading={deletingSlot}
      />
    </div>
  )
}
