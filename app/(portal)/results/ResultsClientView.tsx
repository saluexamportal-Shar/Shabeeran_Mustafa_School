'use client'

import { SCHOOL_NAME } from '@/lib/school'
import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import type { Role } from '@prisma/client'
import {
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  ScanLine,
  Sparkles,
  Unlock,
  GraduationCap,
  User,
} from 'lucide-react'
import {
  PageHeader,
  Card,
  KpiCard,
  Button,
  Badge,
  Input,
  Select,
  EmptyState,
  Skeleton,
} from '@/components/ui'
import { calculateGrade, getOrdinal } from '@/lib/results'

interface Exam {
  id: number
  name: string
  term: string
  academicYear: string
  classId: number
  isLocked: boolean
  class: { id: number; name: string }
  _count?: { examMarks: number }
}

interface ClassItem {
  id: number
  name: string
  sections: { id: number; name: string }[]
  subjects: { id: number; name: string }[]
}

interface GazetteData {
  exam: Exam
  subjects: { id: number; name: string; code?: string }[]
  rankedRoster: {
    studentId: number
    studentName: string
    rollNumber: string
    studentCode: string
    sectionName: string
    subjectMarks: Record<number, { obtained: number; max: number; grade: string }>
    totalMaxMarks: number
    totalObtainedMarks: number
    percentage: number
    grade: string
    remark: string
    position: number
    isPassing: boolean
  }[]
  stats: {
    totalStudents: number
    passedCount: number
    failedCount: number
    passPercentage: number
    highestMarks: number
    classAveragePercentage: number
  }
}

interface MarkRosterStudent {
  studentId: number
  rollNumber: string
  studentName: string
  studentCode: string
  fatherName: string | null
  maxMarks: number
  obtainedMarks: number | null
  grade: string | null
  percentage: number | null
  isPassing: boolean | null
}

