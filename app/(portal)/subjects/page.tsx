'use client'

import * as React from 'react'
import { Plus, BookOpen, Edit2, Trash2, X } from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/shared/DataTable'
import { PageHeader, Button, Input, Label, ConfirmDialog } from '@/components/ui'
import toast from 'react-hot-toast'

interface SubjectItem {
  id: number
  name: string
  code: string | null
  _count: {
    teacherAssignments: number
  }
}

export default function SubjectsPage() {
  const [subjects, setSubjects] = React.useState<SubjectItem[]>([])
  const [loading, setLoading] = React.useState(true)

  // Modal state
  const [modalOpen, setModalOpen] = React.useState(false)
  const [editingSubject, setEditingSubject] = React.useState<SubjectItem | null>(null)
  const [name, setName] = React.useState('')
  const [code, setCode] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  // Confirm delete state
  const [confirmDelete, setConfirmDelete] = React.useState<SubjectItem | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const loadSubjects = React.useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/subjects')
      const data = await res.json()
      if (res.ok) {
        setSubjects(data.subjects || [])
      } else {
        toast.error(data.error || 'Failed to load subjects')
      }
    } catch {
      toast.error('Error fetching subjects')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadSubjects()
  }, [loadSubjects])

  const openModal = (subj?: SubjectItem) => {
    if (subj) {
      setEditingSubject(subj)
      setName(subj.name)
      setCode(subj.code || '')
    } else {
      setEditingSubject(null)
      setName('')
      setCode('')
    }
    setModalOpen(true)
  }

  const saveSubject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setSaving(true)
    try {
      const url = editingSubject ? `/api/subjects/${editingSubject.id}` : '/api/subjects'
      const method = editingSubject ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, code }),
      })
      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || 'Failed to save subject')
        return
      }

      toast.success(editingSubject ? 'Subject updated successfully' : 'Subject added successfully')
      setModalOpen(false)
      loadSubjects()
    } catch {
      toast.error('An unexpected error occurred.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/subjects/${confirmDelete.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete subject')
        return
      }
      toast.success(`Subject "${confirmDelete.name}" deleted`)
      loadSubjects()
    } catch {
      toast.error('Error deleting subject')
    } finally {
      setDeleting(false)
      setConfirmDelete(null)
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const columns: ColumnDef<SubjectItem, any>[] = React.useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Subject Name',
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-primary-tint border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-heading font-semibold text-foreground">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: 'code',
        header: 'Subject Code',
        cell: ({ row }) =>
          row.original.code ? (
            <span className="px-2.5 py-0.5 rounded-[6px] text-xs font-mono font-bold bg-muted/30 text-secondary border border-border">
              {row.original.code}
            </span>
          ) : (
            <span className="text-secondary/50 text-xs italic">—</span>
          ),
      },
      {
        id: 'assignments',
        header: 'Teacher Assignments',
        cell: ({ row }) => (
          <span className="text-xs text-secondary tabular-nums">
            {row.original._count.teacherAssignments} assigned
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              onClick={() => openModal(row.original)}
              className="p-1.5 text-secondary hover:text-primary rounded-[8px] hover:bg-primary-tint transition-colors cursor-pointer"
              title="Edit Subject"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setConfirmDelete(row.original)}
              className="p-1.5 text-secondary hover:text-rose-600 rounded-[8px] hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete Subject"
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
        title="Subjects"
        description="Curriculum subjects taught across classes with teacher course allocations"
        icon={BookOpen}
        actions={
          <Button onClick={() => openModal()}>
            <Plus className="w-4 h-4 mr-1.5" /> Add Subject
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={subjects}
        isLoading={loading}
        searchKey="name"
        searchPlaceholder="Search subjects by name or code..."
        emptyTitle="No curriculum subjects found"
        emptyDescription="Add subjects to start assigning teachers and tracking curriculum progression."
      />

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-card rounded-card shadow-float border border-border w-full max-w-md p-6 animate-in zoom-in-95 duration-150" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-foreground">
                {editingSubject ? 'Edit Subject' : 'Add New Subject'}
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

            <form onSubmit={saveSubject} className="space-y-4">
              <div>
                <Label htmlFor="subject-name" required>Subject Name</Label>
                <Input
                  id="subject-name"
                  required
                  placeholder="e.g. Mathematics, English, General Science"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="subject-code">Subject Code (Optional)</Label>
                <Input
                  id="subject-code"
                  placeholder="e.g. MATH-6, ENG-8, SCI-10"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="uppercase font-mono"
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
                  isLoading={saving}
                >
                  Save Subject
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete Subject"
        description={`Are you sure you want to delete subject "${confirmDelete?.name}"? All associated teacher allocations will be removed.`}
        confirmText="Delete Subject"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}
