'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  BarChart3,
  AlertTriangle,
  Calendar,
  FileSpreadsheet,
  MessageCircle,
  TrendingDown,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react'
import Link from 'next/link'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { Card, Badge, Button } from '@/components/ui'

type ClassItem = {
  id: number
  name: string
  sections: { id: number; name: string }[]
}

type MonthlyRow = {
  id: number
  studentCode: string
  name: string
  fatherName: string
  rollNumber: number
  parentName: string
  whatsAppNumber: string
  present: number
  late: number
  absent: number
  leave: number
  attended: number
  workingDays: number
  percentage: number
  isEarlyWarning: boolean
  dailyMap: Record<number, string>
}

type EarlyWarningStudent = {
  studentId: number
  studentCode: string
  name: string
  fatherName: string
  rollNumber: number
  className: string
  sectionName: string
  parentName: string
  whatsAppNumber: string | null
  totalDays: number
  attended: number
  absent: number
  percentage: number
}

type HabitualStudent = {
  studentId: number
  studentCode: string
  name: string
  fatherName: string
  rollNumber: number
  className: string
  sectionName: string
  parentName: string
  whatsAppNumber: string | null
  maxConsecutiveAbsent: number
  totalAbsentInLast30Days: number
  totalRecords: number
}

type ClassSummarySection = {
  sectionId: number
  className: string
  sectionName: string
  present: number
  late: number
  absent: number
  leave: number
  total: number
  attendanceRate: number
}

