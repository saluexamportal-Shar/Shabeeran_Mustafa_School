import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import type { AttendanceStatus } from '@prisma/client'

// POST /api/attendance/edit-request
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'teacher'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const { attendanceId, targetStatus, reason, action } = body

    if (!attendanceId) {
      return NextResponse.json({ error: 'attendanceId is required' }, { status: 400 })
    }

    const attendance = await db.studentAttendance.findUnique({
      where: { id: parseInt(attendanceId) },
      include: {
        student: { select: { id: true, name: true, rollNumber: true } },
        section: { select: { name: true, class: { select: { name: true } } } },
      },
    })

    if (!attendance) {
      return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 })
    }

    const isAuthority = user.role === 'admin' || user.role === 'headmaster'

    // If Headmaster / Admin approves a pending request or directly modifies status
    if (isAuthority) {
      if (action === 'approve') {
        const parsedStatus = (targetStatus || attendance.editReason?.match(/\[REQUESTED: .*? -> (.*?)\]/)?.[1]) as AttendanceStatus
        const finalStatus = parsedStatus || 'Present'
        const isLate = finalStatus === 'Late'

        const updated = await db.studentAttendance.update({
          where: { id: attendance.id },
          data: {
            status: finalStatus,
            isLate,
            lateMinutes: isLate ? (attendance.lateMinutes || 10) : null,
            editApprovedBy: user.staffId ?? null,
            editApprovedAt: new Date(),
          },
        })

        await writeAuditLog({
          userId: parseInt(user.id),
          action: 'APPROVE',
          entityType: 'StudentAttendance',
          entityId: String(attendance.id),
          oldValue: { status: attendance.status, editReason: attendance.editReason },
          newValue: { status: updated.status, editApprovedBy: user.staffId },
        })

        return NextResponse.json({
          success: true,
          message: `Attendance for ${attendance.student.name} updated to ${updated.status} and approved.`,
          record: updated,
        })
      }

      if (action === 'reject') {
        const updated = await db.studentAttendance.update({
          where: { id: attendance.id },
          data: {
            editReason: `[REJECTED by ${user.username}] ${attendance.editReason || ''}`,
            editRequestedAt: null,
          },
        })

        await writeAuditLog({
          userId: parseInt(user.id),
          action: 'REJECT',
          entityType: 'StudentAttendance',
          entityId: String(attendance.id),
          oldValue: { status: attendance.status, editReason: attendance.editReason },
          newValue: { editReason: updated.editReason },
        })

        return NextResponse.json({
          success: true,
          message: `Attendance edit request for ${attendance.student.name} rejected.`,
          record: updated,
        })
      }

      // Direct update by Admin/Headmaster
      const newStatus = targetStatus as AttendanceStatus
      const isLate = newStatus === 'Late'
      const updated = await db.studentAttendance.update({
        where: { id: attendance.id },
        data: {
          status: newStatus,
          isLate,
          lateMinutes: isLate ? 10 : null,
          editReason: reason ? `[Direct Admin Edit] ${reason}` : '[Direct Admin Edit]',
          editApprovedBy: user.staffId ?? null,
          editApprovedAt: new Date(),
        },
      })

      await writeAuditLog({
        userId: parseInt(user.id),
        action: 'UPDATE',
        entityType: 'StudentAttendance',
        entityId: String(attendance.id),
        oldValue: { status: attendance.status },
        newValue: { status: updated.status, editReason: updated.editReason },
      })

      return NextResponse.json({
        success: true,
        message: `Attendance directly updated to ${updated.status} by administrator.`,
        record: updated,
      })
    }

    // Teacher submitting edit request
    if (!reason || !targetStatus) {
      return NextResponse.json({ error: 'Target status and justification reason are required for edit request' }, { status: 400 })
    }

    const editNote = `[REQUESTED: ${attendance.status} -> ${targetStatus}] ${reason.trim()}`
    const updated = await db.studentAttendance.update({
      where: { id: attendance.id },
      data: {
        editReason: editNote,
        editRequestedAt: new Date(),
      },
    })

    await writeAuditLog({
      userId: parseInt(user.id),
      action: 'UPDATE',
      entityType: 'StudentAttendanceEditRequest',
      entityId: String(attendance.id),
      newValue: {
        studentName: attendance.student.name,
        rollNumber: attendance.student.rollNumber,
        currentStatus: attendance.status,
        requestedStatus: targetStatus,
        reason,
      },
    })

    return NextResponse.json({
      success: true,
      message: `Edit request submitted to Headmaster for approval.`,
      record: updated,
    })
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Error handling attendance edit request:', error)
    return NextResponse.json({ error: 'Internal server error processing edit request' }, { status: 500 })
  }
}

// GET /api/attendance/edit-request — List pending edit requests for Headmaster/Admin
export async function GET() {
  try {
    const user = await requireAuth()

    if (user.role !== 'admin' && user.role !== 'headmaster') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const pendingRequests = await db.studentAttendance.findMany({
      where: {
        editRequestedAt: { not: null },
        editApprovedAt: null,
      },
      include: {
        student: { select: { id: true, name: true, rollNumber: true } },
        section: { select: { id: true, name: true, class: { select: { name: true } } } },
        markedBy: { select: { id: true, name: true } },
      },
      orderBy: { editRequestedAt: 'desc' },
      take: 50,
    })

    return NextResponse.json({ requests: pendingRequests })
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Error fetching pending edit requests:', error)
    return NextResponse.json({ error: 'Internal server error fetching edit requests' }, { status: 500 })
  }
}

