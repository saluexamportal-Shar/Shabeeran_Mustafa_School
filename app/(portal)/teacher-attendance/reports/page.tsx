'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  BarChart3,
  Calendar,
  Download,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Users,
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
import { KpiCard, Card, Button, Badge } from '@/components/ui'

type StaffStat = {
  id: number
  staffCode: string
  name: string
  phone: string
  designation: string | null
  photoUrl: string | null
  present: number
  late: number
  absent: number
  leave: number
  attended: number
  workingDays: number
  percentage: number
  isPunctualityWarning: boolean
}

type DailyTrendItem = {
  day: string
  Present: number
  Late: number
  Absent: number
  Leave: number
}

export default function TeacherAttendanceReportsPage() {
  const now = new Date()
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear())

  const [loading, setLoading] = useState(true)
  const [reportData, setReportData] = useState<{
    month: number
    year: number
    workingDays: number
    totalStaff: number
    overallRate: number
    staff: StaffStat[]
    dailyTrend: DailyTrendItem[]
  } | null>(null)

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/teacher-attendance/reports?month=${selectedMonth}&year=${selectedYear}`)
      if (res.ok) {
        const data = await res.json()
        setReportData(data)
      }
    } catch (err) {
      console.error('Failed to load report:', err)
    } finally {
      setLoading(false)
    }
  }, [selectedMonth, selectedYear])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  // Export to CSV
  const handleExportCSV = () => {
    if (!reportData || reportData.staff.length === 0) return

    const headers = ['Staff Code', 'Name', 'Designation', 'Phone', 'Present', 'Late', 'Absent', 'Leave', 'Attended', 'Working Days', 'Percentage']
    const rows = reportData.staff.map((s) => [
      s.staffCode,
      `"${s.name}"`,
      `"${s.designation || 'Faculty'}"`,
      s.phone,
      s.present,
      s.late,
      s.absent,
      s.leave,
      s.attended,
      s.workingDays,
      `${s.percentage}%`,
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `teacher_attendance_${selectedYear}_${selectedMonth}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const punctualityRisks = reportData?.staff.filter((s) => s.isPunctualityWarning) || []

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card p-6 rounded-card border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/teacher-attendance"
            className="p-2 rounded-[8px] bg-slate-100 hover:bg-slate-200 text-secondary transition-colors"
            aria-label="Back to Staff Register"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Faculty Attendance Reports</h1>
            <p className="text-xs text-secondary mt-0.5">
              Monthly faculty attendance metrics, late arrivals tracking, and punctuality insights
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" onClick={handleExportCSV} disabled={!reportData || reportData.staff.length === 0}>
            <Download className="w-4 h-4 mr-1.5" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-muted" />
            <span className="text-xs font-semibold text-secondary uppercase">Period:</span>
          </div>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="px-3 py-1.5 text-xs rounded-[8px] border border-border bg-card text-foreground font-medium"
          >
            {[
              'January',
              'February',
              'March',
              'April',
              'May',
              'June',
              'July',
              'August',
              'September',
              'October',
              'November',
              'December',
            ].map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-1.5 text-xs rounded-[8px] border border-border bg-card text-foreground font-medium"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {reportData && (
          <div className="text-xs font-semibold text-secondary">
            Working Days in Month: <span className="font-bold text-foreground font-mono">{reportData.workingDays}</span>
          </div>
        )}
      </Card>

      {/* KPI Summary Cards */}
      {reportData && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            title="Total Faculty"
            value={reportData.totalStaff}
            icon={Users}
            accent="neutral"
            subtitle="Faculty on roster"
          />
          <KpiCard
            title="Average Attendance Rate"
            value={reportData.overallRate}
            suffix="%"
            progress={reportData.overallRate}
            icon={CheckCircle2}
            accent="emerald"
            subtitle="Overall faculty turnout"
          />
          <KpiCard
            title="Punctuality Concerns"
            value={punctualityRisks.length}
            icon={AlertTriangle}
            accent={punctualityRisks.length > 0 ? 'amber' : 'neutral'}
            subtitle="Staff with low rate or 4+ lates"
          />
        </div>
      )}

      {/* Monthly Attendance Trend Chart */}
      {reportData && reportData.dailyTrend.length > 0 && (
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
            <div>
              <h3 className="font-heading font-bold text-base text-foreground">
                Daily Faculty Attendance Volume
              </h3>
              <p className="text-xs text-secondary mt-0.5">
                Staff check-in numbers by calendar day for the selected month
              </p>
            </div>
            <Badge variant="secondary" className="text-xs">
              Monthly Overview
            </Badge>
          </div>

          <div className="h-64 sm:h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportData.dailyTrend} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload
                      return (
                        <div className="bg-card p-3 rounded-card border border-border shadow-float text-xs space-y-1">
                          <p className="font-heading font-bold text-foreground">{item.day}</p>
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 text-xs">
                            <span className="text-emerald-700 font-semibold">Present: {item.Present}</span>
                            <span className="text-amber-700 font-semibold">Late: {item.Late}</span>
                            <span className="text-rose-700 font-semibold">Absent: {item.Absent}</span>
                            <span className="text-sky-700 font-semibold">Leave: {item.Leave}</span>
                          </div>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Bar dataKey="Present" name="Present" fill="#10b981" radius={[4, 4, 0, 0]} stackId="a" />
                <Bar dataKey="Late" name="Late" fill="#f59e0b" radius={[4, 4, 0, 0]} stackId="a" />
                <Bar dataKey="Leave" name="Leave" fill="#0ea5e9" radius={[4, 4, 0, 0]} stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Punctuality Warnings Banner */}
      {punctualityRisks.length > 0 && (
        <Card className="p-5 border-amber-200 bg-warning-tint/30">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <h3 className="font-heading text-sm font-bold text-amber-900">
              Punctuality & Attendance Concern Flagged ({punctualityRisks.length})
            </h3>
          </div>
          <p className="text-xs text-amber-800 mb-3">
            The following faculty members have arrived late 4 or more times or have maintained an attendance rate below 80% this month:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {punctualityRisks.map((staff) => (
              <div
                key={staff.id}
                className="p-3 rounded-card bg-card border border-amber-200 text-xs space-y-1 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground">{staff.name}</span>
                  <Badge variant="warning" className="text-xs">
                    {staff.percentage}% Rate
                  </Badge>
                </div>
                <div className="text-secondary">
                  {staff.designation || 'Faculty'} • Code: {staff.staffCode}
                </div>
                <div className="flex items-center gap-3 pt-1 text-xs">
                  <span className="text-amber-700 font-medium">{staff.late} Late Arrivals</span>
                  <span className="text-rose-700 font-medium">{staff.absent} Absences</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Detailed Monthly Roster Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-secondary">Loading monthly report...</div>
        ) : !reportData || reportData.staff.length === 0 ? (
          <div className="p-12 text-center text-xs text-secondary">No faculty attendance records found for this month.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-border text-secondary font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-3 text-center">Present</th>
                  <th className="py-3 px-3 text-center">Late</th>
                  <th className="py-3 px-3 text-center">Absent</th>
                  <th className="py-3 px-3 text-center">Leave</th>
                  <th className="py-3 px-4 text-center">Monthly Rate</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {reportData.staff.map((staff) => (
                  <tr key={staff.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-foreground">{staff.name}</div>
                      <div className="text-secondary font-mono">{staff.staffCode}</div>
                    </td>
                    <td className="py-3 px-4 text-secondary">
                      {staff.designation || 'Faculty'}
                    </td>
                    <td className="py-3 px-3 text-center font-semibold text-emerald-700">{staff.present}</td>
                    <td className="py-3 px-3 text-center font-semibold text-amber-700">{staff.late}</td>
                    <td className="py-3 px-3 text-center font-semibold text-rose-700">{staff.absent}</td>
                    <td className="py-3 px-3 text-center font-semibold text-sky-700">{staff.leave}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full font-bold text-xs border ${
                          staff.percentage >= 85
                            ? 'bg-success-tint text-success border-emerald-200'
                            : staff.percentage >= 75
                            ? 'bg-warning-tint text-amber-800 border-amber-200'
                            : 'bg-danger-tint text-danger border-rose-200'
                        }`}
                      >
                        {staff.percentage}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {staff.isPunctualityWarning ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-warning-tint border border-amber-200 px-2.5 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" /> Flagged
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700 bg-success-tint border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

