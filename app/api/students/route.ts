import { SCHOOL_ABBREVIATION } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canViewAllStudents, isTeacher, canManageStudents } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'
import { v4 as uuidv4 } from 'uuid'

const createStudentSchema = z.object({
  name: z.string().min(2, 'Name is required').max(100),
  fatherName: z.string().min(2, 'Father name is required').max(100),
  bFormOrCnic: z.string().max(20).optional().nullable(),
  dateOfBirth: z.string().min(4, 'Valid date of birth is required'),
  admissionDate: z.string().optional().nullable(),
  classId: z.coerce.number().int().positive('Class is required'),
  sectionId: z.coerce.number().int().positive('Section is required'),
  rollNumber: z.string().min(1, 'Roll number is required').max(20),
  familyId: z.coerce.number().int().positive('Family is required'),
  photoUrl: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
})

// GET /api/students — Auth required; filtered by role
export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth()
    const sp = request.nextUrl.searchParams
    const search = sp.get('search') ?? ''
    const classId = sp.get('classId') ?? ''
    const sectionId = sp.get('sectionId') ?? ''
    const familyId = sp.get('familyId') ?? ''
    const status = sp.get('status') ?? 'active'
    const page = Math.max(1, parseInt(sp.get('page') ?? '1'))
    const limit = Math.min(500, parseInt(sp.get('limit') ?? '50'))
    const skip = (page - 1) * limit

    // Build where clause
    const where: Record<string, unknown> = { deletedAt: null }
    if (status !== 'all') {
      where.status = status
    }

    // Role-based data scoping
    if (user.role === 'parent') {
      // Parent sees only own family's children
      if (!user.familyId) return NextResponse.json({ students: [], total: 0 })
      where.familyId = user.familyId
    } else if (user.role === 'student') {
      // Student sees only themselves
      if (!user.studentId) return NextResponse.json({ students: [], total: 0 })
      where.id = user.studentId
    } else if (!canViewAllStudents(user) && isTeacher(user)) {
      // Teacher: can filter by their assigned sections only
      if (user.staffId) {
        const assignments = await db.teacherAssignment.findMany({
          where: { staffId: user.staffId },
          select: { classId: true, sectionId: true },
        })
        const classTeacherSections = await db.section.findMany({
          where: { classTeacherId: user.staffId },
          select: { classId: true, id: true },
        })

        const allowedSectionIds = [
          ...assignments.map((a) => a.sectionId),
          ...classTeacherSections.map((s) => s.id),
        ]

        if (allowedSectionIds.length === 0) {
          return NextResponse.json({ students: [], total: 0, page, limit })
        }

        if (sectionId) {
          const requestedSectionId = parseInt(sectionId)
          if (!allowedSectionIds.includes(requestedSectionId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
          }
          where.sectionId = requestedSectionId
        } else {
          where.sectionId = { in: allowedSectionIds }
        }
      } else {
        return NextResponse.json({ students: [], total: 0, page, limit })
      }
    } else if (!canViewAllStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { studentCode: { contains: search, mode: 'insensitive' } },
        { fatherName: { contains: search, mode: 'insensitive' } },
        { rollNumber: { contains: search, mode: 'insensitive' } },
        { bFormOrCnic: { contains: search, mode: 'insensitive' } },
      ]
    }
    if (classId) where.classId = parseInt(classId)
    if (sectionId && !where.sectionId) where.sectionId = parseInt(sectionId)
    if (familyId) where.familyId = parseInt(familyId)

    const [students, total] = await Promise.all([
      db.student.findMany({
        where,
        include: {
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          family: {
            select: {
              id: true,
              familyCode: true,
              parentName: true,
              whatsAppNumber: true,
              address: true,
            },
          },
        },
        orderBy: [{ classId: 'asc' }, { sectionId: 'asc' }, { rollNumber: 'asc' }],
        skip,
        take: limit,
      }),
      db.student.count({ where }),
    ])

    return NextResponse.json({ students, total, page, limit })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error in GET /api/students:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/students — Create a student (Admin / Headmaster)
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const parsed = createStudentSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const {
      name,
      fatherName,
      bFormOrCnic,
      dateOfBirth,
      admissionDate,
      classId,
      sectionId,
      rollNumber,
      familyId,
      photoUrl,
      status,
    } = parsed.data

    // Check duplicate roll number in class + section
    const existing = await db.student.findFirst({
      where: {
        rollNumber: rollNumber.trim(),
        classId,
        sectionId,
        deletedAt: null,
      },
    })
    if (existing) {
      return NextResponse.json(
        { error: `Roll number "${rollNumber}" is already assigned in this section.` },
        { status: 400 }
      )
    }

    // Generate a student code using the school prefix, year and next number.
    const count = await db.student.count()
    const year = new Date().getFullYear()
    const studentCode = `${SCHOOL_ABBREVIATION}-${year}-${String(count + 1).padStart(5, '0')}`
    const qrToken = uuidv4()

    const student = await db.student.create({
      data: {
        studentCode,
        name: name.trim(),
        fatherName: fatherName.trim(),
        bFormOrCnic: bFormOrCnic?.trim() || null,
        dateOfBirth: new Date(dateOfBirth),
        admissionDate: admissionDate ? new Date(admissionDate) : new Date(),
        classId,
        sectionId,
        rollNumber: rollNumber.trim(),
        familyId,
        photoUrl: photoUrl || null,
        qrToken,
        status,
      },
      include: {
        class: { select: { name: true } },
        section: { select: { name: true } },
        family: { select: { parentName: true, whatsAppNumber: true } },
      },
    })

    await writeAuditLog({
      action: 'CREATE',
      entityType: 'Student',
      entityId: String(student.id),
      newValue: student,
    })

    return NextResponse.json({ student }, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating student:', e)
    return NextResponse.json({ error: 'Failed to create student' }, { status: 500 })
  }
}
