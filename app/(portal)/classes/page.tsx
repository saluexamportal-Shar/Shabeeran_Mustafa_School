'use client'

import * as React from 'react'
import {
  Plus,
  Layers,
  Edit2,
  Trash2,
  Users,
  GraduationCap,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  PageHeader,
  Button,
  Input,
  Label,
  Select,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from '@/components/ui'

interface StaffMember {
  id: number
  staffCode: string
  name: string
  designation?: string | null
}

interface Section {
  id: number
  name: string
  classTeacherId?: number | null
  classTeacher?: {
    id: number
    name: string
    staffCode: string
  } | null
  _count: {
    students: number
  }
}

interface ClassItem {
  id: number
  name: string
  displayOrder: number
  sections: Section[]
  _count: {
    students: number
  }
}

export default function ClassesPage() {
  const [classes, setClasses] = React.useState<ClassItem[]>([])
  const [staff, setStaff] = React.useState<StaffMember[]>([])
  const [loading, setLoading] = React.useState(true)
  const [expandedClasses, setExpandedClasses] = React.useState<Record<number, boolean>>({})

  // Modals state
  const [classModalOpen, setClassModalOpen] = React.useState(false)
  const [editingClass, setEditingClass] = React.useState<ClassItem | null>(null)
  const [className, setClassName] = React.useState('')
  const [classOrder, setClassOrder] = React.useState(0)
  const [savingClass, setSavingClass] = React.useState(false)

  const [sectionModalOpen, setSectionModalOpen] = React.useState(false)
  const [selectedClassId, setSelectedClassId] = React.useState<number | null>(null)
  const [editingSection, setEditingSection] = React.useState<Section | null>(null)
  const [sectionName, setSectionName] = React.useState('')
  const [sectionTeacherId, setSectionTeacherId] = React.useState<string>('')
  const [savingSection, setSavingSection] = React.useState(false)

  // Confirm delete dialog state
  const [confirmDelete, setConfirmDelete] = React.useState<{
    type: 'class' | 'section'
    id: number
    name: string
  } | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const loadData = React.useCallback(async () => {
    try {
      setLoading(true)
      const [classRes, staffRes] = await Promise.all([
        fetch('/api/classes'),
        fetch('/api/staff'),
      ])

      const classData = await classRes.json()
      const staffData = await staffRes.json()

      if (classRes.ok) {
        setClasses(classData.classes || [])
        // Expand all by default
        const initExpanded: Record<number, boolean> = {}
        ;(classData.classes || []).forEach((c: ClassItem) => {
          initExpanded[c.id] = true
        })
        setExpandedClasses(initExpanded)
      }
      if (staffRes.ok) {
        setStaff(staffData.staff || [])
      }
    } catch {
      toast.error('Failed to load academic classes.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const toggleExpand = (id: number) => {
    setExpandedClasses((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  // Handle Class Create / Edit
  const openClassModal = (cls?: ClassItem) => {
    if (cls) {
      setEditingClass(cls)
      setClassName(cls.name)
      setClassOrder(cls.displayOrder)
    } else {
      setEditingClass(null)
      setClassName('')
      setClassOrder(classes.length > 0 ? Math.max(...classes.map((c) => c.displayOrder)) + 1 : 1)
    }
    setClassModalOpen(true)
  }

  const saveClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!className.trim()) return

    setSavingClass(true)
    try {
      const url = editingClass ? `/api/classes/${editingClass.id}` : '/api/classes'
      const method = editingClass ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: className, displayOrder: classOrder }),
      })
      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || 'Failed to save class')
        return
      }

      toast.success(editingClass ? 'Class updated successfully!' : 'Class created successfully!')
      setClassModalOpen(false)
      loadData()
    } catch {
      toast.error('An unexpected error occurred.')
    } finally {
      setSavingClass(false)
    }
  }

  // Handle Section Create / Edit
  const openSectionModal = (classId: number, sec?: Section) => {
    setSelectedClassId(classId)
    if (sec) {
      setEditingSection(sec)
      setSectionName(sec.name)
      setSectionTeacherId(sec.classTeacherId ? String(sec.classTeacherId) : '')
    } else {
      setEditingSection(null)
      setSectionName('')
      setSectionTeacherId('')
    }
    setSectionModalOpen(true)
  }

  const saveSection = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sectionName.trim() || selectedClassId === null) return

    setSavingSection(true)
    try {
      const url = editingSection ? `/api/sections/${editingSection.id}` : '/api/sections'
      const method = editingSection ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: selectedClassId,
          name: sectionName,
          classTeacherId: sectionTeacherId ? parseInt(sectionTeacherId) : null,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || 'Failed to save section')
        return
      }

      toast.success(editingSection ? 'Section updated successfully!' : 'Section created successfully!')
      setSectionModalOpen(false)
      loadData()
    } catch {
      toast.error('Error saving section.')
    } finally {
      setSavingSection(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    try {
      const endpoint =
        confirmDelete.type === 'class'
          ? `/api/classes/${confirmDelete.id}`
          : `/api/sections/${confirmDelete.id}`
      const res = await fetch(endpoint, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || `Failed to delete ${confirmDelete.type}`)
        return
      }
      toast.success(
        confirmDelete.type === 'class'
          ? `Class "${confirmDelete.name}" deleted`
          : `Section "${confirmDelete.name}" deleted`
      )
      loadData()
    } catch {
      toast.error(`Error deleting ${confirmDelete.type}.`)
    } finally {
      setDeleting(false)
      setConfirmDelete(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes & Sections"
        description="Organize academic class levels and assign dedicated teachers to each section"
        icon={Layers}
        actions={
          <Button onClick={() => openClassModal()}>
            <Plus className="w-4 h-4 mr-1.5" /> Add Class
          </Button>
        }
      />

      {/* Class List */}
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No classes defined"
          description="Get started by adding your first academic class (e.g. 6th, 7th, 8th, 9th, 10th)."
          action={
            <Button onClick={() => openClassModal()}>
              <Plus className="w-4 h-4 mr-1.5" />
              Create First Class
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {classes.map((cls) => {
            const isExpanded = !!expandedClasses[cls.id]

            return (
              <div
                key={cls.id}
                className="bg-card rounded-card border border-border shadow-card overflow-hidden transition-all duration-200"
              >
                {/* Class Row Header */}
                <div className="p-4 sm:px-6 flex items-center justify-between bg-muted/20 border-b border-border">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleExpand(cls.id)}
                      className="p-1 rounded text-secondary hover:text-foreground hover:bg-muted/40 transition-colors"
                      title={isExpanded ? 'Collapse' : 'Expand'}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className="font-heading text-base font-bold text-foreground">
                          Class {cls.name}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-tint text-primary border border-primary/20">
                          {cls.sections.length} Section{cls.sections.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <p className="text-xs text-secondary mt-0.5 tabular-nums">
                        {cls._count.students} active student{cls._count.students !== 1 ? 's' : ''} enrolled
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openSectionModal(cls.id)}
                      className="text-xs"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1 text-primary" />
                      Add Section
                    </Button>
                    <button
                      type="button"
                      onClick={() => openClassModal(cls)}
                      className="p-2 text-secondary hover:text-primary rounded-[8px] hover:bg-primary-tint transition-colors cursor-pointer"
                      title="Edit Class"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'class', id: cls.id, name: cls.name })}
                      className="p-2 text-secondary hover:text-rose-600 rounded-[8px] hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Delete Class"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Section List (Collapsible) */}
                {isExpanded && (
                  <div className="divide-y divide-border/60">
                    {cls.sections.length === 0 ? (
                      <div className="p-8 text-center text-xs text-secondary">
                        No sections created for Class {cls.name} yet.{' '}
                        <button
                          type="button"
                          onClick={() => openSectionModal(cls.id)}
                          className="text-primary hover:underline font-semibold"
                        >
                          Create Section A
                        </button>
                      </div>
                    ) : (
                      cls.sections.map((sec) => (
                        <div
                          key={sec.id}
                          className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-muted/15 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-primary-tint border border-primary/20 flex items-center justify-center font-heading font-bold text-xs text-primary shrink-0">
                              {sec.name}
                            </div>
                            <div>
                              <div className="font-heading font-semibold text-sm text-foreground">
                                Section {sec.name}
                              </div>
                              <div className="flex items-center gap-2 text-xs text-secondary mt-0.5">
                                <span className="tabular-nums">
                                  {sec._count.students} student{sec._count.students !== 1 ? 's' : ''}
                                </span>
                                <span>•</span>
                                <span>
                                  Teacher:{' '}
                                  <strong className="text-foreground">
                                    {sec.classTeacher ? sec.classTeacher.name : 'Unassigned'}
                                  </strong>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => openSectionModal(cls.id, sec)}
                              className="p-1.5 text-secondary hover:text-primary rounded-[8px] hover:bg-primary-tint transition-colors cursor-pointer"
                              title="Edit Section"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'section', id: sec.id, name: sec.name })}
                              className="p-1.5 text-secondary hover:text-rose-600 rounded-[8px] hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Section"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Class Modal */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-card rounded-card shadow-float border border-border w-full max-w-md p-6 animate-in zoom-in-95 duration-150" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-foreground">
                {editingClass ? 'Edit Class' : 'Create New Class'}
              </h2>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="p-1 text-secondary hover:text-foreground hover:bg-muted/30 rounded transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveClass} className="space-y-4">
              <div>
                <Label htmlFor="class-name-input" required>Class Name</Label>
                <Input
                  id="class-name-input"
                  required
                  placeholder="e.g. 6th, 7th, 8th, 9th, 10th"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="class-order-input">Display Order</Label>
                <Input
                  id="class-order-input"
                  type="number"
                  value={classOrder}
                  onChange={(e) => setClassOrder(parseInt(e.target.value) || 0)}
                />
                <p className="text-caption text-secondary mt-1">Lower numbers appear first.</p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setClassModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={savingClass}
                >
                  Save Class
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Section Modal */}
      {sectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-card rounded-card shadow-float border border-border w-full max-w-md p-6 animate-in zoom-in-95 duration-150" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-foreground">
                {editingSection ? 'Edit Section' : 'Create New Section'}
              </h2>
              <button
                type="button"
                onClick={() => setSectionModalOpen(false)}
                className="p-1 text-secondary hover:text-foreground hover:bg-muted/30 rounded transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveSection} className="space-y-4">
              <div>
                <Label htmlFor="section-name-input" required>Section Name</Label>
                <Input
                  id="section-name-input"
                  required
                  placeholder="e.g. A, B, C, Rose, Lotus"
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  className="uppercase font-mono"
                />
              </div>

              <div>
                <Label htmlFor="section-teacher-select">Assigned Class Teacher</Label>
                <Select
                  id="section-teacher-select"
                  value={sectionTeacherId}
                  onChange={(e) => setSectionTeacherId(e.target.value)}
                >
                  <option value="">-- No Class Teacher Assigned --</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.staffCode}) {s.designation ? `- ${s.designation}` : ''}
                    </option>
                  ))}
                </Select>
                <p className="text-caption text-secondary mt-1">
                  This teacher will be designated to scan and manage QR attendance for this section.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSectionModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={savingSection}
                >
                  Save Section
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={confirmDelete !== null}
        title={confirmDelete?.type === 'class' ? 'Delete Class' : 'Delete Section'}
        description={`Are you sure you want to delete ${confirmDelete?.type} "${confirmDelete?.name}"? Any active student placements in this ${confirmDelete?.type} should be re-assigned.`}
        confirmText={`Delete ${confirmDelete?.type === 'class' ? 'Class' : 'Section'}`}
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}
