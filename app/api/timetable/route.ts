import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { DEFAULT_PERIODS, DAYS_OF_WEEK, getDayName, getPeriodConfig } from '@/lib/timetable'

// GET /api/timetable
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    const classIdParam = searchParams.get('classId')
    const sectionIdParam = searchParams.get('sectionId')
    const staffIdParam = searchParams.get('staffId')
    const myParam = searchParams.get('my')
    let academicYear = searchParams.get('academicYear')

    // Get current academic year from settings if not supplied
    if (!academicYear) {
      const settings = await db.schoolSettings.findFirst({ select: { academicYear: true } })
      academicYear = settings?.academicYear || '2026-27'
    }

    // Role-based scoping
    let targetStaffId: number | undefined
    let targetSectionId: number | undefined

    if (user.role === 'teacher') {
      if (myParam === 'true' || (!sectionIdParam && !classIdParam)) {
        if (!user.staffId) {
          return NextResponse.json({ error: 'No staff record linked to teacher account' }, { status: 404 })
        }
        targetStaffId = user.staffId
      } else if (staffIdParam) {
        if (parseInt(staffIdParam) !== user.staffId) {
          return NextResponse.json({ error: 'Teachers can only view their own timetable' }, { status: 403 })
        }
        targetStaffId = user.staffId
      }
    } else if (user.role === 'student') {
      // Find student record
      const student = await db.student.findFirst({
        where: user.studentId
          ? { id: user.studentId, deletedAt: null }
          : { user: { id: parseInt(user.id, 10) }, deletedAt: null },
        select: { sectionId: true, classId: true },
      })
      if (!student) {
        return NextResponse.json({ error: 'Student profile not found' }, { status: 404 })
      }
      targetSectionId = student.sectionId
    } else if (user.role === 'parent') {
      // Find parent family's children
      if (!user.familyId) {
        return NextResponse.json({ error: 'Family not linked' }, { status: 404 })
      }
      // If a specific section is requested, verify the child belongs to it
      if (sectionIdParam) {
        const hasChild = await db.student.findFirst({
          where: { familyId: user.familyId, sectionId: parseInt(sectionIdParam), deletedAt: null },
        })
        if (!hasChild) {
          return NextResponse.json({ error: 'Section not associated with your children' }, { status: 403 })
        }
        targetSectionId = parseInt(sectionIdParam)
      }
    } else {
      // Admin, Headmaster, Accountant, Marker
      if (staffIdParam) {
        targetStaffId = parseInt(staffIdParam)
      }
      if (sectionIdParam) {
        targetSectionId = parseInt(sectionIdParam)
      }
    }

    const where: {
      academicYear: string
      classId?: number
      sectionId?: number
      staffId?: number
    } = {
      academicYear,
    }

    if (targetStaffId) {
      where.staffId = targetStaffId
    }
    if (targetSectionId) {
      where.sectionId = targetSectionId
    } else if (classIdParam && !targetStaffId) {
      where.classId = parseInt(classIdParam)
    }

    const slots = await db.timetableSlot.findMany({
      where,
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
        staff: { select: { id: true, name: true, staffCode: true, designation: true, phone: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { period: 'asc' }],
    })

    // If teacher timetable, calculate workload metrics
    let weeklyTeachingPeriods = 0
    if (targetStaffId) {
      weeklyTeachingPeriods = slots.length
    }

    return NextResponse.json({
      academicYear,
      slots,
      periods: DEFAULT_PERIODS,
      days: DAYS_OF_WEEK,
      weeklyTeachingPeriods,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching timetable:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/timetable — Create or update a timetable slot
export async function POST(req: NextRequest) {
  try {
    const user = await requireRole('admin', 'headmaster')
    const body = await req.json()

    const {
      id, // optional if updating
      classId,
      sectionId,
      subjectId,
      staffId,
      dayOfWeek,
      period,
      startTime: customStart,
      endTime: customEnd,
      academicYear: customYear,
    } = body

    if (!classId || !sectionId || !subjectId || !staffId || !dayOfWeek || !period) {
      return NextResponse.json(
        { error: 'Missing required fields: classId, sectionId, subjectId, staffId, dayOfWeek, period' },
        { status: 400 }
      )
    }

    const cId = parseInt(classId)
    const sId = parseInt(sectionId)
    const subId = parseInt(subjectId)
    const stId = parseInt(staffId)
    const dow = parseInt(dayOfWeek)
    const pNum = parseInt(period)

    if (dow < 1 || dow > 6) {
      return NextResponse.json({ error: 'dayOfWeek must be between 1 (Mon) and 6 (Sat)' }, { status: 400 })
    }

    if (pNum < 1 || pNum > 8) {
      return NextResponse.json({ error: 'period must be between 1 and 8' }, { status: 400 })
    }

    const periodDefault = getPeriodConfig(pNum)
    const startTime = customStart || periodDefault?.startTime || '08:00'
    const endTime = customEnd || periodDefault?.endTime || '08:45'

    let academicYear = customYear
    if (!academicYear) {
      const settings = await db.schoolSettings.findFirst({ select: { academicYear: true } })
      academicYear = settings?.academicYear || '2026-27'
    }

    // ─────────────────────────────────────────────
    // CONFLICT DETECTION
    // ─────────────────────────────────────────────

    // 1. Teacher Conflict: Check if teacher is already assigned elsewhere on this day & period
    const teacherConflict = await db.timetableSlot.findFirst({
      where: {
        staffId: stId,
        dayOfWeek: dow,
        period: pNum,
        academicYear,
        ...(id ? { id: { not: parseInt(id) } } : {}),
      },
      include: {
        class: { select: { name: true } },
        section: { select: { name: true } },
        staff: { select: { name: true } },
      },
    })

    if (teacherConflict) {
      return NextResponse.json(
        {
          error: `Teacher conflict: ${teacherConflict.staff.name} is already teaching Class ${teacherConflict.class.name} (${teacherConflict.section.name}) on ${getDayName(dow)} during Period ${pNum}.`,
          conflictType: 'teacher',
          conflictDetail: teacherConflict,
        },
        { status: 409 }
      )
    }

    // 2. Section Conflict: Check if section already has a different subject/teacher scheduled for this slot
    const sectionConflict = await db.timetableSlot.findFirst({
      where: {
        sectionId: sId,
        dayOfWeek: dow,
        period: pNum,
        academicYear,
        ...(id ? { id: { not: parseInt(id) } } : {}),
      },
      include: {
        subject: { select: { name: true } },
        staff: { select: { name: true } },
        section: { select: { name: true } },
      },
    })

    if (sectionConflict) {
      return NextResponse.json(
        {
          error: `Section conflict: Section ${sectionConflict.section.name} already has ${sectionConflict.subject.name} with ${sectionConflict.staff.name} scheduled on ${getDayName(dow)} during Period ${pNum}.`,
          conflictType: 'section',
          conflictDetail: sectionConflict,
        },
        { status: 409 }
      )
    }

    // ─────────────────────────────────────────────
    // CREATE OR UPDATE
    // ─────────────────────────────────────────────

    let slot
    if (id) {
      slot = await db.timetableSlot.update({
        where: { id: parseInt(id) },
        data: {
          classId: cId,
          sectionId: sId,
          subjectId: subId,
          staffId: stId,
          dayOfWeek: dow,
          period: pNum,
          startTime,
          endTime,
          academicYear,
        },
        include: {
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true, code: true } },
          staff: { select: { id: true, name: true, staffCode: true } },
        },
      })

      await writeAuditLog({
        userId: user.id,
        action: 'UPDATE',
        entityType: 'TimetableSlot',
        entityId: slot.id,
        newValue: {
          classId: cId,
          sectionId: sId,
          subjectId: subId,
          staffId: stId,
          dayOfWeek: dow,
          period: pNum,
        },
      })
    } else {
      slot = await db.timetableSlot.create({
        data: {
          classId: cId,
          sectionId: sId,
          subjectId: subId,
          staffId: stId,
          dayOfWeek: dow,
          period: pNum,
          startTime,
          endTime,
          academicYear,
        },
        include: {
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true, code: true } },
          staff: { select: { id: true, name: true, staffCode: true } },
        },
      })

      await writeAuditLog({
        userId: user.id,
        action: 'CREATE',
        entityType: 'TimetableSlot',
        entityId: slot.id,
        newValue: {
          classId: cId,
          sectionId: sId,
          subjectId: subId,
          staffId: stId,
          dayOfWeek: dow,
          period: pNum,
        },
      })
    }

    return NextResponse.json({ success: true, slot })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error saving timetable slot:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
