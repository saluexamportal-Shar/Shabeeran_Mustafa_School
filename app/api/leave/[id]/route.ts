import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { getImpactedSlotsWithSubstitutes } from '@/lib/substitute'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    const leaveId = parseInt(id)

    if (isNaN(leaveId)) {
      return NextResponse.json({ error: 'Invalid leave ID' }, { status: 400 })
    }

    const leaveRequest = await db.leaveRequest.findUnique({
      where: { id: leaveId },
      include: {
        staff: {
          select: {
            id: true,
            name: true,
            staffCode: true,
            designation: true,
            phone: true,
            photoUrl: true,
          },
        },
        substituteAssignments: {
          include: {
            substituteStaff: { select: { id: true, name: true, staffCode: true } },
            timetableSlot: {
              include: {
                class: { select: { name: true } },
                section: { select: { name: true } },
                subject: { select: { name: true } },
              },
            },
          },
        },
      },
    })

    if (!leaveRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    // Role check: Teachers can only view their own leave requests
    if (user.role === 'teacher' && user.staffId !== leaveRequest.staffId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Compute impacted timetable slots and candidate substitutes
    const impactedSlots = await getImpactedSlotsWithSubstitutes(
      leaveRequest.staffId,
      leaveRequest.startDate,
      leaveRequest.endDate
    )

    return NextResponse.json({
      leaveRequest,
      impactedSlots,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching leave details:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/leave/[id] — Approve or Reject
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole('admin', 'headmaster')
    const { id } = await params
    const leaveId = parseInt(id)

    if (isNaN(leaveId)) {
      return NextResponse.json({ error: 'Invalid leave ID' }, { status: 400 })
    }

    const body = await req.json()
    const { action, rejectionReason, substituteAssignments } = body

    if (action !== 'approve' && action !== 'reject') {
      return NextResponse.json(
        { error: 'action must be either "approve" or "reject"' },
        { status: 400 }
      )
    }

    const leaveRequest = await db.leaveRequest.findUnique({
      where: { id: leaveId },
      include: {
        staff: true,
      },
    })

    if (!leaveRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    if (leaveRequest.status !== 'Pending') {
      return NextResponse.json(
        { error: `Cannot modify a leave request that is already ${leaveRequest.status}` },
        { status: 400 }
      )
    }

    const userIdInt = parseInt(user.id, 10) || 1

    if (action === 'approve') {
      // 1. Update LeaveRequest to Approved
      const updated = await db.leaveRequest.update({
        where: { id: leaveId },
        data: {
          status: 'Approved',
          approvedBy: userIdInt,
          approvedAt: new Date(),
        },
      })

      // 2. Process substitute assignments if provided
      if (Array.isArray(substituteAssignments) && substituteAssignments.length > 0) {
        for (const sub of substituteAssignments) {
          if (!sub.timetableSlotId || !sub.substituteStaffId || !sub.date) continue

          const subDate = new Date(`${sub.date}T00:00:00.000Z`)

          await db.substituteAssignment.create({
            data: {
              leaveRequestId: leaveId,
              timetableSlotId: parseInt(sub.timetableSlotId),
              substituteStaffId: parseInt(sub.substituteStaffId),
              date: subDate,
              notificationSent: true, // marked as sent via dry-run
            },
          })
        }
      }

      // 3. Write Audit Log
      await writeAuditLog({
        userId: user.id,
        action: 'APPROVE',
        entityType: 'LeaveRequest',
        entityId: leaveId,
        oldValue: { status: 'Pending' },
        newValue: {
          status: 'Approved',
          approvedBy: userIdInt,
          substitutesCount: substituteAssignments?.length || 0,
        },
      })

      return NextResponse.json({
        success: true,
        message: 'Leave request approved successfully with substitutes assigned',
        leaveRequest: updated,
      })
    } else {
      // action === 'reject'
      if (!rejectionReason || !rejectionReason.trim()) {
        return NextResponse.json(
          { error: 'rejectionReason is required when rejecting leave' },
          { status: 400 }
        )
      }

      const updated = await db.leaveRequest.update({
        where: { id: leaveId },
        data: {
          status: 'Rejected',
          rejectionReason: rejectionReason.trim(),
        },
      })

      await writeAuditLog({
        userId: user.id,
        action: 'REJECT',
        entityType: 'LeaveRequest',
        entityId: leaveId,
        oldValue: { status: 'Pending' },
        newValue: { status: 'Rejected', rejectionReason: rejectionReason.trim() },
      })

      return NextResponse.json({
        success: true,
        message: 'Leave request rejected',
        leaveRequest: updated,
      })
    }
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error updating leave status:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/leave/[id] — Cancel pending leave
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    const leaveId = parseInt(id)

    if (isNaN(leaveId)) {
      return NextResponse.json({ error: 'Invalid leave ID' }, { status: 400 })
    }

    const leaveRequest = await db.leaveRequest.findUnique({
      where: { id: leaveId },
    })

    if (!leaveRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    const isPrivileged = user.role === 'admin' || user.role === 'headmaster'

    // Teachers can only delete their own PENDING requests
    if (!isPrivileged) {
      if (user.role !== 'teacher' || user.staffId !== leaveRequest.staffId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      if (leaveRequest.status !== 'Pending') {
        return NextResponse.json(
          { error: 'Cannot cancel a leave request that has already been processed' },
          { status: 400 }
        )
      }
    }

    // Delete associated substitute assignments first
    await db.substituteAssignment.deleteMany({
      where: { leaveRequestId: leaveId },
    })

    await db.leaveRequest.delete({
      where: { id: leaveId },
    })

    await writeAuditLog({
      userId: user.id,
      action: 'DELETE',
      entityType: 'LeaveRequest',
      entityId: leaveId,
      oldValue: {
        staffId: leaveRequest.staffId,
        days: leaveRequest.days,
        type: leaveRequest.type,
      },
    })

    return NextResponse.json({ success: true, message: 'Leave request cancelled' })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error deleting leave request:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

