import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'

// GET /api/teacher-attendance/reports?month=11&year=2026
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'attendanceMarker' &&
      user.role !== 'teacher'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const now = new Date()
    const month = parseInt(searchParams.get('month') || String(now.getMonth() + 1))
    const year = parseInt(searchParams.get('year') || String(now.getFullYear()))

    // Start and end of month
    const startDate = new Date(Date.UTC(year, month - 1, 1))
    const endDate = new Date(Date.UTC(year, month, 0))

    // Teachers can only view their own record unless they have elevated role
    const staffWhere: {
      deletedAt: null
      status: 'active'
      id?: number
    } = {
      deletedAt: null,
      status: 'active',
    }

    if (user.role === 'teacher') {
      if (!user.staffId) {
        return NextResponse.json({ error: 'No staff record linked to user' }, { status: 404 })
      }
      staffWhere.id = user.staffId
    }

    const staffMembers = await db.staff.findMany({
      where: staffWhere,
      select: {
        id: true,
        staffCode: true,
        name: true,
        phone: true,
        designation: true,
        photoUrl: true,
      },
      orderBy: { name: 'asc' },
    })

    const attendanceRecords = await db.teacherAttendance.findMany({
      where: {
        date: {
          gte: startDate,
          lte: endDate,
        },
        staffId: { in: staffMembers.map((s) => s.id) },
      },
      select: {
        staffId: true,
        date: true,
        status: true,
        method: true,
      },
    })

    // Fetch approved leaves in this month
    const leaves = await db.leaveRequest.findMany({
      where: {
        status: 'Approved',
        startDate: { lte: endDate },
        endDate: { gte: startDate },
        staffId: { in: staffMembers.map((s) => s.id) },
      },
      select: {
        staffId: true,
        type: true,
        days: true,
        startDate: true,
        endDate: true,
      },
    })

    // Calculate working days in the month (excluding Sundays)
    let workingDays = 0
    const daysInMonth = endDate.getUTCDate()
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(Date.UTC(year, month - 1, day))
      if (d.getUTCDay() !== 0) {
        // Not Sunday
        workingDays++
      }
    }

    // Map records by staffId
    const staffStats = staffMembers.map((staff) => {
      const staffAtt = attendanceRecords.filter((a) => a.staffId === staff.id)

      const present = staffAtt.filter((a) => a.status === 'Present').length
      const late = staffAtt.filter((a) => a.status === 'Late').length
      const absent = staffAtt.filter((a) => a.status === 'Absent').length
      const leave = staffAtt.filter((a) => a.status === 'Leave').length

      const attended = present + late
      const percentage = workingDays > 0 ? Math.round((attended / workingDays) * 100) : 0
      const isPunctualityWarning = late >= 4 || percentage < 80

      return {
        id: staff.id,
        staffCode: staff.staffCode,
        name: staff.name,
        phone: staff.phone,
        designation: staff.designation,
        photoUrl: staff.photoUrl,
        present,
        late,
        absent,
        leave,
        attended,
        workingDays,
        percentage,
        isPunctualityWarning,
      }
    })

    // Compute Daily Trend for Recharts
    const dailyMap = new Map<number, { present: number; late: number; absent: number; leave: number }>()
    for (let d = 1; d <= daysInMonth; d++) {
      dailyMap.set(d, { present: 0, late: 0, absent: 0, leave: 0 })
    }

    attendanceRecords.forEach((rec) => {
      const d = new Date(rec.date).getUTCDate()
      const dayData = dailyMap.get(d)
      if (dayData) {
        if (rec.status === 'Present') dayData.present++
        else if (rec.status === 'Late') dayData.late++
        else if (rec.status === 'Absent') dayData.absent++
        else if (rec.status === 'Leave') dayData.leave++
      }
    })

    const dailyTrend = Array.from(dailyMap.entries()).map(([day, counts]) => ({
      day: `Day ${day}`,
      Present: counts.present,
      Late: counts.late,
      Absent: counts.absent,
      Leave: counts.leave,
    }))

    const totalStaff = staffMembers.length
    const overallRate =
      staffStats.length > 0
        ? Math.round(
            staffStats.reduce((acc, curr) => acc + curr.percentage, 0) / staffStats.length
          )
        : 0

    return NextResponse.json({
      month,
      year,
      workingDays,
      totalStaff,
      overallRate,
      staff: staffStats,
      dailyTrend,
    })
  } catch (error) {
    console.error('Error compiling teacher attendance report:', error)
    return NextResponse.json({ error: 'Failed to generate teacher attendance report' }, { status: 500 })
  }
}

