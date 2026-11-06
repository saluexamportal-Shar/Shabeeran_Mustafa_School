import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import type { AttendanceStatus } from '@prisma/client'

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'teacher' &&
      user.role !== 'attendanceMarker'
    ) {
      return NextResponse.json({ error: 'Forbidden: Insufficient permissions to mark attendance' }, { status: 403 })
    }

    const body = await req.json()
    const token = (body.token || '').trim()
    const targetSectionId = body.sectionId ? parseInt(body.sectionId) : null
    const dateInput = body.date || new Date().toISOString().split('T')[0]

    if (!token) {
      return NextResponse.json({ error: 'QR token is required' }, { status: 400 })
    }

    // 1. Look up student by qrToken
    const student = await db.student.findUnique({
      where: { qrToken: token },
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true, classTeacherId: true } },
        family: { select: { id: true, parentName: true, whatsAppNumber: true } },
      },
    })

    if (!student || student.deletedAt) {
      return NextResponse.json(
        { error: 'Invalid or invalidated QR code token. Card may have been reissued.' },
        { status: 404 }
      )
    }

    // 2. Section check if scanner selected a specific section
    if (targetSectionId && student.sectionId !== targetSectionId) {
      return NextResponse.json(
        {
          error: `Wrong section: Student ${student.name} (Roll #${student.rollNumber}) belongs to ${student.class.name}-${student.section.name}, not the selected section.`,
          student: {
            id: student.id,
            name: student.name,
            rollNumber: student.rollNumber,
            class: student.class.name,
            section: student.section.name,
          },
        },
        { status: 400 }
      )
    }

    // 3. Teacher authorization: if user is a teacher, verify assignment
    if (user.role === 'teacher' && user.staffId) {
      const isClassTeacher = student.section.classTeacherId === user.staffId
      if (!isClassTeacher) {
        const hasAssignment = await db.teacherAssignment.findFirst({
          where: {
            staffId: user.staffId,
            sectionId: student.sectionId,
          },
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
            { error: `You are not assigned to teach or mark attendance for ${student.class.name}-${student.section.name}.` },
            { status: 403 }
          )
        }
      }
    }

    // 4. Date parsing (UTC midnight for @db.Date column)
    const attendanceDate = new Date(`${dateInput}T00:00:00.000Z`)

    // 5. Duplicate scan check
    const existing = await db.studentAttendance.findUnique({
      where: {
        studentId_date: {
          studentId: student.id,
          date: attendanceDate,
        },
      },
    })

    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyMarked: true,
        message: `Student ${student.name} is already marked ${existing.status} for today.`,
        record: existing,
        student: {
          id: student.id,
          studentCode: student.studentCode,
          name: student.name,
          fatherName: student.fatherName,
          rollNumber: student.rollNumber,
          class: student.class.name,
          section: student.section.name,
          photoUrl: student.photoUrl,
        },
      })
    }

    // 6. Cutoff time & Late calculation
    const settings = await db.schoolSettings.findFirst()
    const cutoffTimeStr = settings?.attendanceCutoffTime || '08:30'
    const [cutoffH, cutoffM] = cutoffTimeStr.split(':').map(Number)

    // Current local time
    const now = new Date()
    // Support UTC+5 (PKT) or system local hours
    const currentH = now.getHours()
    const currentM = now.getMinutes()
    const currentTotalMinutes = currentH * 60 + currentM
    const cutoffTotalMinutes = cutoffH * 60 + cutoffM

    let isLate = false
    let lateMinutes: number | null = null
    let status: AttendanceStatus = 'Present'

    if (currentTotalMinutes > cutoffTotalMinutes) {
      isLate = true
      lateMinutes = currentTotalMinutes - cutoffTotalMinutes
      status = 'Late'
    }

    // 7. Create StudentAttendance record
    const record = await db.studentAttendance.create({
      data: {
        studentId: student.id,
        sectionId: student.sectionId,
        date: attendanceDate,
        status,
        method: 'qr',
        isLate,
        lateMinutes: isLate ? lateMinutes : null,
        markedById: user.staffId ?? null,
      },
    })

    // 8. Write Audit Log
    await writeAuditLog({
      userId: parseInt(user.id),
      action: 'CREATE',
      entityType: 'StudentAttendance',
      entityId: String(record.id),
      newValue: {
        studentId: student.id,
        studentName: student.name,
        rollNumber: student.rollNumber,
        date: dateInput,
        status,
        method: 'qr',
        isLate,
        lateMinutes,
      },
    })

    return NextResponse.json({
      success: true,
      alreadyMarked: false,
      message: `Marked ${status}${isLate ? ` (${lateMinutes} min late)` : ''} for ${student.name}`,
      record,
      student: {
        id: student.id,
        studentCode: student.studentCode,
        name: student.name,
        fatherName: student.fatherName,
        rollNumber: student.rollNumber,
        class: student.class.name,
        section: student.section.name,
        photoUrl: student.photoUrl,
      },
      isLate,
      lateMinutes,
    })
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Error in QR attendance scan:', error)
    return NextResponse.json({ error: 'Internal server error while processing QR scan' }, { status: 500 })
  }
}

