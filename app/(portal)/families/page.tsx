'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  Users,
  Plus,
  Download,
  Search,
  Phone,
  Edit2,
  Trash2,
  ExternalLink,
  ChevronDown,
  AlertCircle,
  MapPin,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { DataTable } from '@/components/shared/DataTable'
import { ColumnDef } from '@tanstack/react-table'
import { Button, Input, Label, PhoneField, ConfirmDialog, Card } from '@/components/ui'

type StudentSummary = {
  id: number
  studentCode: string
  name: string
  rollNumber: string
  class: { name: string }
  section: { name: string }
  status: string
}

type FamilyItem = {
  id: number
  familyCode: string
  parentName: string
  whatsAppNumber: string | null
  cnic: string | null
  address: string
  email: string | null
  students: StudentSummary[]
  _count: { students: number }
}

export default function FamiliesPage() {
  const [families, setFamilies] = useState<FamilyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingFamily, setEditingFamily] = useState<FamilyItem | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Confirm delete dialog state
  const [confirmArchive, setConfirmArchive] = useState<{ id: number; name: string } | null>(null)
  const [archiving, setArchiving] = useState(false)

  const [formData, setFormData] = useState({
    parentName: '',
    whatsAppNumber: '',
    cnic: '',
    address: 'Bhudal Abad, Thari Mirwah, Sindh',
    email: '',
  })

  const fetchFamilies = useCallback(async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      params.set('limit', '200')

      const res = await fetch(`/api/families?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setFamilies(data.families || [])
      }
    } catch (err) {
      console.error('Error fetching families:', err)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    fetchFamilies()
  }, [fetchFamilies])

  const handleOpenAdd = () => {
    setEditingFamily(null)
    setFormData({
      parentName: '',
      whatsAppNumber: '',
      cnic: '',
      address: 'Bhudal Abad, Thari Mirwah, Sindh',
      email: '',
    })
    setFormError(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (family: FamilyItem) => {
    setEditingFamily(family)
    setFormData({
      parentName: family.parentName,
      whatsAppNumber: family.whatsAppNumber || '',
      cnic: family.cnic || '',
      address: family.address,
      email: family.email || '',
    })
    setFormError(null)
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setFormError(null)

    try {
      const url = editingFamily ? `/api/families/${editingFamily.id}` : '/api/families'
      const method = editingFamily ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      if (res.ok) {
        toast.success(editingFamily ? 'Family updated successfully' : 'Family registered successfully')
        setIsModalOpen(false)
        fetchFamilies()
      } else {
        const err = await res.json()
        setFormError(typeof err.error === 'string' ? err.error : 'Failed to save family')
      }
    } catch (err) {
      console.error(err)
      setFormError('Failed to process request')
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
      const res = await fetch(`/api/families/${confirmArchive.id}`, { method: 'DELETE' })
      if (res.ok) {
        toast.success(`Family "${confirmArchive.name}" archived`)
        fetchFamilies()
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to archive family')
      }
    } catch (err) {
      console.error(err)
      toast.error('Error archiving family')
    } finally {
      setArchiving(false)
      setConfirmArchive(null)
    }
  }

  const columns: ColumnDef<FamilyItem>[] = [
    {
      accessorKey: 'familyCode',
      header: 'Family Code',
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-1 rounded">
          {row.original.familyCode}
        </span>
      ),
    },
    {
      accessorKey: 'parentName',
      header: 'Parent / Guardian',
      cell: ({ row }) => (
        <div>
          <Link
            href={`/families/${row.original.id}`}
            className="font-semibold text-blue-600 hover:underline block text-sm"
          >
            {row.original.parentName}
          </Link>
          {row.original.cnic && (
            <div className="text-xs text-slate-400 font-mono">CNIC: {row.original.cnic}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'whatsAppNumber',
      header: 'WhatsApp Contact',
      cell: ({ row }) => {
        const num = row.original.whatsAppNumber
        return num ? (
          <a
            href={`https://wa.me/${num.replace(/[^0-9]/g, '')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 transition"
          >
            <Phone className="w-3.5 h-3.5 text-emerald-600" />
            {num}
          </a>
        ) : (
          <span className="text-xs text-slate-400">None</span>
        )
      },
    },
    {
      accessorKey: 'address',
      header: 'Address',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5 text-xs text-slate-600 max-w-xs truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{row.original.address}</span>
        </div>
      ),
    },
    {
      id: 'children',
      header: 'Enrolled Siblings',
      cell: ({ row }) => {
        const kids = row.original.students || []
        if (kids.length === 0) {
          return <span className="text-xs text-slate-400">No children enrolled</span>
        }
        return (
          <div className="flex flex-wrap gap-1">
            {kids.map((k) => (
              <span
                key={k.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
              >
                {k.name} ({k.class.name})
              </span>
            ))}
          </div>
        )
      },
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => {
        const f = row.original
        return (
          <div className="flex items-center gap-2">
            <Link
              href={`/families/${f.id}`}
              className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
              title="View Family Detail"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
            <button
              onClick={() => handleOpenEdit(f)}
              className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
              title="Edit Family"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDelete(f.id, f.parentName)}
              className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
              title="Archive Family"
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-primary-tint text-primary rounded-[10px] border border-primary/20">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Families Directory</h1>
            <p className="text-xs text-secondary mt-0.5">
              Manage parent accounts, sibling groupings, and household contact details
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Export Dropdown */}
          <div className="relative group">
            <Button variant="secondary" className="text-xs">
              <Download className="w-4 h-4 mr-1.5" />
              Export
              <ChevronDown className="w-3.5 h-3.5 ml-1 text-muted" />
            </Button>
            <div className="absolute right-0 mt-1 w-40 bg-card border border-border rounded-card shadow-float hidden group-hover:block z-20 py-1">
              <a
                href="/api/families/export?format=xlsx"
                download="families_export.xlsx"
                className="block px-4 py-2 text-xs text-foreground hover:bg-slate-50 transition-colors"
              >
                Excel (.xlsx)
              </a>
              <a
                href="/api/families/export?format=csv"
                download="families_export.csv"
                className="block px-4 py-2 text-xs text-foreground hover:bg-slate-50 transition-colors"
              >
                CSV (.csv)
              </a>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={handleOpenAdd}
            className="text-xs"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Family
          </Button>
        </div>
      </div>

      {/* Search Toolbar */}
      <Card className="p-4 flex items-center justify-between gap-4">
        <div className="flex-1 max-w-md">
          <Input
            leadingIcon={Search}
            placeholder="Search by parent name, WhatsApp, CNIC, or family code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="text-xs font-semibold px-3 py-2 rounded-[10px] bg-slate-100 text-secondary border border-border">
          Total: {families.length} families
        </div>
      </Card>

      {/* Main Table */}
      <DataTable
        columns={columns}
        data={families}
        isLoading={loading}
        searchKey="parentName"
        searchPlaceholder="Filter listed families..."
        emptyTitle="No families registered"
        emptyDescription="Create a family account or import students to populate household records."
      />

      {/* Add / Edit Family Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div
            className="bg-card rounded-card max-w-2xl w-full p-6 sm:p-8 shadow-float border border-border my-8 animate-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-border">
              <div>
                <h2 className="font-heading text-xl font-bold text-foreground">
                  {editingFamily ? 'Edit Family Details' : 'Register New Family'}
                </h2>
                <p className="text-xs text-secondary mt-0.5">
                  All children with this parent & WhatsApp will be grouped as siblings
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

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="family-parent-name" required>
                  Parent / Guardian Name
                </Label>
                <Input
                  id="family-parent-name"
                  required
                  value={formData.parentName}
                  onChange={(e) => setFormData({ ...formData, parentName: e.target.value })}
                  placeholder="e.g. Ghulam Mustafa"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="family-whatsapp" required>
                    WhatsApp Number
                  </Label>
                  <PhoneField
                    id="family-whatsapp"
                    required
                    value={formData.whatsAppNumber}
                    onChange={(val) => setFormData({ ...formData, whatsAppNumber: val })}
                  />
                </div>

                <div>
                  <Label htmlFor="family-cnic">
                    CNIC (Optional)
                  </Label>
                  <Input
                    id="family-cnic"
                    value={formData.cnic}
                    onChange={(e) => setFormData({ ...formData, cnic: e.target.value })}
                    placeholder="45201-XXXXXXX-X"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="family-address" required>
                  Home Address
                </Label>
                <Input
                  id="family-address"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Street / Area, City"
                />
              </div>

              <div>
                <Label htmlFor="family-email">
                  Email (Optional)
                </Label>
                <Input
                  id="family-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="parent@example.com"
                />
              </div>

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
                  {editingFamily ? 'Update Family' : 'Create Family'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Archive Dialog */}
      <ConfirmDialog
        open={!!confirmArchive}
        title="Archive Family"
        description={`Are you sure you want to archive family "${confirmArchive?.name}"? All associated student records will remain preserved.`}
        confirmText="Archive Family"
        variant="danger"
        isLoading={archiving}
        onConfirm={handleArchiveConfirm}
        onCancel={() => setConfirmArchive(null)}
      />
    </div>
  )
}
