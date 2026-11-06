'use client'

import * as React from 'react'
import { Plus, UserCheck, Trash2, BookOpen, X } from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/shared/DataTable'
import { PageHeader, Button, Input, Label, Select, ConfirmDialog } from '@/components/ui'
import toast from 'react-hot-toast'

interface StaffItem {
  id: number
  staffCode: string
  name: string
  designation?: string | null
}

interface SectionItem {
  id: number
  name: string
  classId: number
}

interface ClassItem {
  id: number
  name: string
  sections: SectionItem[]
}

interface SubjectItem {
  id: number
  name: string
  code: string | null
}

interface AssignmentItem {
  id: number
  academicYear: string
  staff: {
    id: number
    name: string
    staffCode: string
    designation: string | null
  }
  class: {
    id: number
    name: string
  }
  section: {
    id: number
    name: string
  }
  subject: {
    id: number
    name: string
    code: string | null
  }
}

export default function TeacherAssignmentsPage() {
  const [assignments, setAssignments] = React.useState<AssignmentItem[]>([])
  const [classes, setClasses] = React.useState<ClassItem[]>([])
  const [subjects, setSubjects] = React.useState<SubjectItem[]>([])
  const [staff, setStaff] = React.useState<StaffItem[]>([])
  const [loading, setLoading] = React.useState(true)

  // Filter state
  const [filterClass, setFilterClass] = React.useState('')
  const [filterSubject, setFilterSubject] = React.useState('')
  const [filterTeacher, setFilterTeacher] = React.useState('')

  // Modal state
  const [modalOpen, setModalOpen] = React.useState(false)
  const [selectedStaffId, setSelectedStaffId] = React.useState('')
  const [selectedClassId, setSelectedClassId] = React.useState('')
  const [selectedSectionId, setSelectedSectionId] = React.useState('')
  const [selectedSubjectId, setSelectedSubjectId] = React.useState('')
  const [academicYear, setAcademicYear] = React.useState('2026-27')
  const [submitting, setSubmitting] = React.useState(false)

  // Confirm delete state
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<number | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const loadData = React.useCallback(async () => {
    try {
      setLoading(true)
      const [assignRes, classRes, subjRes, staffRes] = await Promise.all([
        fetch('/api/assignments'),
        fetch('/api/classes'),
        fetch('/api/subjects'),
        fetch('/api/staff'),
      ])

      const [assignData, classData, subjData, staffData] = await Promise.all([
        assignRes.json(),
        classRes.json(),
        subjRes.json(),
        staffRes.json(),
      ])

      if (assignRes.ok) setAssignments(assignData.assignments || [])
      if (classRes.ok) setClasses(classData.classes || [])
      if (subjRes.ok) setSubjects(subjData.subjects || [])
      if (staffRes.ok) setStaff(staffData.staff || [])
    } catch {
      toast.error('Failed to load assignment data.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const openCreateModal = () => {
    setSelectedStaffId('')
    setSelectedClassId('')
    setSelectedSectionId('')
    setSelectedSubjectId('')
    setAcademicYear('2026-27')
    setModalOpen(true)
  }

  const availableSections = React.useMemo(() => {
    if (!selectedClassId) return []
    const cls = classes.find((c) => c.id === Number(selectedClassId))
    return cls ? cls.sections : []
  }, [classes, selectedClassId])

  const saveAssignment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedStaffId || !selectedClassId || !selectedSectionId || !selectedSubjectId) {
      toast.error('Please fill in all assignment fields')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: Number(selectedStaffId),
          classId: Number(selectedClassId),
          sectionId: Number(selectedSectionId),
          subjectId: Number(selectedSubjectId),
          academicYear,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to create assignment')
        return
      }

      toast.success('Teacher assignment created successfully!')
      setModalOpen(false)
      loadData()
    } catch {
      toast.error('An unexpected error occurred.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteId) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/assignments/${confirmDeleteId}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to remove assignment')
        return
      }
      toast.success('Assignment removed successfully.')
      loadData()
    } catch {
      toast.error('Error removing assignment.')
    } finally {
      setDeleting(false)
      setConfirmDeleteId(null)
    }
  }

  // Filtered assignments
  const filteredAssignments = React.useMemo(() => {
    return assignments.filter((a) => {
      if (filterClass && String(a.class.id) !== filterClass) return false
      if (filterSubject && String(a.subject.id) !== filterSubject) return false
      if (filterTeacher && String(a.staff.id) !== filterTeacher) return false
      return true
    })
  }, [assignments, filterClass, filterSubject, filterTeacher])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const columns: ColumnDef<AssignmentItem, any>[] = React.useMemo(
    () => [
      {
        accessorKey: 'staff.name',
        header: 'Teacher',
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-primary-tint border border-primary/20 flex items-center justify-center text-primary font-bold text-xs shrink-0">
              {row.original.staff.name.charAt(0)}
            </div>
            <div>
              <p className="font-heading font-semibold text-foreground">{row.original.staff.name}</p>
              <p className="text-xs text-secondary">
                {row.original.staff.staffCode}
                {row.original.staff.designation ? ` · ${row.original.staff.designation}` : ''}
              </p>
            </div>
          </div>
        ),
      },
      {
        id: 'classSection',
        header: 'Class & Section',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-foreground">Class {row.original.class.name}</span>
            <span className="px-2 py-0.5 rounded-[6px] text-xs font-bold bg-primary-tint text-primary border border-primary/20">
              Sec {row.original.section.name}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'subject.name',
        header: 'Assigned Subject',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-muted shrink-0" />
            <span className="font-medium text-foreground">{row.original.subject.name}</span>
            {row.original.subject.code && (
              <span className="text-caption text-secondary font-mono">({row.original.subject.code})</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'academicYear',
        header: 'Academic Year',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-secondary bg-muted/30 px-2.5 py-1 rounded-full border border-border tabular-nums">
            {row.original.academicYear}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end">
            <button
              onClick={() => setConfirmDeleteId(row.original.id)}
              className="p-1.5 text-secondary hover:text-rose-600 rounded-[8px] hover:bg-rose-50 transition-colors cursor-pointer"
              title="Remove Assignment"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teacher Assignments"
        description="Allocate faculty members to teach subjects across classes and sections"
        icon={UserCheck}
        actions={
          <Button onClick={openCreateModal}>
            <Plus className="w-4 h-4 mr-1.5" /> Assign Teacher
          </Button>
        }
      />

      {/* Main DataTable with Filters */}
      <DataTable
        columns={columns}
        data={filteredAssignments}
        isLoading={loading}
        searchKey="staff.name"
        searchPlaceholder="Search assignments by teacher name..."
        emptyTitle="No teacher assignments found"
        emptyDescription="Create an assignment to link a teacher with an academic class section and subject."
        filterSlot={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="h-10 px-3 border border-border rounded-[10px] text-xs bg-card text-foreground font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Class {c.name}
                </option>
              ))}
            </select>

            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="h-10 px-3 border border-border rounded-[10px] text-xs bg-card text-foreground font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={filterTeacher}
              onChange={(e) => setFilterTeacher(e.target.value)}
              className="h-10 px-3 border border-border rounded-[10px] text-xs bg-card text-foreground font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
            >
              <option value="">All Teachers</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.staffCode})
                </option>
              ))}
            </select>

            {(filterClass || filterSubject || filterTeacher) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterClass('')
                  setFilterSubject('')
                  setFilterTeacher('')
                }}
                className="text-xs text-primary hover:text-primary-hover h-10 px-2"
              >
                Clear Filters
              </Button>
            )}
          </div>
        }
      />

      {/* Assignment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-card rounded-card shadow-float border border-border w-full max-w-lg p-6 animate-in zoom-in-95 duration-150" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-foreground flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-primary" />
                Assign Teacher to Subject
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-secondary hover:text-foreground hover:bg-muted/30 rounded transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveAssignment} className="space-y-4">
              <div>
                <Label htmlFor="assign-teacher" required>Select Teacher</Label>
                <Select
                  id="assign-teacher"
                  required
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                >
                  <option value="">-- Choose a teacher --</option>
                  {staff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.staffCode}) {st.designation ? `- ${st.designation}` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="assign-class" required>Class</Label>
                  <Select
                    id="assign-class"
                    required
                    value={selectedClassId}
                    onChange={(e) => {
                      setSelectedClassId(e.target.value)
                      setSelectedSectionId('')
                    }}
                  >
                    <option value="">-- Choose class --</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label htmlFor="assign-section" required>Section</Label>
                  <Select
                    id="assign-section"
                    required
                    disabled={!selectedClassId}
                    value={selectedSectionId}
                    onChange={(e) => setSelectedSectionId(e.target.value)}
                  >
                    <option value="">-- Choose section --</option>
                    {availableSections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        Section {sec.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="assign-subject" required>Subject</Label>
                <Select
                  id="assign-subject"
                  required
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                >
                  <option value="">-- Choose subject --</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} {sub.code ? `(${sub.code})` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="assign-academic-year" required>Academic Year</Label>
                <Input
                  id="assign-academic-year"
                  required
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="e.g. 2026-27"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={submitting}
                >
                  Save Assignment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Remove Teacher Assignment"
        description="Are you sure you want to remove this teacher assignment? This teacher will no longer be designated for this subject and section."
        confirmText="Remove Assignment"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  )
}