export default function AttendanceReportsPage() {
  const [activeTab, setActiveTab] = useState<'monthly' | 'early_warning' | 'habitual' | 'summary'>('monthly')

  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | ''>('')
  const [selectedSectionId, setSelectedSectionId] = useState<number | ''>('')

  const now = new Date()
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear())
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1)

  const [loading, setLoading] = useState(false)
  const [monthlyRows, setMonthlyRows] = useState<MonthlyRow[]>([])
  const [earlyWarnings, setEarlyWarnings] = useState<EarlyWarningStudent[]>([])
  const [habitualList, setHabitualList] = useState<HabitualStudent[]>([])
  const [classSummaries, setClassSummaries] = useState<ClassSummarySection[]>([])

  // Load Classes
  useEffect(() => {
    async function loadClasses() {
      try {
        const res = await fetch('/api/classes')
        if (res.ok) {
          const data = await res.json()
          setClasses(data)
          if (data.length > 0) {
            setSelectedClassId(data[0].id)
            if (data[0].sections?.length > 0) {
              setSelectedSectionId(data[0].sections[0].id)
            }
          }
        }
      } catch (err) {
        console.error(err)
      }
    }
    loadClasses()
  }, [])

  // Load Monthly Data
  const loadMonthlyReport = useCallback(async () => {
    if (!selectedSectionId) return
    setLoading(true)
    try {
      const res = await fetch(
        `/api/attendance/reports?type=monthly&sectionId=${selectedSectionId}&year=${selectedYear}&month=${selectedMonth}`
      )
      if (res.ok) {
        const data = await res.json()
        setMonthlyRows(data.rows || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [selectedSectionId, selectedYear, selectedMonth])

  // Load Early Warning Data
  const loadEarlyWarningReport = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        type: 'early_warning',
        year: String(selectedYear),
        month: String(selectedMonth),
      })
      if (selectedSectionId) params.set('sectionId', String(selectedSectionId))
      else if (selectedClassId) params.set('classId', String(selectedClassId))

      const res = await fetch(`/api/attendance/reports?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setEarlyWarnings(data.students || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [selectedYear, selectedMonth, selectedSectionId, selectedClassId])

  // Load Habitual Absentees Data
  const loadHabitualReport = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ type: 'habitual_absentee' })
      if (selectedSectionId) params.set('sectionId', String(selectedSectionId))
      else if (selectedClassId) params.set('classId', String(selectedClassId))

      const res = await fetch(`/api/attendance/reports?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setHabitualList(data.students || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [selectedSectionId, selectedClassId])

  // Load Class Summaries
  const loadClassSummary = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/attendance/reports?type=class_summary&year=${selectedYear}&month=${selectedMonth}`
      )
      if (res.ok) {
        const data = await res.json()
        setClassSummaries(data.sections || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [selectedYear, selectedMonth])

  // Trigger data load based on tab
  useEffect(() => {
    if (activeTab === 'monthly') {
      loadMonthlyReport()
    } else if (activeTab === 'early_warning') {
      loadEarlyWarningReport()
    } else if (activeTab === 'habitual') {
      loadHabitualReport()
    } else if (activeTab === 'summary') {
      loadClassSummary()
    }
  }, [activeTab, loadMonthlyReport, loadEarlyWarningReport, loadHabitualReport, loadClassSummary])

  const selectedClass = classes.find((c) => c.id === selectedClassId)

  // Excel Download Handler
  const handleDownloadExcel = () => {
    if (!selectedSectionId) return
    window.location.href = `/api/attendance/reports?type=monthly&sectionId=${selectedSectionId}&year=${selectedYear}&month=${selectedMonth}&format=excel`
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/attendance"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Attendance Reports & Analytics</h1>
            <p className="text-sm text-slate-500">Monthly student registers, early-warning system, and habitual absentee tracking</p>
          </div>
        </div>

        {activeTab === 'monthly' && selectedSectionId && (
          <button
            onClick={handleDownloadExcel}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium shadow-sm transition-all"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export to Excel (.xlsx)</span>
          </button>
        )}
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-slate-200 bg-white px-4 rounded-2xl shadow-xs gap-2">
        <button
          onClick={() => setActiveTab('monthly')}
          className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'monthly'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Monthly Register</span>
        </button>

        <button
          onClick={() => setActiveTab('early_warning')}
          className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'early_warning'
              ? 'border-amber-600 text-amber-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Early Warning (&lt; 75%)</span>
        </button>

        <button
          onClick={() => setActiveTab('habitual')}
          className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'habitual'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <TrendingDown className="w-4 h-4" />
          <span>Habitual Absentees</span>
        </button>

        <button
          onClick={() => setActiveTab('summary')}
          className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'summary'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Class Comparisons</span>
        </button>
      </div>

      {/* Filter Selector Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
        {/* Year Select */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Year:</span>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-medium text-slate-700 bg-white"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Month Select */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Month:</span>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-medium text-slate-700 bg-white"
          >
            {[
              'January', 'February', 'March', 'April', 'May', 'June',
              'July', 'August', 'September', 'October', 'November', 'December',
            ].map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Class Select */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Class:</span>
          <select
            value={selectedClassId}
            onChange={(e) => {
              const cid = Number(e.target.value)
              setSelectedClassId(cid)
              const cls = classes.find((c) => c.id === cid)
              if (cls && cls.sections.length > 0) {
                setSelectedSectionId(cls.sections[0].id)
              } else {
                setSelectedSectionId('')
              }
            }}
            className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-medium text-slate-700 bg-white"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        {/* Section Select */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Section:</span>
          <select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(Number(e.target.value))}
            className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-medium text-slate-700 bg-white"
          >
            {selectedClass?.sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tab 1: Monthly Register */}
      {activeTab === 'monthly' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500">Loading monthly attendance register...</div>
          ) : monthlyRows.length === 0 ? (
            <div className="p-12 text-center text-slate-500">No attendance data found for this period.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-3 text-center w-14">Roll #</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-3 text-center">Present</th>
                    <th className="py-3 px-3 text-center">Late</th>
                    <th className="py-3 px-3 text-center">Absent</th>
                    <th className="py-3 px-3 text-center">Leave</th>
                    <th className="py-3 px-3 text-center">Total</th>
                    <th className="py-3 px-4 text-center">Attendance %</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyRows.map((r) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50/60 transition-colors ${
                        r.isEarlyWarning ? 'bg-rose-50/20' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-700">
                        {r.rollNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{r.name}</div>
                        <div className="text-xs text-slate-400">S/O {r.fatherName}</div>
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-emerald-700">{r.present}</td>
                      <td className="py-3 px-3 text-center font-semibold text-amber-700">{r.late}</td>
                      <td className="py-3 px-3 text-center font-semibold text-rose-700">{r.absent}</td>
                      <td className="py-3 px-3 text-center font-semibold text-sky-700">{r.leave}</td>
                      <td className="py-3 px-3 text-center font-mono text-slate-600">{r.workingDays}</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full font-bold text-xs ${
                            r.percentage >= 75
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {r.percentage}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {r.isEarlyWarning ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-md">
                            <AlertTriangle className="w-3.5 h-3.5" /> Warning
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                            Good
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Early Warning System (<75%) */}
      {activeTab === 'early_warning' && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-amber-900">Attendance Risk Threshold: Below 75%</span>
                <p className="text-xs text-amber-700">
                  {earlyWarnings.length} students are currently at academic risk due to low attendance this month.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-slate-500">Checking attendance risk criteria...</div>
            ) : earlyWarnings.length === 0 ? (
              <div className="p-12 text-center text-slate-500">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <div className="font-semibold text-slate-700">Excellent Attendance!</div>
                <div className="text-xs text-slate-400">No students are currently below the 75% threshold.</div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Class & Section</th>
                      <th className="py-3 px-4 text-center">Attended / Total</th>
                      <th className="py-3 px-4 text-center">Percentage</th>
                      <th className="py-3 px-4">Parent WhatsApp</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {earlyWarnings.map((s) => {
                      const cleanPhone = s.whatsAppNumber ? s.whatsAppNumber.replace(/[^0-9]/g, '') : ''
                      const messageText = encodeURIComponent(
                        `Assalam-o-Alaikum Respected ${s.parentName}, your child ${s.name} (Roll #${s.rollNumber}, ${s.className}-${s.sectionName}) currently has low attendance (${s.percentage}%). Please contact Shabeeran Mustafa School management immediately.`
                      )
                      const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${messageText}` : null

                      return (
                        <tr key={s.studentId} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{s.name}</div>
                            <div className="text-xs text-slate-400">Roll #{s.rollNumber} • S/O {s.fatherName}</div>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700">
                            {s.className} - {s.sectionName}
                          </td>
                          <td className="py-3 px-4 text-center font-mono">
                            {s.attended} / {s.totalDays} days
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="px-2.5 py-1 rounded-full font-bold text-xs bg-rose-100 text-rose-800">
                              {s.percentage}%
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-mono text-slate-600">
                            {s.whatsAppNumber || 'Not registered'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {waUrl ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-medium shadow-xs transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp Parent</span>
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400 italic">No number</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Habitual Absentees */}
      {activeTab === 'habitual' && (
        <div className="space-y-4">
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm text-rose-900">
            <strong>Habitual Absentee Detection:</strong> Students with 3 or more consecutive unexcused absences, or 5+ total absences in the last 30 calendar days.
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-slate-500">Scanning for habitual absence streaks...</div>
            ) : habitualList.length === 0 ? (
              <div className="p-12 text-center text-slate-500">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <div className="font-semibold text-slate-700">No Habitual Absentees!</div>
                <div className="text-xs text-slate-400">All students have maintained regular attendance over the last 30 days.</div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Class</th>
                      <th className="py-3 px-4 text-center">Max Consecutive Absences</th>
                      <th className="py-3 px-4 text-center">Total Absences (30d)</th>
                      <th className="py-3 px-4">Parent & Contact</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {habitualList.map((s) => {
                      const cleanPhone = s.whatsAppNumber ? s.whatsAppNumber.replace(/[^0-9]/g, '') : ''
                      const messageText = encodeURIComponent(
                        `URGENT: Assalam-o-Alaikum Respected ${s.parentName}, your child ${s.name} has been absent for ${s.maxConsecutiveAbsent} consecutive days at Shabeeran Mustafa School. Please contact the Headmaster immediately.`
                      )
                      const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${messageText}` : null

                      return (
                        <tr key={s.studentId} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{s.name}</div>
                            <div className="text-xs text-slate-400">Roll #{s.rollNumber} • S/O {s.fatherName}</div>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700">
                            {s.className} - {s.sectionName}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="px-2.5 py-1 rounded-full font-bold text-xs bg-rose-100 text-rose-800">
                              {s.maxConsecutiveAbsent} days streak
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-700">
                            {s.totalAbsentInLast30Days} days
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-medium text-slate-800">{s.parentName}</div>
                            <div className="text-slate-400 font-mono">{s.whatsAppNumber || '-'}</div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-xl text-xs font-medium shadow-xs transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>Urgent Notice</span>
                              </a>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Class Comparisons */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          {classSummaries.length > 0 && (
            <Card className="p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-border gap-2">
                <div>
                  <h3 className="font-heading font-bold text-base text-foreground">
                    Section Attendance Comparison
                  </h3>
                  <p className="text-xs text-secondary mt-0.5">
                    Comparative attendance rates across active classes and sections
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {classSummaries.length} Sections
                  </Badge>
                </div>
              </div>

              <div className="h-64 sm:h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={classSummaries.map((sec) => ({
                      name: `${sec.className}-${sec.sectionName}`,
                      Rate: sec.attendanceRate,
                      Present: sec.present,
                      Late: sec.late,
                      Absent: sec.absent,
                      Leave: sec.leave,
                    }))}
                    margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={false}
                      unit="%"
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const item = payload[0].payload
                          return (
                            <div className="bg-card p-3 rounded-card border border-border shadow-float text-xs space-y-1">
                              <p className="font-heading font-bold text-foreground">{item.name}</p>
                              <p className="text-primary font-semibold">Attendance Rate: {item.Rate}%</p>
                              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 pt-1 text-secondary text-xs border-t border-border mt-1">
                                <span>Present: {item.Present}</span>
                                <span>Late: {item.Late}</span>
                                <span>Absent: {item.Absent}</span>
                                <span>Leave: {item.Leave}</span>
                              </div>
                            </div>
                          )
                        }
                        return null
                      }}
                    />
                    <Bar
                      dataKey="Rate"
                      name="Attendance Rate (%)"
                      fill="#4f46e5"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={45}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Cards Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {classSummaries.map((sec) => (
              <Card
                key={sec.sectionId}
                className="p-5 space-y-3 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="font-heading font-bold text-foreground text-sm">
                    {sec.className} - {sec.sectionName}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      sec.attendanceRate >= 80
                        ? 'bg-success-tint text-success border-emerald-200'
                        : sec.attendanceRate >= 70
                        ? 'bg-warning-tint text-amber-800 border-amber-200'
                        : 'bg-danger-tint text-danger border-rose-200'
                    }`}
                  >
                    {sec.attendanceRate}% Rate
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      sec.attendanceRate >= 80
                        ? 'bg-emerald-500'
                        : sec.attendanceRate >= 70
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${sec.attendanceRate}%` }}
                  />
                </div>

                <div className="grid grid-cols-4 gap-2 pt-1 text-center text-xs">
                  <div className="p-2 rounded-[8px] bg-emerald-50 text-emerald-800 border border-emerald-100">
                    <div className="font-bold">{sec.present}</div>
                    <div className="text-xs text-emerald-600 font-medium">Present</div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-amber-50 text-amber-800 border border-amber-100">
                    <div className="font-bold">{sec.late}</div>
                    <div className="text-xs text-amber-600 font-medium">Late</div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-rose-50 text-rose-800 border border-rose-100">
                    <div className="font-bold">{sec.absent}</div>
                    <div className="text-xs text-rose-600 font-medium">Absent</div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-sky-50 text-sky-800 border border-sky-100">
                    <div className="font-bold">{sec.leave}</div>
                    <div className="text-xs text-sky-600 font-medium">Leave</div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
