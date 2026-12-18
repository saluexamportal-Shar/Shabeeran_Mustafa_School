'use client'

import { privatePhotoUrl } from '@/lib/photo-url'
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  GraduationCap,
  Plus,
  FileSpreadsheet,
  Download,
  Search,
  Users,
  Edit2,
  Trash2,
  AlertCircle,
  Phone,
  ChevronDown,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { DataTable } from '@/components/shared/DataTable'
import { ColumnDef } from '@tanstack/react-table'
import { Button, Input, Label, Select, PhoneField, ConfirmDialog, StatusChip, Card } from '@/components/ui'

type ClassItem = {
  id: number
  name: string
  sections: { id: number; name: string }[]
}

type FamilyItem = {
  id: number
  familyCode: string
  parentName: string
  whatsAppNumber: string | null
  address: string
}

type StudentItem = {
  id: number
  studentCode: string
  name: string
  fatherName: string | null
  bFormOrCnic: string | null
  dateOfBirth: string
  admissionDate: string | null
  classId: number
  sectionId: number
  rollNumber: string
  familyId: number
  photoUrl: string | null
  status: string
  class: { id: number; name: string }
  section: { id: number; name: string }
  family: {
    id: number
    familyCode: string
    parentName: string
    whatsAppNumber: string | null
    address: string
  }
}

