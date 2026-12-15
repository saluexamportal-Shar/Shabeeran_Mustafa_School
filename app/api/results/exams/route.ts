import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { requireAuth, isAdminOrHeadmaster } from '@/lib/permissions'
import { writeAuditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const classId = searchParams.get('classId')
    const academicYear = searchParams.get('academicYear')
    const term = searchParams.get('term')

    const parsedClassId = classId ? parseInt(classId, 10) : undefined
    const where: Prisma.ExamWhereInput = { classId: parsedClassId }
    if (academicYear) where.academicYear = academicYear
    if (term) where.term = term

    // If teacher, only allow classes they teach
    if (user.role === 'teacher') {
      const teacherAssignments = await db.teacherAssignment.findMany({
        where: { staffId: user.staffId || 0 },
        select: { classId: true },
      })
      const allowedClassIds = Array.from(new Set(teacherAssignments.map((a) => a.classId)))
      if (parsedClassId && !allowedClassIds.includes(parsedClassId)) {
        return NextResponse.json({ exams: [] })
      }
      where.classId = { in: allowedClassIds }
    }

    const exams = await db.exam.findMany({
      where,
      include: {
        class: {
          select: { id: true, name: true },
        },
        _count: {
          select: { examMarks: true },
        },
      },
      orderBy: [{ academicYear: 'desc' }, { createdAt: 'desc' }],
    })

    return NextResponse.json({ exams })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching exams:', err)
    return NextResponse.json({ error: 'Failed to fetch exams' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!isAdminOrHeadmaster(user)) {
      return NextResponse.json({ error: 'Forbidden: Admin or Headmaster only' }, { status: 403 })
    }

    const body = await req.json()
    const { name, term, academicYear, classId } = body

    if (!name || !term || !academicYear || !classId) {
      return NextResponse.json(
        { error: 'name, term, academicYear, and classId are required' },
        { status: 400 }
      )
    }

    const exam = await db.exam.create({
      data: {
        name,
        term,
        academicYear,
        classId: parseInt(String(classId), 10),
      },
      include: {
        class: true,
      },
    })

    await writeAuditLog({
      userId: parseInt(user.id, 10),
      action: 'CREATE',
      entityType: 'Exam',
      entityId: String(exam.id),
      newValue: exam,
    })

    return NextResponse.json({ exam }, { status: 201 })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error creating exam:', err)
    return NextResponse.json({ error: 'Failed to create exam' }, { status: 500 })
  }
}

