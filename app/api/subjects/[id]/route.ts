import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const updateSubjectSchema = z.object({
  name: z.string().min(1).max(100),
  code: z.string().max(20).optional().nullable(),
})

// PUT /api/subjects/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const subjectId = parseInt(id)

    if (isNaN(subjectId)) {
      return NextResponse.json({ error: 'Invalid subject ID' }, { status: 400 })
    }

    const body = await req.json()
    const parsed = updateSubjectSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const existing = await db.subject.findUnique({ where: { id: subjectId } })
    if (!existing) {
      return NextResponse.json({ error: 'Subject not found' }, { status: 404 })
    }

    const { name, code } = parsed.data
    const subjectName = name.trim()

    const duplicate = await db.subject.findFirst({
      where: {
        name: subjectName,
        NOT: { id: subjectId },
      },
    })
    if (duplicate) {
      return NextResponse.json({ error: 'Another subject already has this name' }, { status: 409 })
    }

    const updated = await db.subject.update({
      where: { id: subjectId },
      data: {
        name: subjectName,
        code: code ? code.trim().toUpperCase() : null,
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'UPDATE',
      entityType: 'Subject',
      entityId: subjectId,
      oldValue: { name: existing.name, code: existing.code },
      newValue: { name: updated.name, code: updated.code },
    })

    return NextResponse.json(updated)
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error updating subject:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/subjects/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const subjectId = parseInt(id)

    if (isNaN(subjectId)) {
      return NextResponse.json({ error: 'Invalid subject ID' }, { status: 400 })
    }

    const target = await db.subject.findUnique({
      where: { id: subjectId },
      include: {
        _count: {
          select: {
            teacherAssignments: true,
            examMarks: true,
          },
        },
      },
    })

    if (!target) {
      return NextResponse.json({ error: 'Subject not found' }, { status: 404 })
    }

    if (target._count.teacherAssignments > 0) {
      return NextResponse.json(
        { error: `Cannot delete subject. It currently has ${target._count.teacherAssignments} active teacher assignment(s).` },
        { status: 400 }
      )
    }

    if (target._count.examMarks > 0) {
      return NextResponse.json(
        { error: `Cannot delete subject. Examination records are recorded for it.` },
        { status: 400 }
      )
    }

    await db.subject.delete({ where: { id: subjectId } })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'DELETE',
      entityType: 'Subject',
      entityId: subjectId,
      oldValue: { name: target.name },
    })

    return NextResponse.json({ success: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error deleting subject:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