export default function ResultsClientView({ role }: { role: Role }) {
  const isAdminOrHeadmaster = role === 'admin' || role === 'headmaster'
  const isParentOrStudent = role === 'parent' || role === 'student'

  const [activeTab, setActiveTab] = useState<'gazette' | 'entry' | 'cards'>(
    isParentOrStudent ? 'cards' : 'gazette'
  )

  // Classes & Structure
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>('')
  const [exams, setExams] = useState<Exam[]>([])
  const [selectedExamId, setSelectedExamId] = useState<string>('')

  // Gazette State
  const [gazette, setGazette] = useState<GazetteData | null>(null)
  const [loadingGazette, setLoadingGazette] = useState(false)

  // Marks Entry State
  const [entrySectionId, setEntrySectionId] = useState<string>('')
  const [entrySubjectId, setEntrySubjectId] = useState<string>('')
  const [entryRoster, setEntryRoster] = useState<MarkRosterStudent[]>([])
  const [loadingEntry, setLoadingEntry] = useState(false)
  const [savingMarks, setSavingMarks] = useState(false)
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null)

  // Create Exam Modal State
  const [createExamOpen, setCreateExamOpen] = useState(false)
  const [examName, setExamName] = useState('')
  const [examTerm, setExamTerm] = useState('Annual')
  const [examYear, setExamYear] = useState('2026-27')
  const [examClassId, setExamClassId] = useState('')
  const [submittingExam, setSubmittingExam] = useState(false)

  // Card View State
  const [selectedCardStudentId, setSelectedCardStudentId] = useState<string>('')

  // Initial fetch of classes
  useEffect(() => {
    fetch('/api/classes')
      .then((r) => r.json())
      .then((d) => {
        const cls = d.classes || []
        setClasses(cls)
        if (cls.length > 0) {
          setSelectedClassId(String(cls[0].id))
          setExamClassId(String(cls[0].id))
          if (cls[0].sections?.length > 0) {
            setEntrySectionId(String(cls[0].sections[0].id))
          }
        }
      })
      .catch(console.error)
  }, [])

  // Fetch exams whenever selectedClassId changes
  const fetchExams = useCallback(async () => {
    if (!selectedClassId) return
    try {
      const res = await fetch(`/api/results/exams?classId=${selectedClassId}`)
      const data = await res.json()
      const exList = data.exams || []
      setExams(exList)
      if (exList.length > 0) {
        setSelectedExamId(String(exList[0].id))
      } else {
        setSelectedExamId('')
        setGazette(null)
      }
    } catch (err) {
      console.error(err)
    }
  }, [selectedClassId])

  useEffect(() => {
    fetchExams()
  }, [fetchExams])

  // Fetch gazette whenever selectedExamId changes
  const fetchGazette = useCallback(async () => {
    if (!selectedExamId) {
      setGazette(null)
      return
    }
    setLoadingGazette(true)
    try {
      const res = await fetch(`/api/results/gazette?examId=${selectedExamId}`)
      if (!res.ok) throw new Error('Failed to load gazette')
      const data = await res.json()
      setGazette(data)
      if (data.rankedRoster?.length > 0 && !selectedCardStudentId) {
        setSelectedCardStudentId(String(data.rankedRoster[0].studentId))
      }
    } catch (err) {
      console.error(err)
      setGazette(null)
    } finally {
      setLoadingGazette(false)
    }
  }, [selectedExamId, selectedCardStudentId])

  useEffect(() => {
    if (activeTab === 'gazette' || activeTab === 'cards') {
      fetchGazette()
    }
  }, [fetchGazette, activeTab])

  // Fetch Marks Entry roster
  const fetchEntryRoster = useCallback(async () => {
    if (!selectedExamId || !entrySectionId || !entrySubjectId) {
      setEntryRoster([])
      return
    }
    setLoadingEntry(true)
    setSaveSuccessNotice(null)
    try {
      const res = await fetch(
        `/api/results/marks?examId=${selectedExamId}&sectionId=${entrySectionId}&subjectId=${entrySubjectId}`
      )
      if (!res.ok) throw new Error('Failed to load marks roster')
      const data = await res.json()
      setEntryRoster(data.roster || [])
    } catch (err) {
      console.error(err)
      setEntryRoster([])
    } finally {
      setLoadingEntry(false)
    }
  }, [selectedExamId, entrySectionId, entrySubjectId])

  useEffect(() => {
    if (activeTab === 'entry') {
      fetchEntryRoster()
    }
  }, [fetchEntryRoster, activeTab])

  // Lock / Unlock Exam
  const handleToggleLock = async () => {
    if (!selectedExamId) return
    try {
      const currentExam = exams.find((e) => e.id === parseInt(selectedExamId, 10))
      const res = await fetch(`/api/results/exams/${selectedExamId}/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isLocked: !currentExam?.isLocked }),
      })
      if (!res.ok) throw new Error('Failed to toggle exam lock')
      await fetchExams()
      if (activeTab === 'gazette') await fetchGazette()
      if (activeTab === 'entry') await fetchEntryRoster()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Error updating lock')
    }
  }

  // Create New Exam
  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmittingExam(true)
    try {
      const res = await fetch('/api/results/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: examName,
          term: examTerm,
          academicYear: examYear,
          classId: parseInt(examClassId, 10),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create exam')
      setCreateExamOpen(false)
      setExamName('')
      await fetchExams()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Error creating exam')
    } finally {
      setSubmittingExam(false)
    }
  }

  // Save Marks in Entry Register
  const handleSaveMarks = async () => {
    if (!selectedExamId || !entrySectionId || !entrySubjectId) return
    setSavingMarks(true)
    setSaveSuccessNotice(null)
    try {
      const marksPayload = entryRoster.map((r) => ({
        studentId: r.studentId,
        obtainedMarks: r.obtainedMarks,
        maxMarks: r.maxMarks,
      }))

      const res = await fetch('/api/results/marks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId: parseInt(selectedExamId, 10),
          sectionId: parseInt(entrySectionId, 10),
          subjectId: parseInt(entrySubjectId, 10),
          marks: marksPayload,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save marks')
      setSaveSuccessNotice(data.message)
      await fetchEntryRoster()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Error saving marks')
    } finally {
      setSavingMarks(false)
    }
  }

  const selectedClass = classes.find((c) => c.id === parseInt(selectedClassId, 10))
  const selectedExam = exams.find((e) => e.id === parseInt(selectedExamId, 10))

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Examinations & Results"
        description="Term examination gazettes, teacher marks entry register, and official student result cards"
        breadcrumbs="Dashboard / Academics / Results & Gazette"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(isAdminOrHeadmaster || role === 'teacher' || role === 'attendanceMarker') && (
              <Button asChild variant="outline" size="sm">
                <Link href="/exam-attendance">
                  <ScanLine className="h-4 w-4" />
                  Exam attendance
                </Link>
              </Button>
            )}
            {isAdminOrHeadmaster && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCreateExamOpen(true)}
                className="gap-2 border-primary/20 text-primary hover:bg-primary/5"
              >
                <Plus className="h-4 w-4" />
                New Examination
              </Button>
            )}
            {selectedExam && isAdminOrHeadmaster && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleToggleLock}
                className={`gap-2 ${
                  selectedExam.isLocked
                    ? 'border-amber-300 text-amber-700 hover:bg-amber-50'
                    : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                {selectedExam.isLocked ? (
                  <>
                    <Unlock className="h-4 w-4" />
                    Unlock Exam
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Lock Exam
                  </>
                )}
              </Button>
            )}
            {selectedExam && (
              <Button
                size="sm"
                onClick={() =>
                  window.open(`/api/results/pdf/gazette?examId=${selectedExam.id}`, '_blank')
                }
                className="gap-2 bg-primary text-white hover:bg-primary-hover shadow-sm"
              >
                <Download className="h-4 w-4" />
                Print Gazette PDF
              </Button>
            )}
          </div>
        }
      />

      {/* Primary Navigation Tabs */}
      <div className="flex border-b border-border/80 gap-6">
        {!isParentOrStudent && (
          <button
            onClick={() => setActiveTab('gazette')}
            className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'gazette'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Class Gazette & Ranking
          </button>
        )}
        {!isParentOrStudent && (
          <button
            onClick={() => setActiveTab('entry')}
            className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'entry'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Marks Entry Register
          </button>
        )}
        <button
          onClick={() => setActiveTab('cards')}
          className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
            activeTab === 'cards'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Award className="h-4 w-4" />
          Official Result Cards
        </button>
      </div>

      {/* Selection Control Bar */}
      <Card className="p-4 bg-card/60 backdrop-blur-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-center">
          <div>
            <label className="text-xs font-semibold text-muted-foreground block mb-1">
              Select Grade / Class
            </label>
            <Select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-9"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Class {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground block mb-1">
              Select Examination
            </label>
            <Select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="h-9"
              disabled={exams.length === 0}
            >
              {exams.length === 0 ? (
                <option value="">No exams found for this class</option>
              ) : (
                exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.term} - {ex.academicYear})
                  </option>
                ))
              )}
            </Select>
          </div>

          {activeTab === 'entry' && selectedClass && (
            <>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Section
                </label>
                <Select
                  value={entrySectionId}
                  onChange={(e) => setEntrySectionId(e.target.value)}
                  className="h-9"
                >
                  {selectedClass.sections?.map((s) => (
                    <option key={s.id} value={s.id}>
                      Section {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Subject
                </label>
                <Select
                  value={entrySubjectId}
                  onChange={(e) => setEntrySubjectId(e.target.value)}
                  className="h-9"
                >
                  <option value="">Choose Subject...</option>
                  {selectedClass.subjects?.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}

          {activeTab === 'cards' && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">
                Select Student
              </label>
              <Select
                value={selectedCardStudentId}
                onChange={(e) => setSelectedCardStudentId(e.target.value)}
                className="h-9"
                disabled={!gazette || gazette.rankedRoster.length === 0}
              >
                {gazette?.rankedRoster.map((st) => (
                  <option key={st.studentId} value={st.studentId}>
                    Roll #{st.rollNumber} — {st.studentName}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      </Card>

      {/* ─────────────────────────────────────────────────────────────
          TAB 1: CLASS GAZETTE & RANKING
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'gazette' && (
        <div className="space-y-6">
          {/* Summary KPI Cards */}
          {gazette?.stats && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <KpiCard
                title="Total Candidates"
                value={gazette.stats.totalStudents.toLocaleString()}
                icon={GraduationCap}
                accent="indigo"
                subtitle="Enrolled examinees"
              />
              <KpiCard
                title="Class Pass Rate"
                value={`${gazette.stats.passPercentage}%`}
                icon={CheckCircle2}
                accent="emerald"
                subtitle={`${gazette.stats.passedCount} passed / ${gazette.stats.failedCount} failed`}
              />
              <KpiCard
                title="Class Average"
                value={`${gazette.stats.classAveragePercentage}%`}
                icon={Award}
                accent="sky"
                subtitle="Overall mean score"
              />
              <KpiCard
                title="Highest Marks"
                value={gazette.stats.highestMarks.toLocaleString()}
                icon={Sparkles}
                accent="amber"
                subtitle="Top score in class"
              />
            </div>
          )}

          {/* Exam Status Banner */}
          {selectedExam && (
            <div
              className={`rounded-xl border p-3 flex items-center justify-between text-xs ${
                selectedExam.isLocked
                  ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {selectedExam.isLocked ? (
                  <Lock className="h-4 w-4 text-amber-700" />
                ) : (
                  <Unlock className="h-4 w-4 text-emerald-700" />
                )}
                <span className="font-semibold">
                  {selectedExam.isLocked
                    ? 'Examination marks are locked by Headmaster. Grades are finalized.'
                    : 'Examination marks entry is currently OPEN for assigned teachers.'}
                </span>
              </div>
              <Badge variant="outline" className={selectedExam.isLocked ? 'border-amber-300' : 'border-emerald-300'}>
                {selectedExam.isLocked ? 'LOCKED' : 'OPEN FOR MARKS'}
              </Badge>
            </div>
          )}

          {/* Gazette Table */}
          <Card className="overflow-hidden border-border/80 shadow-sm">
            <div className="border-b border-border/70 bg-muted/20 px-6 py-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Class Merit Gazette — {selectedExam?.name || 'Examination'}
              </h3>
              {gazette && (
                <span className="text-xs text-muted-foreground">
                  {gazette.rankedRoster.length} Ranked Candidates
                </span>
              )}
            </div>

            {loadingGazette ? (
              <div className="p-8 space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : !gazette || gazette.rankedRoster.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No examination marks recorded"
                description="No candidate marks have been entered for this examination yet. Switch to the Marks Entry Register tab to submit marks."
                action={
                  <Button onClick={() => setActiveTab('entry')} size="sm">
                    Enter Marks Now
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 font-semibold uppercase text-muted-foreground">
                      <th className="px-4 py-3 text-center w-12">Pos</th>
                      <th className="px-4 py-3 w-16">Roll</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3 text-center">Sec</th>
                      {gazette.subjects.map((sub) => (
                        <th key={sub.id} className="px-3 py-3 text-center">
                          {sub.code || sub.name}
                        </th>
                      ))}
                      <th className="px-4 py-3 text-center font-bold">Total</th>
                      <th className="px-4 py-3 text-center font-bold">%</th>
                      <th className="px-4 py-3 text-center">Grade</th>
                      <th className="px-4 py-3 text-center">Result</th>
                      <th className="px-4 py-3 text-right">Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {gazette.rankedRoster.map((r) => {
                      const isTop3 = r.position <= 3
                      return (
                        <tr
                          key={r.studentId}
                          className={`hover:bg-muted/15 transition-colors ${
                            isTop3 ? 'bg-amber-50/20' : ''
                          }`}
                        >
                          <td className="px-4 py-2.5 text-center font-bold">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[11px] ${
                                r.position === 1
                                  ? 'bg-amber-100 text-amber-800'
                                  : r.position === 2
                                  ? 'bg-slate-200 text-slate-800'
                                  : r.position === 3
                                  ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              {getOrdinal(r.position)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-muted-foreground">
                            {r.rollNumber}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-foreground">
                            {r.studentName}
                          </td>
                          <td className="px-4 py-2.5 text-center text-muted-foreground font-mono">
                            {r.sectionName}
                          </td>
                          {gazette.subjects.map((sub) => {
                            const sm = r.subjectMarks[sub.id]
                            return (
                              <td
                                key={sub.id}
                                className="px-3 py-2.5 text-center tabular-nums text-foreground"
                              >
                                {sm ? (
                                  <span className={sm.obtained < sm.max * 0.33 ? 'text-rose-600 font-bold' : ''}>
                                    {sm.obtained}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            )
                          })}
                          <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-foreground">
                            {r.totalObtainedMarks}/{r.totalMaxMarks}
                          </td>
                          <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-foreground">
                            {r.percentage}%
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-bold ${
                                r.grade === 'A-1' || r.grade === 'A'
                                  ? 'border-emerald-300 text-emerald-800 bg-emerald-50'
                                  : r.grade === 'F'
                                  ? 'border-rose-300 text-rose-800 bg-rose-50'
                                  : 'border-slate-300 text-slate-800 bg-slate-50'
                              }`}
                            >
                              {r.grade}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-center font-bold text-[11px]">
                            {r.isPassing ? (
                              <span className="text-emerald-700">PASS</span>
                            ) : (
                              <span className="text-rose-700">FAIL</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-primary"
                              onClick={() => {
                                setSelectedCardStudentId(String(r.studentId))
                                setActiveTab('cards')
                              }}
                            >
                              View Card
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 2: MARKS ENTRY REGISTER
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'entry' && (
        <div className="space-y-6">
          {/* Lock notice */}
          {selectedExam?.isLocked && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3">
              <Lock className="h-5 w-5 text-amber-700 shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-amber-900">
                  Marks Entry Locked
                </h4>
                <p className="text-xs text-amber-700 mt-0.5">
                  This examination has been officially locked by the Headmaster. Existing marks are in read-only mode and cannot be modified.
                </p>
              </div>
            </div>
          )}

          {/* Success banner */}
          {saveSuccessNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
              <span className="text-sm font-medium">{saveSuccessNotice}</span>
            </div>
          )}

          <Card className="overflow-hidden border-border/80 shadow-sm">
            <div className="border-b border-border/70 bg-muted/20 px-6 py-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Marks Entry Register Roster
                </h3>
                <p className="text-xs text-muted-foreground">
                  Enter student marks out of maximum marks. System calculates grade and percentages automatically.
                </p>
              </div>
              <Button
                size="sm"
                onClick={handleSaveMarks}
                isLoading={savingMarks}
                disabled={selectedExam?.isLocked || entryRoster.length === 0}
                className="gap-2 bg-primary text-white"
              >
                <Sparkles className="h-4 w-4" />
                Save Marks
              </Button>
            </div>

            {loadingEntry ? (
              <div className="p-8 space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : !entrySubjectId ? (
              <EmptyState
                icon={BookOpen}
                title="Select a subject to begin"
                description="Please choose a subject and section from the toolbar above to load the student marks roster."
              />
            ) : entryRoster.length === 0 ? (
              <EmptyState
                icon={User}
                title="No students found in this section"
                description="Ensure active students are enrolled in this class and section."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                      <th className="px-6 py-3 w-16">Roll</th>
                      <th className="px-6 py-3">Student Name</th>
                      <th className="px-6 py-3">Father Name</th>
                      <th className="px-6 py-3 text-center w-28">Max Marks</th>
                      <th className="px-6 py-3 text-center w-36">Obtained Marks</th>
                      <th className="px-6 py-3 text-center w-24">%</th>
                      <th className="px-6 py-3 text-center w-24">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {entryRoster.map((student, idx) => {
                      const gradeInfo =
                        student.obtainedMarks !== null
                          ? calculateGrade(student.obtainedMarks, student.maxMarks)
                          : null

                      return (
                        <tr key={student.studentId} className="hover:bg-muted/10 transition-colors">
                          <td className="px-6 py-3 font-mono font-medium text-foreground">
                            {student.rollNumber}
                          </td>
                          <td className="px-6 py-3 font-medium text-foreground">
                            {student.studentName}
                          </td>
                          <td className="px-6 py-3 text-muted-foreground text-xs">
                            {student.fatherName || '—'}
                          </td>
                          <td className="px-6 py-3 text-center">
                            <Input
                              type="number"
                              min="1"
                              max="200"
                              value={student.maxMarks}
                              disabled={selectedExam?.isLocked}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || 100
                                setEntryRoster((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, maxMarks: val } : item
                                  )
                                )
                              }}
                              className="h-8 w-20 mx-auto text-center tabular-nums"
                            />
                          </td>
                          <td className="px-6 py-3 text-center">
                            <Input
                              type="number"
                              min="0"
                              max={student.maxMarks}
                              value={
                                student.obtainedMarks !== null && student.obtainedMarks !== undefined
                                  ? student.obtainedMarks
                                  : ''
                              }
                              disabled={selectedExam?.isLocked}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : parseInt(e.target.value, 10)
                                setEntryRoster((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, obtainedMarks: val } : item
                                  )
                                )
                              }}
                              placeholder="0"
                              className="h-8 w-24 mx-auto text-center font-bold tabular-nums"
                            />
                          </td>
                          <td className="px-6 py-3 text-center tabular-nums font-medium text-foreground">
                            {gradeInfo ? `${gradeInfo.percentage}%` : '—'}
                          </td>
                          <td className="px-6 py-3 text-center">
                            {gradeInfo ? (
                              <Badge
                                variant="outline"
                                className={`text-[11px] font-bold ${
                                  gradeInfo.grade === 'A-1' || gradeInfo.grade === 'A'
                                    ? 'border-emerald-300 text-emerald-800 bg-emerald-50'
                                    : gradeInfo.grade === 'F'
                                    ? 'border-rose-300 text-rose-800 bg-rose-50'
                                    : 'border-slate-300 text-slate-800 bg-slate-50'
                                }`}
                              >
                                {gradeInfo.grade}
                              </Badge>
                            ) : (
                              '—'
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
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 3: INDIVIDUAL STUDENT RESULT CARDS
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'cards' && (
        <div className="space-y-6">
          {loadingGazette ? (
            <Skeleton className="h-96 w-full" />
          ) : !gazette || gazette.rankedRoster.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No result cards available"
              description="Marks must be submitted before result cards can be previewed or printed."
            />
          ) : (
            (() => {
              const currentStudentRank = gazette.rankedRoster.find(
                (r) => r.studentId === parseInt(selectedCardStudentId, 10)
              )

              if (!currentStudentRank) {
                return (
                  <EmptyState
                    icon={User}
                    title="Student not found"
                    description="Please select a student from the dropdown above."
                  />
                )
              }

              return (
                <div className="space-y-4">
                  {/* Action Bar */}
                  <div className="flex items-center justify-between bg-card p-4 rounded-xl border border-border shadow-2xs">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        Result Card Preview: {currentStudentRank.studentName} (Roll #{currentStudentRank.rollNumber})
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Class Rank: {getOrdinal(currentStudentRank.position)} · Overall Grade: {currentStudentRank.grade} ({currentStudentRank.percentage}%)
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() =>
                        window.open(
                          `/api/results/pdf/card?examId=${selectedExamId}&studentId=${currentStudentRank.studentId}`,
                          '_blank'
                        )
                      }
                      className="gap-2 bg-primary text-white"
                    >
                      <Download className="h-4 w-4" />
                      Download Official Card PDF
                    </Button>
                  </div>

                  {/* Visual Result Card Preview */}
                  <Card className="max-w-3xl mx-auto p-8 border-border/80 shadow-md space-y-6 bg-card">
                    {/* Card Header */}
                    <div className="text-center space-y-1 pb-4 border-b border-border">
                      <h2 className="text-lg font-bold text-foreground font-heading">
                        {SCHOOL_NAME.toUpperCase()}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Official Academic Progress Report Card
                      </p>
                      <p className="text-xs font-semibold text-primary pt-1">
                        {selectedExam?.name.toUpperCase()} ({selectedExam?.academicYear})
                      </p>
                    </div>

                    {/* Student Info Grid */}
                    <div className="grid grid-cols-2 gap-y-2 gap-x-6 text-xs bg-muted/20 p-4 rounded-xl border border-border/70">
                      <div>
                        <span className="text-muted-foreground">Student Name:</span>{' '}
                        <strong className="text-foreground">{currentStudentRank.studentName}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Class & Section:</span>{' '}
                        <strong className="text-foreground">
                          Class {selectedClass?.name} - {currentStudentRank.sectionName}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Roll Number:</span>{' '}
                        <strong className="text-foreground font-mono">{currentStudentRank.rollNumber}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Registration / GR:</span>{' '}
                        <strong className="text-foreground font-mono">{currentStudentRank.studentCode}</strong>
                      </div>
                    </div>

                    {/* Marks Table */}
                    <div className="overflow-hidden rounded-lg border border-border">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
                            <th className="px-4 py-2.5">Subject</th>
                            <th className="px-4 py-2.5 text-center">Max</th>
                            <th className="px-4 py-2.5 text-center">Pass</th>
                            <th className="px-4 py-2.5 text-center">Obtained</th>
                            <th className="px-4 py-2.5 text-center">%</th>
                            <th className="px-4 py-2.5 text-center">Grade</th>
                            <th className="px-4 py-2.5 text-right">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {gazette.subjects.map((sub) => {
                            const mark = currentStudentRank.subjectMarks[sub.id]
                            const maxMarks = mark?.max ?? 100
                            const obtained = mark?.obtained ?? 0
                            const gradeCalc = calculateGrade(obtained, maxMarks)

                            return (
                              <tr key={sub.id} className="hover:bg-muted/10">
                                <td className="px-4 py-2 font-medium text-foreground">
                                  {sub.name}
                                </td>
                                <td className="px-4 py-2 text-center tabular-nums text-muted-foreground">
                                  {maxMarks}
                                </td>
                                <td className="px-4 py-2 text-center tabular-nums text-muted-foreground">
                                  {Math.ceil(maxMarks * 0.33)}
                                </td>
                                <td className="px-4 py-2 text-center font-bold tabular-nums text-foreground">
                                  {obtained}
                                </td>
                                <td className="px-4 py-2 text-center tabular-nums text-foreground">
                                  {gradeCalc.percentage}%
                                </td>
                                <td className="px-4 py-2 text-center">
                                  <Badge variant="outline" className="text-[10px] font-bold">
                                    {gradeCalc.grade}
                                  </Badge>
                                </td>
                                <td className="px-4 py-2 text-right text-[11px] font-medium">
                                  {gradeCalc.isPassing ? (
                                    <span className="text-emerald-700">Passed</span>
                                  ) : (
                                    <span className="text-rose-700">Failed</span>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Performance Summary Box */}
                    <div className="grid grid-cols-3 gap-4 text-center bg-muted/20 p-4 rounded-xl border border-border/70">
                      <div>
                        <div className="text-[11px] text-muted-foreground">Total Obtained</div>
                        <div className="text-base font-bold text-foreground tabular-nums">
                          {currentStudentRank.totalObtainedMarks} / {currentStudentRank.totalMaxMarks}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted-foreground">Percentage & Grade</div>
                        <div className="text-base font-bold text-primary tabular-nums">
                          {currentStudentRank.percentage}% ({currentStudentRank.grade})
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted-foreground">Class Position</div>
                        <div className="text-base font-bold text-indigo-700">
                          {getOrdinal(currentStudentRank.position)} Rank
                        </div>
                      </div>
                    </div>

                    {/* Bottom Signature placeholders */}
                    <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-muted-foreground border-t border-border">
                      <div className="border-t border-slate-300 pt-1">Class Teacher</div>
                      <div className="border-t border-slate-300 pt-1">Examination Controller</div>
                      <div className="border-t border-slate-300 pt-1">Headmaster / Principal</div>
                    </div>
                  </Card>
                </div>
              )
            })()
          )}
        </div>
      )}

      {/* Create New Exam Modal */}
      {createExamOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Create Examination Session
                </h3>
                <p className="text-xs text-muted-foreground">
                  Define a new examination term for a grade class
                </p>
              </div>
              <button
                onClick={() => setCreateExamOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Examination Name
                </label>
                <Input
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  placeholder="e.g. Mid-Term Examination 2026"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Term Type
                  </label>
                  <Select
                    value={examTerm}
                    onChange={(e) => setExamTerm(e.target.value)}
                    required
                  >
                    <option value="Mid">Mid-Term</option>
                    <option value="Final">Final Examination</option>
                    <option value="Annual">Annual Examination</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Academic Year
                  </label>
                  <Input
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    placeholder="2026-27"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Target Class
                </label>
                <Select
                  value={examClassId}
                  onChange={(e) => setExamClassId(e.target.value)}
                  required
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Class {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateExamOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={submittingExam}
                  className="bg-primary text-white"
                >
                  Create Examination
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}

