import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import type { AttendanceStatus } from '@prisma/client'

// GET /api/attendance?classId=1&sectionId=1&date=2026-11-03
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    const sectionIdParam = searchParams.get('sectionId')
    const dateParam = searchParams.get('date') || new Date().toISOString().split('T')[0]
    const studentIdParam = searchParams.get('studentId')

    const attendanceDate = new Date(`${dateParam}T00:00:00.000Z`)

    // Role-based scoping for Student / Parent
    if (user.role === 'student' && user.studentId) {
      const records = await db.studentAttendance.findMany({
        where: { studentId: user.studentId },
        include: {
          section: { include: { class: true } },
        },
        orderBy: { date: 'desc' },
        take: 60,
      })
      return NextResponse.json({ records })
    }

    if (user.role === 'parent' && user.familyId) {
      const children = await db.student.findMany({
        where: { familyId: user.familyId, deletedAt: null },
        select: { id: true, name: true, rollNumber: true },
      })
      const childIds = children.map((c) => c.id)

      const records = await db.studentAttendance.findMany({
        where: { studentId: { in: childIds } },
        include: {
          student: { select: { id: true, name: true, rollNumber: true } },
          section: { include: { class: true } },
        },
        orderBy: { date: 'desc' },
        take: 100,
      })
      return NextResponse.json({ records, children })
    }

    // Single student history lookup
    if (studentIdParam) {
      const studentId = parseInt(studentIdParam)
      const records = await db.studentAttendance.findMany({
        where: { studentId },
        orderBy: { date: 'desc' },
        take: 60,
      })
      return NextResponse.json({ records })
    }

    if (!sectionIdParam) {
      return NextResponse.json({ error: 'sectionId is required' }, { status: 400 })
    }

    const sectionId = parseInt(sectionIdParam)

    // Verify section exists and teacher assignment
    const section = await db.section.findUnique({
      where: { id: sectionId },
      include: { class: true },
    })

    if (!section) {
      return NextResponse.json({ error: 'Section not found' }, { status: 404 })
    }

    if (user.role === 'teacher' && user.staffId) {
      const isClassTeacher = section.classTeacherId === user.staffId
      if (!isClassTeacher) {
        const hasAssignment = await db.teacherAssignment.findFirst({
          where: { staffId: user.staffId, sectionId },
        })
        const hasMarkerAssignment = await db.attendanceMarkerAssignment.findFirst({
          where: {
            staffId: user.staffId,
            markerType: 'student',
            startDate: { lte: new Date() },
            endDate: { gte: new Date() },
          },
        })

        if (!hasAssignment && !hasMarkerAssignment) {
          return NextResponse.json(
            { error: 'You are not assigned to view or mark attendance for this section.' },
            { status: 403 }
          )
        }
      }
    }

    // Fetch all active students in section
    const students = await db.student.findMany({
      where: {
        sectionId,
        deletedAt: null,
        status: 'active',
      },
      select: {
        id: true,
        studentCode: true,
        name: true,
        fatherName: true,
        rollNumber: true,
        photoUrl: true,
        qrToken: true,
      },
      orderBy: { rollNumber: 'asc' },
    })

    // Fetch attendance records for this section and date
    const attendances = await db.studentAttendance.findMany({
      where: {
        sectionId,
        date: attendanceDate,
      },
      include: {
        markedBy: { select: { id: true, name: true } },
      },
    })

    const attendanceMap = new Map<number, (typeof attendances)[0]>()
    for (const att of attendances) {
      attendanceMap.set(att.studentId, att)
    }

    let presentCount = 0
    let lateCount = 0
    let absentCount = 0
    let leaveCount = 0
    let unmarkedCount = 0

    const rows = students.map((student) => {
      const att = attendanceMap.get(student.id)
      if (att) {
        if (att.status === 'Present') presentCount++
        else if (att.status === 'Late') lateCount++
        else if (att.status === 'Absent') absentCount++
        else if (att.status === 'Leave') leaveCount++
      } else {
        unmarkedCount++
      }

      return {
        student,
        attendance: att || null,
        status: att?.status || 'Unmarked',
        method: att?.method || null,
        isLate: att?.isLate || false,
        lateMinutes: att?.lateMinutes || null,
        markedBy: att?.markedBy?.name || null,
        editReason: att?.editReason || null,
        editRequestedAt: att?.editRequestedAt || null,
        editApprovedBy: att?.editApprovedBy || null,
      }
    })

    return NextResponse.json({
      date: dateParam,
      classId: section.classId,
      className: section.class.name,
      sectionId: section.id,
      sectionName: section.name,
      summary: {
        total: students.length,
        present: presentCount,
        late: lateCount,
        absent: absentCount,
        leave: leaveCount,
        unmarked: unmarkedCount,
        attendanceRate: students.length > 0 ? Math.round(((presentCount + lateCount) / students.length) * 100) : 0,
      },
      students: rows,
    })
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Error fetching attendance:', error)
    return NextResponse.json({ error: 'Internal server error fetching attendance' }, { status: 500 })
  }
}

