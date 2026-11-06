import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { calculateWorkingDays, getStaffLeaveBalance, LEAVE_TYPES, type LeaveType } from '@/lib/leave'
import type { LeaveStatus } from '@prisma/client'

// GET /api/leave
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    const statusParam = searchParams.get('status') as LeaveStatus | null
    const staffIdParam = searchParams.get('staffId')

    const isPrivileged = user.role === 'admin' || user.role === 'headmaster'

    // Role-based scoping
    let targetStaffId: number | undefined
    if (!isPrivileged) {
      if (user.role !== 'teacher' || !user.staffId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      targetStaffId = user.staffId
    } else if (staffIdParam) {
      targetStaffId = parseInt(staffIdParam)
    }

    const where: {
      staffId?: number
      status?: LeaveStatus
    } = {}

    if (targetStaffId) where.staffId = targetStaffId
    if (statusParam && ['Pending', 'Approved', 'Rejected'].includes(statusParam)) {
      where.status = statusParam
    }

    const leaveRequests = await db.leaveRequest.findMany({
      where,
      include: {
        staff: {
          select: {
            id: true,
            staffCode: true,
            name: true,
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
      orderBy: { createdAt: 'desc' },
    })

    // If teacher, fetch their leave balance
    let balance = null
    if (user.role === 'teacher' && user.staffId) {
      balance = await getStaffLeaveBalance(user.staffId)
    }

    // Counters for Headmaster/Admin
    let pendingCount = 0
    let approvedCount = 0
    let rejectedCount = 0

    if (isPrivileged) {
      const counts = await db.leaveRequest.groupBy({
        by: ['status'],
        _count: { status: true },
      })
      counts.forEach((c) => {
        if (c.status === 'Pending') pendingCount = c._count.status
        else if (c.status === 'Approved') approvedCount = c._count.status
        else if (c.status === 'Rejected') rejectedCount = c._count.status
      })
    }

    return NextResponse.json({
      leaveRequests,
      balance,
      counters: isPrivileged
        ? {
            pending: pendingCount,
            approved: approvedCount,
            rejected: rejectedCount,
            total: pendingCount + approvedCount + rejectedCount,
          }
        : undefined,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching leave requests:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/leave — Apply for leave
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()

    const { staffId: requestedStaffId, type, startDate, endDate, reason } = body

    if (!type || !startDate || !endDate || !reason) {
      return NextResponse.json(
        { error: 'Missing required fields: type, startDate, endDate, reason' },
        { status: 400 }
      )
    }

    if (!LEAVE_TYPES.includes(type as LeaveType)) {
      return NextResponse.json(
        { error: `Invalid leave type. Must be one of: ${LEAVE_TYPES.join(', ')}` },
        { status: 400 }
      )
    }

    const isPrivileged = user.role === 'admin' || user.role === 'headmaster'
    let staffId: number

    if (isPrivileged) {
      if (!requestedStaffId) {
        return NextResponse.json({ error: 'staffId is required when applying as admin/headmaster' }, { status: 400 })
      }
      staffId = parseInt(requestedStaffId)
    } else {
      if (user.role !== 'teacher' || !user.staffId) {
        return NextResponse.json({ error: 'Only teachers and administrators can apply for leave' }, { status: 403 })
      }
      staffId = user.staffId
    }

    const start = new Date(`${startDate}T00:00:00.000Z`)
    const end = new Date(`${endDate}T00:00:00.000Z`)

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return NextResponse.json({ error: 'Invalid start or end date' }, { status: 400 })
    }

    if (start > end) {
      return NextResponse.json({ error: 'Start date cannot be after end date' }, { status: 400 })
    }

    // Settings & Working days calculation
    const settings = await db.schoolSettings.findFirst({
      select: { vacationMonths: true },
    })

    const { days, dates } = calculateWorkingDays(start, end, settings?.vacationMonths ?? ['June', 'July'])

    if (days === 0) {
      return NextResponse.json(
        { error: 'Selected date range contains 0 working days (Sundays/vacations excluded)' },
        { status: 400 }
      )
    }

    // Check staff quota
    const balance = await getStaffLeaveBalance(staffId, start)
    const exceedsMonthlyQuota = days > balance.remainingThisMonth
    const exceedsYearlyQuota = days > balance.remainingThisYear

    // Create Leave Request (Pending)
    const leaveRequest = await db.leaveRequest.create({
      data: {
        staffId,
        type,
        startDate: start,
        endDate: end,
        days,
        reason: reason.trim(),
        status: 'Pending',
      },
      include: {
        staff: {
          select: {
            id: true,
            name: true,
            staffCode: true,
            designation: true,
          },
        },
      },
    })

    await writeAuditLog({
      userId: user.id,
      action: 'CREATE',
      entityType: 'LeaveRequest',
      entityId: leaveRequest.id,
      newValue: {
        staffId,
        type,
        startDate,
        endDate,
        days,
        exceedsMonthlyQuota,
        exceedsYearlyQuota,
      },
    })

    return NextResponse.json({
      success: true,
      leaveRequest,
      calculatedWorkingDays: days,
      quotaWarning:
        exceedsMonthlyQuota || exceedsYearlyQuota
          ? `Notice: This request exceeds the remaining leave quota (${days} working days requested, ${balance.remainingThisMonth} remaining this month, ${balance.remainingThisYear} remaining this year). Headmaster approval is required.`
          : null,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error applying for leave:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

