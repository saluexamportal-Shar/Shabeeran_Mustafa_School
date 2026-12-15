import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import type { AttendanceStatus } from '@prisma/client'

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    // 1. Permission check: admin, headmaster, or teacher with active marker assignment
    let isAuthorized = user.role === 'admin' || user.role === 'headmaster' || user.role === 'attendanceMarker'

    if (!isAuthorized && user.role === 'teacher' && user.staffId) {
      const activeMarker = await db.attendanceMarkerAssignment.findFirst({
        where: {
          staffId: user.staffId,
          markerType: 'teacher',
          startDate: { lte: new Date() },
          endDate: { gte: new Date() },
        },
      })
      if (activeMarker) {
        isAuthorized = true
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Forbidden: You are not authorized to scan teacher attendance.' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const token = (body.token || '').trim()
    const dateInput = body.date || new Date().toISOString().split('T')[0]

    if (!token) {
      return NextResponse.json({ error: 'QR token is required' }, { status: 400 })
    }

    // 2. Look up staff by qrToken
    const staff = await db.staff.findUnique({
      where: { qrToken: token },
      select: {
        id: true,
        staffCode: true,
        name: true,
        phone: true,
        designation: true,
        photoUrl: true,
        status: true,
        deletedAt: true,
      },
    })

    // If not found in staff, check if it's a student QR token
    if (!staff || staff.deletedAt) {
      const student = await db.student.findUnique({
        where: { qrToken: token },
        select: { id: true, name: true, rollNumber: true },
      })

      if (student) {
        return NextResponse.json(
          {
            error: `Student token detected for ${student.name} (#${student.rollNumber}). Teacher Scanner only accepts faculty and staff badges.`,
            type: 'STUDENT_TOKEN_REJECTED',
          },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Invalid or invalidated QR code. Card may have been reissued or retired.' },
        { status: 404 }
      )
    }

    if (staff.status !== 'active') {
      return NextResponse.json(
        { error: `Staff member ${staff.name} is marked as ${staff.status} and cannot be checked in.` },
        { status: 400 }
      )
    }

    const attendanceDate = new Date(`${dateInput}T00:00:00.000Z`)

    // 3. Check for approved leave
    const approvedLeave = await db.leaveRequest.findFirst({
      where: {
        staffId: staff.id,
        status: 'Approved',
        startDate: { lte: attendanceDate },
        endDate: { gte: attendanceDate },
      },
    })

    if (approvedLeave) {
      return NextResponse.json(
        {
          error: `Staff member ${staff.name} is on approved ${approvedLeave.type} leave for today.`,
          staff: {
            id: staff.id,
            name: staff.name,
            designation: staff.designation,
            staffCode: staff.staffCode,
            status: 'Leave',
          },
        },
        { status: 400 }
      )
    }

    // 4. Check for duplicate scan today
    const existing = await db.teacherAttendance.findUnique({
      where: {
        staffId_date: {
          staffId: staff.id,
          date: attendanceDate,
        },
      },
    })

    if (existing) {
      return NextResponse.json({
        message: `Already marked as ${existing.status} today.`,
        isDuplicate: true,
        status: existing.status,
        staff: {
          id: staff.id,
          name: staff.name,
          designation: staff.designation,
          staffCode: staff.staffCode,
          photoUrl: staff.photoUrl,
        },
        time: existing.createdAt.toLocaleTimeString('en-PK', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }),
      })
    }

    // 5. Evaluate Cutoff Time for Late Arrival
    const settings = await db.schoolSettings.findFirst()
    const cutoffTime = settings?.attendanceCutoffTime || '08:30'
    const [cutoffH, cutoffM] = cutoffTime.split(':').map(Number)

    // Current time in Pakistan (PKT = UTC+5)
    const now = new Date()
    const utcHours = now.getUTCHours()
    const utcMinutes = now.getUTCMinutes()
    const pktHours = (utcHours + 5) % 24
    const pktMinutes = utcMinutes

    const currentMinutesOfDay = pktHours * 60 + pktMinutes
    const cutoffMinutesOfDay = cutoffH * 60 + cutoffM
    const isLate = currentMinutesOfDay > cutoffMinutesOfDay
    const finalStatus: AttendanceStatus = isLate ? 'Late' : 'Present'

    // 6. Record Teacher Attendance
    const record = await db.teacherAttendance.create({
      data: {
        staffId: staff.id,
        date: attendanceDate,
        status: finalStatus,
        method: 'qr',
        scannedById: user.staffId || null,
      },
    })

    await writeAuditLog({
      userId: user.id,
      action: 'CREATE',
      entityType: 'TeacherAttendance',
      entityId: record.id,
      newValue: {
        staffId: staff.id,
        name: staff.name,
        date: dateInput,
        status: finalStatus,
        isLate,
        cutoff: cutoffTime,
        method: 'qr',
      },
    })

    return NextResponse.json({
      message: `${staff.name} marked ${finalStatus}`,
      status: finalStatus,
      isLate,
      staff: {
        id: staff.id,
        name: staff.name,
        designation: staff.designation,
        staffCode: staff.staffCode,
        photoUrl: staff.photoUrl,
      },
      time: record.createdAt.toLocaleTimeString('en-PK', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
    })
  } catch (error) {
    console.error('Error processing teacher QR scan:', error)
    return NextResponse.json({ error: 'Failed to record teacher attendance' }, { status: 500 })
  }
}

