import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { db } from '@/lib/db'
import {
  GraduationCap,
  Users,
  UserCheck,
  CalendarCheck,
  QrCode,
  Settings as SettingsIcon,
  BookOpen,
  DollarSign,
  MessageSquare,
  Award,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Layers,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import type { Role } from '@prisma/client'
import { KpiCard, Card, CardHeader, CardTitle, CardDescription, CardContent, Badge, Button } from '@/components/ui'
import { getStaffLeaveBalance } from '@/lib/leave'
import { computeFeeValues } from '@/lib/fees'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')

  const user = session.user
  const role = user.role as Role

  const now = new Date()
  const todayDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const todayDayName = daysOfWeek[now.getDay()]

  // ─────────────────────────────────────────────────────────────
  // 1. ADMIN & HEADMASTER DATA
  // ─────────────────────────────────────────────────────────────
  let adminData = null
  if (role === 'admin' || role === 'headmaster') {
    const [
      studentCount,
      staffCount,
      familyCount,
      presentTodayCount,
      absentTodayCount,
      teachersOnLeaveCount,
      totalTopics,
      completedTopics,
    ] = await Promise.all([
      db.student.count({ where: { status: 'active', deletedAt: null } }),
      db.staff.count({ where: { status: 'active', deletedAt: null } }),
      db.family.count({ where: { deletedAt: null } }),
      db.studentAttendance.count({ where: { date: todayDate, status: 'Present' } }),
      db.studentAttendance.count({ where: { date: todayDate, status: 'Absent' } }),
      db.teacherAttendance.count({ where: { date: todayDate, status: 'Leave' } }),
      db.syllabusTopic.count({ where: { academicYear: '2026-27' } }),
      db.syllabusTopic.count({ where: { academicYear: '2026-27', status: 'Completed' } }),
    ])

    const syllabusCoveragePercent =
      totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 1000) / 10 : 0

    adminData = {
      studentCount,
      staffCount,
      familyCount,
      presentTodayCount,
      absentTodayCount,
      teachersOnLeaveCount,
      totalTopics,
      completedTopics,
      syllabusCoveragePercent,
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 2. TEACHER DATA
  // ─────────────────────────────────────────────────────────────
  let teacherData = null
  if (role === 'teacher' && user.staffId) {
    const [assignments, timetableSlots, leaveBal, topics] = await Promise.all([
      db.teacherAssignment.findMany({
        where: { staffId: user.staffId },
        include: { class: true, section: true, subject: true },
      }),
      db.timetableSlot.findMany({
        where: { staffId: user.staffId, dayOfWeek: now.getDay() },
        include: { class: true, section: true, subject: true },
        orderBy: { period: 'asc' },
      }),
      getStaffLeaveBalance(user.staffId),
      db.syllabusTopic.findMany({
        where: { staffId: user.staffId },
      }),
    ])

    const completed = topics.filter((t: any) => t.status === 'Completed').length
    const coverage = topics.length > 0 ? Math.round((completed / topics.length) * 1000) / 10 : 0

    teacherData = {
      assignments,
      timetableSlots,
      leaveBal,
      totalTopics: topics.length,
      completedTopics: completed,
      coveragePercent: coverage,
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 3. ACCOUNTANT DATA
  // ─────────────────────────────────────────────────────────────
  let accountantData = null
  if (role === 'accountant') {
    const [familyCount, paymentsSum, pendingFeeCount, whatsappPending] = await Promise.all([
      db.family.count({ where: { deletedAt: null } }),
      db.payment.aggregate({ _sum: { amount: true } }),
      db.studentFeeRecord.count({ where: { status: { in: ['Unpaid', 'Overdue'] } } }),
      db.whatsAppMessage.count({ where: { status: 'Pending' } }),
    ])

    accountantData = {
      familyCount,
      totalCollected: paymentsSum._sum.amount ? Number(paymentsSum._sum.amount) : 0,
      pendingFeeCount,
      whatsappPending,
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 4. PARENT & STUDENT DATA
  // ─────────────────────────────────────────────────────────────
  let parentStudentData = null
  if (role === 'parent' || role === 'student') {
    let studentIds: number[] = []
    if (role === 'student' && user.studentId) {
      studentIds = [user.studentId]
    } else if (role === 'parent' && user.familyId) {
      const familyStudents = await db.student.findMany({
        where: { familyId: user.familyId, deletedAt: null },
        select: { id: true },
      })
      studentIds = familyStudents.map((s) => s.id)
    }

    const [students, feeRecords, recentAttendances] = await Promise.all([
      db.student.findMany({
        where: { id: { in: studentIds } },
        include: { class: true, section: true },
      }),
      db.studentFeeRecord.findMany({
        where: { studentId: { in: studentIds } },
      }),
      db.studentAttendance.findMany({
        where: { studentId: { in: studentIds } },
        orderBy: { date: 'desc' },
        take: 10,
      }),
    ])

    let totalDue = 0
    let totalPaid = 0
    let totalBalance = 0
    for (const rec of feeRecords) {
      const vals = computeFeeValues(rec)
      totalDue += vals.totalDue
      totalPaid += Number(rec.paid)
      totalBalance += vals.balance
    }

    const totalAttendanceDays = recentAttendances.length
    const presentDays = recentAttendances.filter((a) => a.status === 'Present').length
    const attendancePercent =
      totalAttendanceDays > 0 ? Math.round((presentDays / totalAttendanceDays) * 100) : 100

    parentStudentData = {
      students,
      totalBalance,
      attendancePercent,
      recentAttendances,
    }
  }

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-foreground">
          Welcome back, <span className="text-primary">{user.username}</span>
        </h1>
        <p className="text-secondary text-sm mt-1">
          Shabeeran Mustafa School Bhudal Abad —{' '}
          {now.toLocaleDateString('en-PK', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}
        </p>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ROLE: ADMIN & HEADMASTER DASHBOARD
          ───────────────────────────────────────────────────────────── */}
      {adminData && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              title="Students Enrolled"
              value={adminData.studentCount.toLocaleString()}
              icon={GraduationCap}
              accent="indigo"
              subtitle="Active student directory"
              href="/students"
            />
            <KpiCard
              title="Present Today"
              value={adminData.presentTodayCount.toLocaleString()}
              icon={CalendarCheck}
              accent="emerald"
              subtitle={`${adminData.absentTodayCount} absent today`}
              href="/attendance"
            />
            <KpiCard
              title="Staff Members"
              value={adminData.staffCount.toLocaleString()}
              icon={Users}
              accent="sky"
              subtitle={`${adminData.teachersOnLeaveCount} faculty on leave today`}
              href="/teacher-attendance"
            />
            <KpiCard
              title="Syllabus Pacing"
              value={`${adminData.syllabusCoveragePercent}%`}
              icon={BookOpen}
              accent="amber"
              subtitle={`${adminData.completedTopics} of ${adminData.totalTopics} topics taught`}
              href="/syllabus"
            />
          </div>

          <Card className="p-5">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-base font-semibold">Institutional Operations</CardTitle>
              <CardDescription className="text-xs">
                Quick jump into administrative and academic modules
              </CardDescription>
            </CardHeader>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Attendance', href: '/attendance', icon: CalendarCheck, color: 'text-emerald-700 bg-emerald-50' },
                { label: 'Timetable', href: '/timetable', icon: Calendar, color: 'text-indigo-700 bg-indigo-50' },
                { label: 'Leave', href: '/leave', icon: Clock, color: 'text-amber-700 bg-amber-50' },
                { label: 'Fees Grid', href: '/fees', icon: DollarSign, color: 'text-emerald-700 bg-emerald-50' },
                { label: 'Exams & Marks', href: '/results', icon: Award, color: 'text-purple-700 bg-purple-50' },
                { label: 'WhatsApp', href: '/whatsapp', icon: MessageSquare, color: 'text-sky-700 bg-sky-50' },
              ].map((m) => {
                const Icon = m.icon
                return (
                  <Link
                    key={m.href}
                    href={m.href}
                    className="flex flex-col items-center justify-center p-3.5 rounded-xl border border-border/70 hover:border-primary/50 hover:shadow-2xs transition-all text-center gap-2"
                  >
                    <div className={`p-2 rounded-lg ${m.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold text-foreground">{m.label}</span>
                  </Link>
                )
              })}
            </div>
          </Card>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ROLE: TEACHER DASHBOARD
          ───────────────────────────────────────────────────────────── */}
      {teacherData && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              title="My Assigned Classes"
              value={teacherData.assignments.length.toLocaleString()}
              icon={BookOpen}
              accent="indigo"
              subtitle="Teaching sections"
              href="/syllabus"
            />
            <KpiCard
              title="Classes Today"
              value={teacherData.timetableSlots.length.toLocaleString()}
              icon={Calendar}
              accent="sky"
              subtitle={`${todayDayName} scheduled periods`}
              href="/timetable"
            />
            <KpiCard
              title="Leave Quota"
              value={`${teacherData.leaveBal.remainingThisYear} Days`}
              icon={Clock}
              accent="emerald"
              subtitle={`${teacherData.leaveBal.usedThisYear} days used this session`}
              href="/leave"
            />
            <KpiCard
              title="My Syllabus Progress"
              value={`${teacherData.coveragePercent}%`}
              icon={TrendingUp}
              accent="amber"
              subtitle={`${teacherData.completedTopics} of ${teacherData.totalTopics} chapters done`}
              href="/syllabus"
            />
          </div>

          {/* Today's Timetable Schedule */}
          <Card className="p-5">
            <CardHeader className="p-0 pb-4 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">
                  Today&apos;s Class Schedule ({todayDayName})
                </CardTitle>
                <CardDescription className="text-xs">
                  Your academic teaching periods scheduled for today
                </CardDescription>
              </div>
              <Link href="/timetable">
                <Button variant="outline" size="sm" className="text-xs">
                  Full Matrix
                </Button>
              </Link>
            </CardHeader>
            {teacherData.timetableSlots.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No classes scheduled for you today ({todayDayName}).
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {teacherData.timetableSlots.map((slot: any) => (
                  <div
                    key={slot.id}
                    className="p-3.5 rounded-xl border border-border bg-card/60 shadow-2xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-primary font-mono">
                        Period {slot.period}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        Class {slot.class.name}-{slot.section.name}
                      </Badge>
                    </div>
                    <div className="text-sm font-semibold text-foreground">
                      {slot.subject.name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ROLE: ACCOUNTANT DASHBOARD
          ───────────────────────────────────────────────────────────── */}
      {accountantData && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              title="Total Collections"
              value={`PKR ${accountantData.totalCollected.toLocaleString()}`}
              icon={DollarSign}
              accent="emerald"
              subtitle="All-time verified payments"
              href="/fees"
            />
            <KpiCard
              title="Pending Invoices"
              value={accountantData.pendingFeeCount.toLocaleString()}
              icon={Clock}
              accent="amber"
              subtitle="Unpaid student fee records"
              href="/fees"
            />
            <KpiCard
              title="WhatsApp Queue"
              value={accountantData.whatsappPending.toLocaleString()}
              icon={MessageSquare}
              accent="sky"
              subtitle="Pending reminder broadcasts"
              href="/whatsapp"
            />
            <KpiCard
              title="Total Families"
              value={accountantData.familyCount.toLocaleString()}
              icon={Users}
              accent="indigo"
              subtitle="Household fee billing units"
              href="/families"
            />
          </div>

          <Card className="p-5">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-base font-semibold">Financial Shortcuts</CardTitle>
              <CardDescription className="text-xs">
                Receive payments, issue 3-copy bank challans and queue WhatsApp reminders
              </CardDescription>
            </CardHeader>
            <div className="flex flex-wrap gap-3">
              <Link href="/fees">
                <Button size="sm" className="bg-primary text-white gap-2">
                  <DollarSign className="h-4 w-4" />
                  Open Monthly Fees Ledger
                </Button>
              </Link>
              <Link href="/whatsapp">
                <Button variant="outline" size="sm" className="gap-2">
                  <MessageSquare className="h-4 w-4" />
                  Dispatch WhatsApp Reminders
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ROLE: PARENT & STUDENT DASHBOARD
          ───────────────────────────────────────────────────────────── */}
      {parentStudentData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard
              title="Attendance Rate"
              value={`${parentStudentData.attendancePercent}%`}
              icon={CalendarCheck}
              accent="emerald"
              subtitle="Recent attendance history"
            />
            <KpiCard
              title="Fee Balance Due"
              value={`PKR ${Math.round(parentStudentData.totalBalance).toLocaleString()}`}
              icon={DollarSign}
              accent={parentStudentData.totalBalance > 0 ? 'amber' : 'emerald'}
              subtitle={parentStudentData.totalBalance > 0 ? 'Payment pending' : 'All clear'}
              href="/fees"
            />
            <KpiCard
              title="Enrolled Students"
              value={parentStudentData.students.length.toLocaleString()}
              icon={GraduationCap}
              accent="indigo"
              subtitle="Student profile accounts"
            />
          </div>

          <Card className="p-5">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-base font-semibold">Student Profiles</CardTitle>
              <CardDescription className="text-xs">
                Your enrolled children and academic class records
              </CardDescription>
            </CardHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {parentStudentData.students.map((st) => (
                <div
                  key={st.id}
                  className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-foreground">{st.name}</span>
                    <Badge variant="outline" className="text-xs">
                      Class {st.class.name} - {st.section.name}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground flex gap-4">
                    <span>Roll #{st.rollNumber}</span>
                    <span>GR #{st.studentCode}</span>
                  </div>
                  <div className="pt-2 flex gap-2">
                    <Link href="/results">
                      <Button variant="outline" size="sm" className="text-xs h-7 gap-1">
                        <Award className="h-3.5 w-3.5 text-primary" />
                        Report Card
                      </Button>
                    </Link>
                    <Link href="/timetable">
                      <Button variant="outline" size="sm" className="text-xs h-7 gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Class Schedule
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
