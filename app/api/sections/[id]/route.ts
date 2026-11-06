import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const updateSectionSchema = z.object({
  name: z.string().min(1).max(20),
  classTeacherId: z.coerce.number().int().nullable().optional(),
})

// PUT /api/sections/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const sectionId = parseInt(id)

    if (isNaN(sectionId)) {
      return NextResponse.json({ error: 'Invalid section ID' }, { status: 400 })
    }

    const body = await req.json()
    const parsed = updateSectionSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const existing = await db.section.findUnique({ where: { id: sectionId } })
    if (!existing) {
      return NextResponse.json({ error: 'Section not found' }, { status: 404 })
    }

    const { name, classTeacherId } = parsed.data
    const sectionName = name.trim().toUpperCase()

    // Check duplicate name within the same class
    const duplicate = await db.section.findFirst({
      where: {
        classId: existing.classId,
        name: sectionName,
        NOT: { id: sectionId },
      },
    })
    if (duplicate) {
      return NextResponse.json({ error: 'Another section in this class already has this name' }, { status: 409 })
    }

    const updated = await db.section.update({
      where: { id: sectionId },
      data: {
        name: sectionName,
        classTeacherId: classTeacherId ?? null,
      },
      include: {
        class: { select: { name: true } },
        classTeacher: { select: { name: true } },
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'UPDATE',
      entityType: 'Section',
      entityId: sectionId,
      oldValue: { name: existing.name, classTeacherId: existing.classTeacherId },
      newValue: { name: updated.name, classTeacherId: updated.classTeacherId },
    })

    return NextResponse.json(updated)
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error updating section:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/sections/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const sectionId = parseInt(id)

    if (isNaN(sectionId)) {
      return NextResponse.json({ error: 'Invalid section ID' }, { status: 400 })
    }

    const target = await db.section.findUnique({
      where: { id: sectionId },
      include: {
        _count: {
          select: {
            students: true,
            teacherAssignments: true,
          },
        },
      },
    })

    if (!target) {
      return NextResponse.json({ error: 'Section not found' }, { status: 404 })
    }

    if (target._count.students > 0) {
      return NextResponse.json(
        { error: `Cannot delete section. It currently has ${target._count.students} students enrolled.` },
        { status: 400 }
      )
    }

    if (target._count.teacherAssignments > 0) {
      return NextResponse.json(
        { error: `Cannot delete section. Please remove its ${target._count.teacherAssignments} teacher assignment(s) first.` },
        { status: 400 }
      )
    }

    await db.section.delete({ where: { id: sectionId } })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'DELETE',
      entityType: 'Section',
      entityId: sectionId,
      oldValue: { name: target.name, classId: target.classId },
    })

    return NextResponse.json({ success: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error deleting section:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

