import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canManageStudents, isParent, isStudent } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const updateStudentSchema = z.object({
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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    const studentId = parseInt(id)

    if (isNaN(studentId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    if (isStudent(user) && user.studentId !== studentId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const student = await db.student.findUnique({
      where: { id: studentId },
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        family: {
          include: {
            students: {
              where: { id: { not: studentId }, deletedAt: null },
              select: {
                id: true,
                studentCode: true,
                name: true,
                rollNumber: true,
                class: { select: { name: true } },
                section: { select: { name: true } },
              },
            },
          },
        },
        studentFeeRecords: {
          orderBy: [{ academicYear: 'desc' }, { month: 'desc' }],
          take: 12,
        },
      },
    })

    if (!student || student.deletedAt) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    if (isParent(user) && user.familyId !== student.familyId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    return NextResponse.json({ student })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching student:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const studentId = parseInt(id)
    if (isNaN(studentId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const existing = await db.student.findUnique({ where: { id: studentId } })
    if (!existing || existing.deletedAt) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    const body = await req.json()
    const parsed = updateStudentSchema.safeParse(body)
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

    // Check duplicate roll number in new class & section
    if (
      rollNumber.trim() !== existing.rollNumber ||
      classId !== existing.classId ||
      sectionId !== existing.sectionId
    ) {
      const duplicate = await db.student.findFirst({
        where: {
          id: { not: studentId },
          rollNumber: rollNumber.trim(),
          classId,
          sectionId,
          deletedAt: null,
        },
      })
      if (duplicate) {
        return NextResponse.json(
          { error: `Roll number "${rollNumber}" is already in use in this section.` },
          { status: 400 }
        )
      }
    }

    const updated = await db.student.update({
      where: { id: studentId },
      data: {
        name: name.trim(),
        fatherName: fatherName.trim(),
        bFormOrCnic: bFormOrCnic?.trim() || null,
        dateOfBirth: new Date(dateOfBirth),
        admissionDate: admissionDate ? new Date(admissionDate) : existing.admissionDate,
        classId,
        sectionId,
        rollNumber: rollNumber.trim(),
        familyId,
        photoUrl: photoUrl ?? existing.photoUrl,
        status,
      },
      include: {
        class: { select: { name: true } },
        section: { select: { name: true } },
        family: { select: { parentName: true } },
      },
    })

    await writeAuditLog({
      action: 'UPDATE',
      entityType: 'Student',
      entityId: String(studentId),
      oldValue: existing,
      newValue: updated,
    })

    return NextResponse.json({ student: updated })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error updating student:', e)
    return NextResponse.json({ error: 'Failed to update student' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const studentId = parseInt(id)
    if (isNaN(studentId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const existing = await db.student.findUnique({ where: { id: studentId } })
    if (!existing || existing.deletedAt) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    // Soft delete
    const archived = await db.student.update({
      where: { id: studentId },
      data: {
        deletedAt: new Date(),
        status: 'archived',
      },
    })

    await writeAuditLog({
      action: 'DELETE',
      entityType: 'Student',
      entityId: String(studentId),
      oldValue: existing,
      newValue: { deletedAt: archived.deletedAt, status: 'archived' },
    })

    return NextResponse.json({ success: true, message: 'Student archived' })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error deleting student:', e)
    return NextResponse.json({ error: 'Failed to delete student' }, { status: 500 })
  }
}
