import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import type { AttendanceStatus, AttendanceMethod } from '@prisma/client'

// GET /api/teacher-attendance?date=YYYY-MM-DD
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
    const dateInput = searchParams.get('date') || new Date().toISOString().split('T')[0]
    const attendanceDate = new Date(`${dateInput}T00:00:00.000Z`)

    // Teachers can only see their own attendance unless they are an assigned attendanceMarker
    let isMarker = false
    if (user.role === 'attendanceMarker' || (user.role === 'teacher' && user.staffId)) {
      if (user.staffId) {
        const markerAssignment = await db.attendanceMarkerAssignment.findFirst({
          where: {
            staffId: user.staffId,
            markerType: 'teacher',
            startDate: { lte: attendanceDate },
            endDate: { gte: attendanceDate },
          },
        })
        isMarker = !!markerAssignment
      }
    }

    const staffWhere: {
      deletedAt: null
      status: 'active'
      id?: number
    } = {
      deletedAt: null,
      status: 'active',
    }

    if (user.role === 'teacher' && !isMarker) {
      if (!user.staffId) {
        return NextResponse.json({ error: 'No staff record linked to user' }, { status: 404 })
      }
      staffWhere.id = user.staffId
    }

    // 1. Fetch active staff members
    const staffMembers = await db.staff.findMany({
      where: staffWhere,
      select: {
        id: true,
        staffCode: true,
        name: true,
        phone: true,
        designation: true,
        photoUrl: true,
        qrToken: true,
      },
      orderBy: { name: 'asc' },
    })

    // 2. Fetch attendance records for this date
    const attendanceRecords = await db.teacherAttendance.findMany({
      where: {
        date: attendanceDate,
        staffId: { in: staffMembers.map((s) => s.id) },
      },
      include: {
        scannedBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    const attendanceMap = new Map(attendanceRecords.map((a) => [a.staffId, a]))

    // 3. Fetch approved leaves for this date to auto-identify "Leave"
    const approvedLeaves = await db.leaveRequest.findMany({
      where: {
        status: 'Approved',
        startDate: { lte: attendanceDate },
        endDate: { gte: attendanceDate },
        staffId: { in: staffMembers.map((s) => s.id) },
      },
      select: {
        staffId: true,
        type: true,
        reason: true,
      },
    })

    const leaveMap = new Map(approvedLeaves.map((l) => [l.staffId, l]))

    // 4. Combine staff with attendance
    let presentCount = 0
    let lateCount = 0
    let absentCount = 0
    let leaveCount = 0
    let unmarkedCount = 0

    const staffRows = staffMembers.map((staff) => {
      const att = attendanceMap.get(staff.id)
      const leave = leaveMap.get(staff.id)

      let status = att ? att.status : leave ? ('Leave' as AttendanceStatus) : 'Unmarked'

      if (status === 'Present') presentCount++
      else if (status === 'Late') lateCount++
      else if (status === 'Absent') absentCount++
      else if (status === 'Leave') leaveCount++
      else unmarkedCount++

      return {
        staff: {
          id: staff.id,
          staffCode: staff.staffCode,
          name: staff.name,
          phone: staff.phone,
          designation: staff.designation,
          photoUrl: staff.photoUrl,
          qrToken: staff.qrToken,
        },
        attendance: att
          ? {
              id: att.id,
              status: att.status,
              method: att.method,
              scannedBy: att.scannedBy ? att.scannedBy.name : null,
              createdAt: att.createdAt,
            }
          : null,
        status,
        method: att?.method || (leave ? 'system' : null),
        leaveInfo: leave
          ? {
              type: leave.type,
              reason: leave.reason,
            }
          : null,
      }
    })

    const totalStaff = staffMembers.length
    const markedTotal = presentCount + lateCount
    const attendanceRate = totalStaff > 0 ? Math.round((markedTotal / totalStaff) * 100) : 0

    return NextResponse.json({
      date: dateInput,
      summary: {
        total: totalStaff,
        present: presentCount,
        late: lateCount,
        absent: absentCount,
        leave: leaveCount,
        unmarked: unmarkedCount,
        attendanceRate,
      },
      staff: staffRows,
    })
  } catch (error) {
    console.error('Error fetching teacher attendance:', error)
    return NextResponse.json({ error: 'Failed to retrieve teacher attendance' }, { status: 500 })
  }
}

// POST /api/teacher-attendance (bulk manual mark or mark unscanned absent)
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'attendanceMarker'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const dateInput = body.date || new Date().toISOString().split('T')[0]
    const attendanceDate = new Date(`${dateInput}T00:00:00.000Z`)

    // Action: Mark all unscanned as absent
    if (body.action === 'mark_unscanned_absent') {
      const activeStaff = await db.staff.findMany({
        where: { deletedAt: null, status: 'active' },
        select: { id: true },
      })

      const existingRecords = await db.teacherAttendance.findMany({
        where: {
          date: attendanceDate,
          staffId: { in: activeStaff.map((s) => s.id) },
        },
        select: { staffId: true },
      })

      const recordedIds = new Set(existingRecords.map((r) => r.staffId))
      const unscannedIds = activeStaff
        .map((s) => s.id)
        .filter((id) => !recordedIds.has(id))

      if (unscannedIds.length > 0) {
        await db.$transaction(
          unscannedIds.map((staffId) =>
            db.teacherAttendance.create({
              data: {
                staffId,
                date: attendanceDate,
                status: 'Absent',
                method: 'manual',
                scannedById: user.staffId || null,
              },
            })
          )
        )

        await writeAuditLog({
          userId: user.id,
          action: 'CREATE',
          entityType: 'TeacherAttendance',
          entityId: 0,
          newValue: {
            date: dateInput,
            action: 'mark_unscanned_absent',
            count: unscannedIds.length,
          },
        })
      }

      return NextResponse.json({
        message: `Marked ${unscannedIds.length} unscanned staff members as Absent`,
        count: unscannedIds.length,
      })
    }

    // Action: Manual array of updates [{ staffId: number, status: string }]
    const attendances = body.attendances as { staffId: number; status: AttendanceStatus }[]
    if (!Array.isArray(attendances) || attendances.length === 0) {
      return NextResponse.json({ error: 'No attendance updates provided' }, { status: 400 })
    }

    const results = await db.$transaction(
      attendances.map((item) =>
        db.teacherAttendance.upsert({
          where: {
            staffId_date: {
              staffId: item.staffId,
              date: attendanceDate,
            },
          },
          update: {
            status: item.status,
            method: 'manual',
            scannedById: user.staffId || null,
          },
          create: {
            staffId: item.staffId,
            date: attendanceDate,
            status: item.status,
            method: 'manual',
            scannedById: user.staffId || null,
          },
        })
      )
    )

    await writeAuditLog({
      userId: user.id,
      action: 'UPDATE',
      entityType: 'TeacherAttendance',
      entityId: 0,
      newValue: {
        date: dateInput,
        updatesCount: results.length,
      },
    })

    return NextResponse.json({
      message: `Successfully saved ${results.length} teacher attendance record(s)`,
      count: results.length,
    })
  } catch (error) {
    console.error('Error saving teacher attendance:', error)
    return NextResponse.json({ error: 'Failed to save teacher attendance' }, { status: 500 })
  }
}