export default function StudentsPage() {
  const [students, setStudents] = useState<StudentItem[]>([])
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [families, setFamilies] = useState<FamilyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedClassId, setSelectedClassId] = useState<string>('')
  const [selectedSectionId, setSelectedSectionId] = useState<string>('')
  const [groupByFamily, setGroupByFamily] = useState(false)

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<StudentItem | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Confirm delete dialog state
  const [confirmArchive, setConfirmArchive] = useState<{ id: number; name: string } | null>(null)
  const [archiving, setArchiving] = useState(false)

  // Form fields
  const [formData, setFormData] = useState({
    name: '',
    fatherName: '',
    bFormOrCnic: '',
    dateOfBirth: '',
    admissionDate: new Date().toISOString().split('T')[0],
    classId: '',
    sectionId: '',
    rollNumber: '',
    familyId: '',
    photoUrl: '',
    status: 'active',
  })

  // Inline new family state
  const [isNewFamily, setIsNewFamily] = useState(false)
  const [newFamilyData, setNewFamilyData] = useState({
    parentName: '',
    whatsAppNumber: '',
    address: 'Thari Mirwah, Sindh',
  })

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (selectedClassId) params.set('classId', selectedClassId)
      if (selectedSectionId) params.set('sectionId', selectedSectionId)
      params.set('limit', '300')

      const res = await fetch(`/api/students?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setStudents(data.students || [])
      }
    } catch (e) {
      console.error('Error fetching students:', e)
    } finally {
      setLoading(false)
    }
  }, [search, selectedClassId, selectedSectionId])

  const fetchReferenceData = async () => {
    try {
      const [classRes, famRes] = await Promise.all([
        fetch('/api/classes'),
        fetch('/api/families?limit=200'),
      ])
      if (classRes.ok) {
        const cData = await classRes.json()
        setClasses(cData.classes || [])
      }
      if (famRes.ok) {
        const fData = await famRes.json()
        setFamilies(fData.families || [])
      }
    } catch (e) {
      console.error('Error fetching reference data:', e)
    }
  }

  useEffect(() => {
    fetchReferenceData()
  }, [])

  useEffect(() => {
    fetchStudents()
  }, [fetchStudents])

  // Sections for currently selected class in form
  const availableSections = useMemo(() => {
    if (!formData.classId) return []
    const cls = classes.find((c) => c.id === parseInt(formData.classId))
    return cls?.sections || []
  }, [formData.classId, classes])

  // Sections for filter dropdown
  const filterSections = useMemo(() => {
    if (!selectedClassId) return []
    const cls = classes.find((c) => c.id === parseInt(selectedClassId))
    return cls?.sections || []
  }, [selectedClassId, classes])

  const handleOpenAdd = () => {
    setEditingStudent(null)
    setFormData({
      name: '',
      fatherName: '',
      bFormOrCnic: '',
      dateOfBirth: '2015-01-01',
      admissionDate: new Date().toISOString().split('T')[0],
      classId: classes[0] ? String(classes[0].id) : '',
      sectionId: classes[0]?.sections[0] ? String(classes[0].sections[0].id) : '',
      rollNumber: '',
      familyId: families[0] ? String(families[0].id) : '',
      photoUrl: '',
      status: 'active',
    })
    setIsNewFamily(false)
    setFormError(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (student: StudentItem) => {
    setEditingStudent(student)
    setFormData({
      name: student.name,
      fatherName: student.fatherName || '',
      bFormOrCnic: student.bFormOrCnic || '',
      dateOfBirth: student.dateOfBirth.split('T')[0],
      admissionDate: student.admissionDate ? student.admissionDate.split('T')[0] : '',
      classId: String(student.classId),
      sectionId: String(student.sectionId),
      rollNumber: student.rollNumber,
      familyId: String(student.familyId),
      photoUrl: student.photoUrl || '',
      status: student.status,
    })
    setIsNewFamily(false)
    setFormError(null)
    setIsModalOpen(true)
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setUploadingPhoto(true)
      const data = new FormData()
      data.append('file', file)
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: data,
      })
      if (res.ok) {
        const result = await res.json()
        setFormData((prev) => ({ ...prev, photoUrl: result.url }))
        toast.success('Photo uploaded')
      } else {
        const err = await res.json()
        toast.error(err.error || 'Photo upload failed')
      }
    } catch (err) {
      console.error(err)
      toast.error('Photo upload failed')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setFormError(null)

    try {
      let finalFamilyId = parseInt(formData.familyId)

      // Create new family inline if requested
      if (isNewFamily) {
        if (!newFamilyData.parentName || !newFamilyData.whatsAppNumber) {
          setFormError('Parent Name and WhatsApp Number are required for new family')
          setSubmitting(false)
          return
        }
        const famRes = await fetch('/api/families', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newFamilyData),
        })
        if (!famRes.ok) {
          const fErr = await famRes.json()
          setFormError(fErr.error || 'Failed to create family')
          setSubmitting(false)
          return
        }
        const createdFam = await famRes.json()
        finalFamilyId = createdFam.family.id
        // Refresh families list
        fetchReferenceData()
      }

      const payload = {
        name: formData.name,
        fatherName: formData.fatherName,
        bFormOrCnic: formData.bFormOrCnic || null,
        dateOfBirth: formData.dateOfBirth,
        admissionDate: formData.admissionDate || null,
        classId: parseInt(formData.classId),
        sectionId: parseInt(formData.sectionId),
        rollNumber: formData.rollNumber,
        familyId: finalFamilyId,
        photoUrl: formData.photoUrl || null,
        status: formData.status,
      }

      const url = editingStudent
        ? `/api/students/${editingStudent.id}`
        : '/api/students'
      const method = editingStudent ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        toast.success(editingStudent ? 'Student updated successfully' : 'Student registered successfully')
        setIsModalOpen(false)
        fetchStudents()
      } else {
        const err = await res.json()
        setFormError(typeof err.error === 'string' ? err.error : 'Failed to save student')
      }
    } catch (err) {
      console.error(err)
      setFormError('An unexpected error occurred')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = (id: number, name: string) => {
    setConfirmArchive({ id, name })
  }

  const handleArchiveConfirm = async () => {
    if (!confirmArchive) return
    try {
      setArchiving(true)
      const res = await fetch(`/api/students/${confirmArchive.id}`, { method: 'DELETE' })
      if (res.ok) {
        toast.success(`Student "${confirmArchive.name}" archived`)
        fetchStudents()
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to archive student')
      }
    } catch (err) {
      console.error(err)
      toast.error('Error archiving student')
    } finally {
      setArchiving(false)
      setConfirmArchive(null)
    }
  }

  // Sibling Grouping: group students by familyId
  const familyGroups = useMemo(() => {
    const map = new Map<number, { family: StudentItem['family']; students: StudentItem[] }>()
    for (const s of students) {
      if (!map.has(s.familyId)) {
        map.set(s.familyId, { family: s.family, students: [] })
      }
      map.get(s.familyId)!.students.push(s)
    }
    return Array.from(map.values())
  }, [students])

  // Table Columns
  const columns: ColumnDef<StudentItem>[] = [
    {
      accessorKey: 'photoUrl',
      header: 'Photo',
      cell: ({ row }) => {
        const photo = row.original.photoUrl
        const name = row.original.name
        return photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={privatePhotoUrl(photo)}
            alt={name}
            className="w-10 h-10 rounded-full object-cover border border-slate-200 shadow-xs"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-semibold text-sm shadow-xs">
            {name.charAt(0).toUpperCase()}
          </div>
        )
      },
    },
    {
      accessorKey: 'studentCode',
      header: 'Student Code',
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-1 rounded">
          {row.original.studentCode}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Student Name',
      cell: ({ row }) => (
        <div>
          <div className="font-semibold text-slate-900">{row.original.name}</div>
          <div className="text-xs text-slate-500">Father: {row.original.fatherName || '—'}</div>
        </div>
      ),
    },
    {
      accessorKey: 'class.name',
      header: 'Class & Section',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
          {row.original.class.name} - {row.original.section.name}
        </span>
      ),
    },
    {
      accessorKey: 'rollNumber',
      header: 'Roll No',
      cell: ({ row }) => (
        <span className="font-semibold text-slate-800">{row.original.rollNumber}</span>
      ),
    },
    {
      accessorKey: 'family.parentName',
      header: 'Parent / WhatsApp',
      cell: ({ row }) => {
        const fam = row.original.family
        return (
          <div className="text-xs">
            <Link
              href={`/families/${fam.id}`}
              className="font-medium text-blue-600 hover:underline block"
            >
              {fam.parentName}
            </Link>
            {fam.whatsAppNumber ? (
              <a
                href={`https://wa.me/${fam.whatsAppNumber.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1 font-mono mt-0.5"
              >
                <Phone className="w-3 h-3" />
                {fam.whatsAppNumber}
              </a>
            ) : (
              <span className="text-slate-400">No contact</span>
            )}
          </div>
        )
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusChip status={row.original.status} />,
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => {
        const s = row.original
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleOpenEdit(s)}
              className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
              title="Edit Student"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDelete(s.id, s.name)}
              className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
              title="Archive Student"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Student Directory</h1>
              <p className="text-sm text-slate-500">
                Manage students, family sibling groupings, and admissions (~12,000 capacity)
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Sibling grouping toggle */}
          <Button
            variant={groupByFamily ? 'primary' : 'secondary'}
            onClick={() => setGroupByFamily(!groupByFamily)}
            className="text-xs"
          >
            <Users className="w-4 h-4 mr-1.5" />
            {groupByFamily ? 'List View' : 'Group by Family'}
          </Button>

          {/* Export Dropdown */}
          <div className="relative group">
            <Button variant="secondary" className="text-xs">
              <Download className="w-4 h-4 mr-1.5" />
              Export
              <ChevronDown className="w-3.5 h-3.5 ml-1 text-muted" />
            </Button>
            <div className="absolute right-0 mt-1 w-40 bg-card border border-border rounded-card shadow-float hidden group-hover:block z-20 py-1">
              <a
                href={`/api/students/export?format=xlsx${selectedClassId ? `&classId=${selectedClassId}` : ''}${selectedSectionId ? `&sectionId=${selectedSectionId}` : ''}`}
                download="students_export.xlsx"
                className="block px-4 py-2 text-xs text-foreground hover:bg-slate-50 transition-colors"
              >
                Excel (.xlsx)
              </a>
              <a
                href={`/api/students/export?format=csv${selectedClassId ? `&classId=${selectedClassId}` : ''}${selectedSectionId ? `&sectionId=${selectedSectionId}` : ''}`}
                download="students_export.csv"
                className="block px-4 py-2 text-xs text-foreground hover:bg-slate-50 transition-colors"
              >
                CSV (.csv)
              </a>
            </div>
          </div>

          {/* Import Wizard Button */}
          <Link
            href="/students/import"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-xs font-semibold bg-success-tint text-success border border-emerald-200/80 hover:bg-emerald-100 transition-colors shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel Import
          </Link>

          {/* Add Student Button */}
          <Button
            variant="primary"
            onClick={handleOpenAdd}
            className="text-xs"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Student
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px]">
          <Input
            leadingIcon={Search}
            placeholder="Search by student name, father, roll, or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Class Filter */}
        <div className="min-w-[140px]">
          <Select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value)
              setSelectedSectionId('')
            }}
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Class {c.name}
              </option>
            ))}
          </Select>
        </div>

        {/* Section Filter */}
        <div className="min-w-[130px]">
          <Select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(e.target.value)}
            disabled={!selectedClassId}
          >
            <option value="">All Sections</option>
            {filterSections.map((s) => (
              <option key={s.id} value={s.id}>
                Section {s.name}
              </option>
            ))}
          </Select>
        </div>

        {/* Total Badge */}
        <div className="text-xs font-semibold px-3 py-2 rounded-[10px] bg-slate-100 text-secondary border border-border">
          Total: {students.length} students
        </div>
      </Card>

      {/* Main Content: List or Sibling Group View */}
      {loading ? (
        <Card className="p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-3 border-primary border-t-transparent"></div>
          <p className="mt-2 text-xs text-secondary font-medium">Loading student directory...</p>
        </Card>
      ) : groupByFamily ? (
        /* Sibling Group View */
        <div className="space-y-4">
          {familyGroups.length === 0 ? (
            <Card className="p-8 text-center text-xs text-secondary">
              No family records found.
            </Card>
          ) : (
            familyGroups.map(({ family, students: siblings }) => (
              <Card
                key={family.id}
                className="p-5 hover:border-primary/40 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 mb-4 border-b border-border">
                  <div>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-primary" />
                      <span className="font-bold text-foreground font-heading">{family.parentName}</span>
                      <span className="text-xs font-mono bg-slate-100 text-secondary px-2 py-0.5 rounded border border-border">
                        {family.familyCode}
                      </span>
                      <span className="text-xs font-medium bg-primary-tint text-primary px-2.5 py-0.5 rounded-full border border-primary/20">
                        {siblings.length} {siblings.length === 1 ? 'Child' : 'Children (Siblings)'}
                      </span>
                    </div>
                    <div className="text-xs text-secondary mt-1">
                      {family.address} •{' '}
                      {family.whatsAppNumber && (
                        <a
                          href={`https://wa.me/${family.whatsAppNumber.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-success font-mono hover:underline"
                        >
                          {family.whatsAppNumber}
                        </a>
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/families/${family.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    View Family Page & Fees →
                  </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {siblings.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-3 p-3 rounded-[10px] bg-slate-50 border border-border hover:border-primary/30 transition-colors"
                    >
                      {s.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={privatePhotoUrl(s.photoUrl)}
                          alt={s.name}
                          className="w-11 h-11 rounded-full object-cover border border-border"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-primary-tint text-primary flex items-center justify-center font-bold text-sm border border-primary/20">
                          {s.name.charAt(0)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-foreground text-sm truncate">{s.name}</div>
                        <div className="text-xs text-secondary">
                          Class {s.class.name} - {s.section.name} • Roll: {s.rollNumber}
                        </div>
                        <div className="text-xs font-mono text-muted">{s.studentCode}</div>
                      </div>
                      <button
                        onClick={() => handleOpenEdit(s)}
                        className="p-1.5 text-secondary hover:text-primary rounded hover:bg-white transition-colors"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        /* TanStack DataTable View */
        <DataTable
          columns={columns}
          data={students}
          isLoading={loading}
          searchKey="name"
          searchPlaceholder="Filter listed students..."
          emptyTitle="No students found"
          emptyDescription="Try adjusting your class, section, or search filters."
        />
      )}

      {/* Add / Edit Student Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div
            className="bg-card rounded-card max-w-4xl w-full p-6 sm:p-8 shadow-float border border-border my-8 animate-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-border">
              <div>
                <h2 className="font-heading text-xl font-bold text-foreground">
                  {editingStudent ? 'Edit Student Details' : 'Register New Student'}
                </h2>
                <p className="text-xs text-secondary mt-0.5">
                  Enter student credentials, academic placement, and guardian details
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-[10px] text-secondary hover:text-foreground hover:bg-muted/50 transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-6 p-3.5 rounded-[10px] bg-danger-tint border border-rose-200 text-danger text-sm flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="font-medium text-xs">{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Photo Upload Area */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-muted/30 rounded-card border border-border">
                <div className="relative shrink-0">
                  {formData.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={privatePhotoUrl(formData.photoUrl)}
                      alt="Student"
                      className="w-16 h-16 rounded-full object-cover border-2 border-card shadow-xs"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center text-secondary font-bold text-lg border border-border">
                      <GraduationCap className="w-8 h-8 text-secondary/60" />
                    </div>
                  )}
                  {uploadingPhoto && (
                    <div className="absolute inset-0 bg-background/80 rounded-full flex items-center justify-center text-xs text-primary font-semibold">
                      ...
                    </div>
                  )}
                </div>

                <div className="flex-1 w-full text-center sm:text-left">
                  <Label htmlFor="student-photo-upload" className="mb-1.5">
                    Student Photo (Optional)
                  </Label>
                  <input
                    id="student-photo-upload"
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    className="text-xs text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-[10px] file:border-0 file:text-xs file:font-semibold file:bg-primary-tint file:text-primary hover:file:opacity-90 cursor-pointer"
                  />
                  <p className="text-caption text-secondary mt-1.5">
                    JPG, PNG, WebP up to 2MB (stored in Neon Object Storage)
                  </p>
                </div>
              </div>

              {/* Form Grid: 3 columns on desktop, 2 on tablet, 1 on mobile */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="student-name" required>
                    Student Name
                  </Label>
                  <Input
                    id="student-name"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Ali Raza"
                  />
                </div>

                <div>
                  <Label htmlFor="father-name" required>
                    Father Name
                  </Label>
                  <Input
                    id="father-name"
                    required
                    value={formData.fatherName}
                    onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                    placeholder="e.g. Ghulam Mustafa"
                  />
                </div>

                <div>
                  <Label htmlFor="bform-cnic">
                    B-Form / CNIC (Optional)
                  </Label>
                  <Input
                    id="bform-cnic"
                    value={formData.bFormOrCnic}
                    onChange={(e) => setFormData({ ...formData, bFormOrCnic: e.target.value })}
                    placeholder="45201-XXXXXXX-X"
                  />
                </div>

                <div>
                  <Label htmlFor="dob" required>
                    Date of Birth
                  </Label>
                  <Input
                    id="dob"
                    type="date"
                    required
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                  />
                </div>

                <div>
                  <Label htmlFor="class-select" required>
                    Class
                  </Label>
                  <Select
                    id="class-select"
                    required
                    value={formData.classId}
                    onChange={(e) => {
                      const newClassId = e.target.value
                      const cls = classes.find((c) => c.id === parseInt(newClassId))
                      setFormData({
                        ...formData,
                        classId: newClassId,
                        sectionId: cls?.sections[0] ? String(cls.sections[0].id) : '',
                      })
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
                  <Label htmlFor="section-select" required>
                    Section
                  </Label>
                  <Select
                    id="section-select"
                    required
                    value={formData.sectionId}
                    onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                    disabled={!formData.classId}
                  >
                    <option value="">Select Section</option>
                    {availableSections.map((s) => (
                      <option key={s.id} value={s.id}>
                        Section {s.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label htmlFor="roll-number" required>
                    Roll Number
                  </Label>
                  <Input
                    id="roll-number"
                    required
                    value={formData.rollNumber}
                    onChange={(e) => setFormData({ ...formData, rollNumber: e.target.value })}
                    placeholder="e.g. 101"
                  />
                </div>

                <div>
                  <Label htmlFor="status-select">
                    Enrollment Status
                  </Label>
                  <Select
                    id="status-select"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="archived">Archived</option>
                  </Select>
                </div>
              </div>

              {/* Family Selection (Links siblings) */}
              <div className="pt-4 border-t border-border">
                <div className="flex items-center justify-between mb-2">
                  <Label htmlFor="family-select" required>
                    Family / Parent (Sibling Group)
                  </Label>
                  <button
                    type="button"
                    onClick={() => setIsNewFamily(!isNewFamily)}
                    className="text-xs text-primary hover:underline font-semibold cursor-pointer"
                  >
                    {isNewFamily ? '← Pick Existing Family' : '+ Create New Family'}
                  </button>
                </div>

                {isNewFamily ? (
                  <div className="p-4 bg-muted/40 rounded-card border border-border space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="new-parent-name" required>
                          Parent / Guardian Name
                        </Label>
                        <Input
                          id="new-parent-name"
                          required
                          placeholder="e.g. Ghulam Mustafa"
                          value={newFamilyData.parentName}
                          onChange={(e) =>
                            setNewFamilyData({ ...newFamilyData, parentName: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="new-family-whatsapp" required>
                          WhatsApp Number
                        </Label>
                        <PhoneField
                          id="new-family-whatsapp"
                          required
                          value={newFamilyData.whatsAppNumber}
                          onChange={(val) =>
                            setNewFamilyData({
                              ...newFamilyData,
                              whatsAppNumber: val,
                            })
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="new-family-address">Home Address</Label>
                      <Input
                        id="new-family-address"
                        placeholder="e.g. Thari Mirwah, Sindh"
                        value={newFamilyData.address}
                        onChange={(e) =>
                          setNewFamilyData({ ...newFamilyData, address: e.target.value })
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <Select
                    id="family-select"
                    required
                    value={formData.familyId}
                    onChange={(e) => setFormData({ ...formData, familyId: e.target.value })}
                  >
                    <option value="">Select Existing Family</option>
                    {families.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.parentName} ({f.familyCode}) — {f.whatsAppNumber || 'No WhatsApp'}
                      </option>
                    ))}
                  </Select>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={submitting}
                >
                  {editingStudent ? 'Update Student' : 'Create Student'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Archive Dialog */}
      <ConfirmDialog
        open={!!confirmArchive}
        title="Archive Student"
        description={`Are you sure you want to archive student "${confirmArchive?.name}"? They can be restored or re-activated at any time.`}
        confirmText="Archive Student"
        variant="danger"
        isLoading={archiving}
        onConfirm={handleArchiveConfirm}
        onCancel={() => setConfirmArchive(null)}
      />
    </div>
  )
}