// POST /api/attendance — Batch manual marking or finish action
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'teacher' &&
      user.role !== 'attendanceMarker'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const { sectionId, date, action, attendances } = body

    if (!sectionId) {
      return NextResponse.json({ error: 'sectionId is required' }, { status: 400 })
    }

    const dateStr = date || new Date().toISOString().split('T')[0]
    const attendanceDate = new Date(`${dateStr}T00:00:00.000Z`)

    // Action 1: Mark all unscanned students as Absent
    if (action === 'mark_unscanned_absent') {
      const activeStudents = await db.student.findMany({
        where: {
          sectionId: parseInt(sectionId),
          deletedAt: null,
          status: 'active',
        },
        select: { id: true, name: true, rollNumber: true },
      })

      const existingRecords = await db.studentAttendance.findMany({
        where: {
          sectionId: parseInt(sectionId),
          date: attendanceDate,
        },
        select: { studentId: true },
      })

      const markedStudentIds = new Set(existingRecords.map((r) => r.studentId))
      const unscanned = activeStudents.filter((s) => !markedStudentIds.has(s.id))

      if (unscanned.length > 0) {
        await db.studentAttendance.createMany({
          data: unscanned.map((s) => ({
            studentId: s.id,
            sectionId: parseInt(sectionId),
            date: attendanceDate,
            status: 'Absent' as AttendanceStatus,
            method: 'manual',
            isLate: false,
            markedById: user.staffId ?? null,
          })),
        })

        await writeAuditLog({
          userId: parseInt(user.id),
          action: 'CREATE',
          entityType: 'StudentAttendanceBatch',
          entityId: `section-${sectionId}-${dateStr}`,
          newValue: {
            action: 'mark_unscanned_absent',
            count: unscanned.length,
            studentIds: unscanned.map((s) => s.id),
          },
        })
      }

      return NextResponse.json({
        success: true,
        message: `Successfully marked ${unscanned.length} unscanned students as Absent.`,
        markedCount: unscanned.length,
      })
    }

    // Action 2: Batch save manual records
    if (Array.isArray(attendances) && attendances.length > 0) {
      let createdOrUpdated = 0

      for (const item of attendances) {
        const studentId = parseInt(item.studentId)
        const status = item.status as AttendanceStatus
        const isLate = status === 'Late'
        const lateMinutes = isLate ? (item.lateMinutes ? parseInt(item.lateMinutes) : 10) : null

        await db.studentAttendance.upsert({
          where: {
            studentId_date: {
              studentId,
              date: attendanceDate,
            },
          },
          update: {
            status,
            method: 'manual',
            isLate,
            lateMinutes,
            markedById: user.staffId ?? null,
          },
          create: {
            studentId,
            sectionId: parseInt(sectionId),
            date: attendanceDate,
            status,
            method: 'manual',
            isLate,
            lateMinutes,
            markedById: user.staffId ?? null,
          },
        })
        createdOrUpdated++
      }

      await writeAuditLog({
        userId: parseInt(user.id),
        action: 'UPDATE',
        entityType: 'StudentAttendanceBatch',
        entityId: `section-${sectionId}-${dateStr}`,
        newValue: {
          action: 'batch_save',
          count: createdOrUpdated,
        },
      })

      return NextResponse.json({
        success: true,
        message: `Successfully updated attendance for ${createdOrUpdated} students.`,
        updatedCount: createdOrUpdated,
      })
    }

    return NextResponse.json({ error: 'No valid action or attendances provided' }, { status: 400 })
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Error in batch attendance:', error)
    return NextResponse.json({ error: 'Internal server error saving attendance' }, { status: 500 })
  }
}
