import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const createAssignmentSchema = z.object({
  staffId: z.coerce.number().int(),
  classId: z.coerce.number().int(),
  sectionId: z.coerce.number().int(),
  subjectId: z.coerce.number().int(),
  academicYear: z.string().min(4).max(20),
})

// GET /api/assignments - List teacher assignments with optional filters
export async function GET(req: NextRequest) {
  try {
    await requireAuth()

    const { searchParams } = new URL(req.url)
    const classId = searchParams.get('classId')
    const sectionId = searchParams.get('sectionId')
    const staffId = searchParams.get('staffId')
    const academicYear = searchParams.get('academicYear')

    const where: Record<string, unknown> = {}
    if (classId) where.classId = parseInt(classId)
    if (sectionId) where.sectionId = parseInt(sectionId)
    if (staffId) where.staffId = parseInt(staffId)
    if (academicYear) where.academicYear = academicYear

    const assignments = await db.teacherAssignment.findMany({
      where,
      orderBy: [
        { class: { displayOrder: 'asc' } },
        { section: { name: 'asc' } },
        { subject: { name: 'asc' } },
      ],
      include: {
        staff: { select: { id: true, name: true, staffCode: true, designation: true } },
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
      },
    })

    return NextResponse.json({ assignments })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching teacher assignments:', e)
    return NextResponse.json({ error: 'Failed to fetch assignments' }, { status: 500 })
  }
}

// POST /api/assignments - Assign teacher to class/section/subject
export async function POST(req: NextRequest) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const body = await req.json()
    const parsed = createAssignmentSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const { staffId, classId, sectionId, subjectId, academicYear } = parsed.data

    // Check duplicate assignment
    const existing = await db.teacherAssignment.findUnique({
      where: {
        staffId_classId_sectionId_subjectId_academicYear: {
          staffId,
          classId,
          sectionId,
          subjectId,
          academicYear,
        },
      },
    })

    if (existing) {
      return NextResponse.json(
        { error: 'This teacher is already assigned to this subject and section for this academic year.' },
        { status: 409 }
      )
    }

    const newAssignment = await db.teacherAssignment.create({
      data: {
        staffId,
        classId,
        sectionId,
        subjectId,
        academicYear,
      },
      include: {
        staff: { select: { id: true, name: true, staffCode: true } },
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'CREATE',
      entityType: 'TeacherAssignment',
      entityId: newAssignment.id,
      newValue: {
        teacher: newAssignment.staff.name,
        class: newAssignment.class.name,
        section: newAssignment.section.name,
        subject: newAssignment.subject.name,
        academicYear,
      },
    })

    return NextResponse.json(newAssignment, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating assignment:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

