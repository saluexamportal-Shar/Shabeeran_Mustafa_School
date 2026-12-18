'use client'

import { SCHOOL_ADDRESS, SCHOOL_NAME, SCHOOL_SHORT_NAME } from '@/lib/school'
import { privatePhotoUrl } from '@/lib/photo-url'
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  QrCode,
  Printer,
  RefreshCw,
  Search,
  Users,
  GraduationCap,
  CheckCircle2,
  Phone,
  ShieldCheck,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  PageHeader,
  FlipCard,
  ConfirmDialog,
  Skeleton,
  EmptyState,
} from '@/components/ui'

type ClassItem = {
  id: number
  name: string
  sections: { id: number; name: string }[]
}

type StudentCardItem = {
  id: number
  studentCode: string
  name: string
  fatherName: string | null
  rollNumber: string
  photoUrl: string | null
  qrToken: string
  qrTokenIssuedAt: string
  class: { id: number; name: string }
  section: { id: number; name: string }
  family: { parentName: string; whatsAppNumber: string | null }
}

type StaffCardItem = {
  id: number
  staffCode: string
  name: string
  designation: string | null
  phone: string
  photoUrl: string | null
  qrToken: string
  qrTokenIssuedAt: string
}

export default function QrCardsPage() {
  const [activeTab, setActiveTab] = useState<'students' | 'staff'>('students')
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>('')
  const [selectedSectionId, setSelectedSectionId] = useState<string>('')
  const [search, setSearch] = useState('')

  // Data
  const [students, setStudents] = useState<StudentCardItem[]>([])
  const [staffList, setStaffList] = useState<StaffCardItem[]>([])
  const [loading, setLoading] = useState(true)

  // QR Data URLs cache in client state
  const [qrImages, setQrImages] = useState<Record<string, string>>({})

  // Reissue modal state
  const [reissueTarget, setReissueTarget] = useState<{
    type: 'student' | 'staff'
    id: number
    name: string
    code: string
  } | null>(null)
  const [reissuing, setReissuing] = useState(false)

  // Fetch reference classes
  useEffect(() => {
    async function fetchClasses() {
      try {
        const res = await fetch('/api/classes')
        if (res.ok) {
          const data = await res.json()
          setClasses(data.classes || [])
        }
      } catch (err) {
        console.error('Error fetching classes:', err)
      }
    }
    fetchClasses()
  }, [])

  // Fetch students or staff
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      if (activeTab === 'students') {
        const params = new URLSearchParams()
        if (search) params.set('search', search)
        if (selectedClassId) params.set('classId', selectedClassId)
        if (selectedSectionId) params.set('sectionId', selectedSectionId)
        params.set('limit', '100')

        const res = await fetch(`/api/students?${params.toString()}`)
        if (res.ok) {
          const data = await res.json()
          setStudents(data.students || [])
        }
      } else {
        const res = await fetch('/api/staff')
        if (res.ok) {
          const data = await res.json()
          setStaffList(data.staff || [])
        }
      }
    } catch (err) {
      console.error(err)
      toast.error('Failed to load card records')
    } finally {
      setLoading(false)
    }
  }, [activeTab, search, selectedClassId, selectedSectionId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Generate QR code data URLs on the client for instant visual preview
  useEffect(() => {
    async function generateQrs() {
      try {
        const QRCode = (await import('qrcode')).default
        const newQrImages: Record<string, string> = {}

        if (activeTab === 'students') {
          for (const s of students) {
            if (s.qrToken && !qrImages[s.qrToken]) {
              newQrImages[s.qrToken] = await QRCode.toDataURL(s.qrToken, {
                width: 200,
                margin: 0,
                color: { dark: '#0f172a', light: '#ffffff' },
              })
            }
          }
        } else {
          for (const st of staffList) {
            if (st.qrToken && !qrImages[st.qrToken]) {
              newQrImages[st.qrToken] = await QRCode.toDataURL(st.qrToken, {
                width: 200,
                margin: 0,
                color: { dark: '#0f172a', light: '#ffffff' },
              })
            }
          }
        }

        if (Object.keys(newQrImages).length > 0) {
          setQrImages((prev) => ({ ...prev, ...newQrImages }))
        }
      } catch (err) {
        console.error('Error generating preview QR:', err)
      }
    }

    generateQrs()
  }, [students, staffList, activeTab, qrImages])

  const filterSections = useMemo(() => {
    if (!selectedClassId) return []
    const cls = classes.find((c) => c.id === parseInt(selectedClassId))
    return cls?.sections || []
  }, [classes, selectedClassId])

  const handleReissueConfirm = async () => {
    if (!reissueTarget) return
    try {
      setReissuing(true)
      const res = await fetch('/api/qr/reissue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: reissueTarget.type,
          id: reissueTarget.id,
        }),
      })

      if (res.ok) {
        toast.success(`Identity card reissued for "${reissueTarget.name}"`)
        setReissueTarget(null)
        fetchData()
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to reissue card')
      }
    } catch (e) {
      console.error(e)
      toast.error('Error reissuing card')
    } finally {
      setReissuing(false)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Page Header */}
      <PageHeader
        title="QR Identity Cards"
        description="Verifiable, cryptographic student & staff identity cards with interactive 3D front/back preview and batch PDF generation"
        icon={QrCode}
        actions={
          activeTab === 'students' ? (
            <a
              href={`/api/qr/cards?type=student${selectedClassId ? `&classId=${selectedClassId}` : ''}${selectedSectionId ? `&sectionId=${selectedSectionId}` : ''}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-sm font-semibold bg-primary text-white hover:bg-primary-hover shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Batch Print Student Cards (PDF)
            </a>
          ) : (
            <a
              href="/api/qr/cards?type=staff"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Batch Print Staff Cards (PDF)
            </a>
          )
        }
      />

      {/* Tabs */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('students')}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'students'
              ? 'border-primary text-primary'
              : 'border-transparent text-secondary hover:text-foreground'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          Student Cards ({students.length})
        </button>
        <button
          onClick={() => setActiveTab('staff')}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'staff'
              ? 'border-primary text-primary'
              : 'border-transparent text-secondary hover:text-foreground'
          }`}
        >
          <Users className="w-4 h-4" />
          Faculty & Staff Cards ({staffList.length})
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-card p-4 rounded-card border border-border shadow-2xs flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            placeholder={
              activeTab === 'students'
                ? 'Search students by name, roll, or ID code...'
                : 'Search staff by name or code...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-9.5 pr-4 text-sm rounded-[10px] bg-background border border-border text-foreground placeholder:text-muted focus:outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 transition-all shadow-2xs"
          />
        </div>

        {activeTab === 'students' && (
          <>
            <div className="min-w-[140px]">
              <select
                value={selectedClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value)
                  setSelectedSectionId('')
                }}
                className="w-full h-10 px-3 text-xs rounded-[10px] border border-border bg-card text-foreground font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Class {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[130px]">
              <select
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                disabled={!selectedClassId}
                className="w-full h-10 px-3 text-xs rounded-[10px] border border-border bg-card text-foreground font-medium disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
              >
                <option value="">All Sections</option>
                {filterSections.map((s: { id: number; name: string }) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* Cards 3D Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-80 w-full rounded-card" />
          ))}
        </div>
      ) : activeTab === 'students' ? (
        students.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No students found"
            description="Register students or import them from Excel to generate verifiable identity cards."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {students.map((student) => {
              const qrSrc = qrImages[student.qrToken]

              // Front Face (Photo, Student Credentials, Class Placement)
              const frontFace = (
                <div className="bg-card rounded-card border border-border shadow-card overflow-hidden h-full flex flex-col justify-between">
                  {/* Top Header */}
                  <div className="bg-slate-900 text-white px-4 py-3 text-center">
                    <div className="font-heading text-xs font-bold tracking-wider uppercase">
                      {SCHOOL_NAME}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">{SCHOOL_ADDRESS}</div>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 flex flex-col items-center text-center space-y-3 flex-1 justify-center">
                    <div className="relative">
                      {student.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={privatePhotoUrl(student.photoUrl)}
                          alt={student.name}
                          className="w-18 h-18 rounded-full object-cover border-2 border-primary/20 shadow-xs"
                        />
                      ) : (
                        <div className="w-18 h-18 rounded-full bg-primary-tint text-primary font-heading font-bold flex items-center justify-center text-xl border-2 border-primary/20 shadow-xs">
                          {student.name.charAt(0)}
                        </div>
                      )}
                      <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-0.5 border-2 border-card">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <h3 className="font-heading font-bold text-base text-foreground">
                        {student.name}
                      </h3>
                      <p className="text-xs text-secondary">
                        S/O {student.fatherName || '—'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-[6px] text-xs font-bold bg-primary-tint text-primary border border-primary/20">
                        Class {student.class.name} - Sec {student.section.name}
                      </span>
                      <span className="px-2.5 py-1 rounded-[6px] text-xs font-mono font-bold bg-muted/30 text-secondary border border-border">
                        Roll #{student.rollNumber}
                      </span>
                    </div>

                    <div className="text-caption font-mono text-secondary">
                      ID: {student.studentCode}
                    </div>
                  </div>

                  {/* Bottom Strip */}
                  <div className="px-4 py-2 bg-muted/20 border-t border-border text-xs text-secondary flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-xs">Student ID Card</span>
                    <span className="tabular-nums">Issued: {student.qrTokenIssuedAt.split('T')[0]}</span>
                  </div>
                </div>
              )

              // Back Face (QR Code, Security Verification, Guardian WhatsApp)
              const backFace = (
                <div className="bg-card rounded-card border border-border shadow-card overflow-hidden h-full flex flex-col justify-between">
                  {/* Back Header */}
                  <div className="bg-primary text-white px-4 py-2.5 text-center">
                    <div className="font-heading text-xs font-bold tracking-wider uppercase">
                      Official Security & Verification
                    </div>
                    <div className="text-xs text-white/80">Tamper-Resistant Cryptographic QR</div>
                  </div>

                  {/* Back Content */}
                  <div className="p-4 flex flex-col items-center justify-center text-center space-y-2 flex-1">
                    <div className="p-2.5 bg-white border border-border rounded-xl shadow-card inline-block">
                      {qrSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={qrSrc}
                          alt="Student QR Code"
                          className="w-28 h-28 object-contain"
                        />
                      ) : (
                        <div className="w-28 h-28 bg-muted/20 flex items-center justify-center text-xs text-muted">
                          Generating QR...
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-medium text-foreground">
                      Scan with authorized camera for daily attendance
                    </p>

                    {student.family.whatsAppNumber && (
                      <div className="pt-1">
                        <span className="text-xs text-secondary uppercase tracking-wider block">Guardian Contact</span>
                        <a
                          href={`https://wa.me/${student.family.whatsAppNumber.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-200 mt-0.5 transition-colors"
                        >
                          <Phone className="w-3 h-3 text-emerald-600" />
                          {student.family.whatsAppNumber}
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Notice Footer */}
                  <div className="px-4 py-2 bg-muted/20 border-t border-border text-xs text-secondary text-center">
                    Non-transferable. Report lost cards to admin office immediately.
                  </div>
                </div>
              )

              return (
                <div key={student.id} className="space-y-3">
                  {/* 3D FlipCard container */}
                  <FlipCard
                    front={frontFace}
                    back={backFace}
                    className="h-84 w-full"
                    flipHint="Flip for QR Code"
                    backFlipHint="Flip for Student Info"
                    ariaLabel={`ID card for ${student.name}`}
                  />

                  {/* Outer action buttons */}
                  <div className="p-2.5 bg-card rounded-[10px] border border-border flex items-center justify-between gap-2 shadow-2xs">
                    <a
                      href={`/api/qr/cards?type=student&studentId=${student.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold bg-background hover:bg-muted/30 border border-border text-foreground rounded-[8px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-secondary" />
                      Print Card
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        setReissueTarget({
                          type: 'student',
                          id: student.id,
                          name: student.name,
                          code: student.studentCode,
                        })
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-[8px] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reissue
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : (
        /* Staff Cards */
        staffList.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No faculty members found"
            description="Add staff members under User Management to generate official employee cards."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {staffList.map((staff) => {
              const qrSrc = qrImages[staff.qrToken]

              // Staff Front Face
              const frontFace = (
                <div className="bg-card rounded-card border border-border shadow-card overflow-hidden h-full flex flex-col justify-between">
                  <div className="bg-teal-900 text-white px-4 py-3 text-center">
                    <div className="font-heading text-xs font-bold tracking-wider uppercase">
                      {SCHOOL_NAME}
                    </div>
                    <div className="text-xs text-teal-200 mt-0.5">Faculty & Staff Official Card</div>
                  </div>

                  <div className="p-5 flex flex-col items-center text-center space-y-3 flex-1 justify-center">
                    <div className="relative">
                      {staff.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={privatePhotoUrl(staff.photoUrl)}
                          alt={staff.name}
                          className="w-18 h-18 rounded-full object-cover border-2 border-teal-200 shadow-xs"
                        />
                      ) : (
                        <div className="w-18 h-18 rounded-full bg-teal-50 text-teal-700 font-heading font-bold flex items-center justify-center text-xl border-2 border-teal-200 shadow-xs">
                          {staff.name.charAt(0)}
                        </div>
                      )}
                      <div className="absolute -bottom-1 -right-1 bg-teal-600 rounded-full p-0.5 border-2 border-card">
                        <ShieldCheck className="w-3.5 h-3.5 text-white" />
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <h3 className="font-heading font-bold text-base text-foreground">
                        {staff.name}
                      </h3>
                      <p className="text-xs font-semibold text-teal-700">
                        {staff.designation || 'Faculty Member'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-[6px] text-xs font-mono font-bold bg-teal-50 text-teal-800 border border-teal-200">
                        Code: {staff.staffCode}
                      </span>
                      <span className="px-2.5 py-1 rounded-[6px] text-xs font-mono text-secondary bg-muted/30 border border-border">
                        {staff.phone}
                      </span>
                    </div>
                  </div>

                  <div className="px-4 py-2 bg-muted/20 border-t border-border text-xs text-secondary flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-xs">Faculty Pass</span>
                    <span className="tabular-nums">Issued: {staff.qrTokenIssuedAt.split('T')[0]}</span>
                  </div>
                </div>
              )

              // Staff Back Face
              const backFace = (
                <div className="bg-card rounded-card border border-border shadow-card overflow-hidden h-full flex flex-col justify-between">
                  <div className="bg-teal-800 text-white px-4 py-2.5 text-center">
                    <div className="font-heading text-xs font-bold tracking-wider uppercase">
                      Faculty QR Token
                    </div>
                    <div className="text-xs text-white/80">Staff Verification Key</div>
                  </div>

                  <div className="p-4 flex flex-col items-center justify-center text-center space-y-2 flex-1">
                    <div className="p-2.5 bg-white border border-border rounded-xl shadow-card inline-block">
                      {qrSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={qrSrc} alt="Staff QR Code" className="w-28 h-28 object-contain" />
                      ) : (
                        <div className="w-28 h-28 bg-muted/20 flex items-center justify-center text-xs text-muted">
                          Generating QR...
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-medium text-foreground">
                      Scan at gate scanner for faculty check-in
                    </p>

                    <div className="text-xs text-secondary font-mono pt-1">
                      Phone: <span className="text-foreground font-semibold">{staff.phone}</span>
                    </div>
                  </div>

                  <div className="px-4 py-2 bg-muted/20 border-t border-border text-xs text-secondary text-center">
                    {SCHOOL_SHORT_NAME} · Staff credential
                  </div>
                </div>
              )

              return (
                <div key={staff.id} className="space-y-3">
                  <FlipCard
                    front={frontFace}
                    back={backFace}
                    className="h-84 w-full"
                    flipHint="Flip for QR Code"
                    backFlipHint="Flip for Staff Info"
                    ariaLabel={`ID card for ${staff.name}`}
                  />

                  <div className="p-2.5 bg-card rounded-[10px] border border-border flex items-center justify-between gap-2 shadow-2xs">
                    <a
                      href={`/api/qr/cards?type=staff&staffId=${staff.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold bg-background hover:bg-muted/30 border border-border text-foreground rounded-[8px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-secondary" />
                      Print Card
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        setReissueTarget({
                          type: 'staff',
                          id: staff.id,
                          name: staff.name,
                          code: staff.staffCode,
                        })
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-[8px] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reissue
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}

      {/* Reissue Confirmation Dialog */}
      <ConfirmDialog
        open={reissueTarget !== null}
        title="Reissue Identity Card?"
        description={`Reissuing will immediately invalidate the existing QR code for ${reissueTarget?.name} (${reissueTarget?.code}). The old physical card will no longer work for attendance scanning.`}
        confirmText="Invalidate & Reissue"
        variant="danger"
        isLoading={reissuing}
        onConfirm={handleReissueConfirm}
        onCancel={() => setReissueTarget(null)}
      />
    </div>
  )
}
