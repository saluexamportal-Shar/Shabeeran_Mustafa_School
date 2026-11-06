import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const updateClassSchema = z.object({
  name: z.string().min(1).max(50),
  displayOrder: z.coerce.number().int(),
})

// PUT /api/classes/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const classId = parseInt(id)

    if (isNaN(classId)) {
      return NextResponse.json({ error: 'Invalid class ID' }, { status: 400 })
    }

    const body = await req.json()
    const parsed = updateClassSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const existing = await db.class.findUnique({ where: { id: classId } })
    if (!existing) {
      return NextResponse.json({ error: 'Class not found' }, { status: 404 })
    }

    const { name, displayOrder } = parsed.data
    const duplicate = await db.class.findFirst({
      where: {
        name: name.trim(),
        NOT: { id: classId },
      },
    })
    if (duplicate) {
      return NextResponse.json({ error: 'Another class already has this name' }, { status: 409 })
    }

    const updated = await db.class.update({
      where: { id: classId },
      data: {
        name: name.trim(),
        displayOrder,
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'UPDATE',
      entityType: 'Class',
      entityId: classId,
      oldValue: { name: existing.name, displayOrder: existing.displayOrder },
      newValue: { name: updated.name, displayOrder: updated.displayOrder },
    })

    return NextResponse.json(updated)
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error updating class:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/classes/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const classId = parseInt(id)

    if (isNaN(classId)) {
      return NextResponse.json({ error: 'Invalid class ID' }, { status: 400 })
    }

    const target = await db.class.findUnique({
      where: { id: classId },
      include: {
        _count: {
          select: {
            sections: true,
            students: true,
          },
        },
      },
    })

    if (!target) {
      return NextResponse.json({ error: 'Class not found' }, { status: 404 })
    }

    if (target._count.students > 0) {
      return NextResponse.json(
        { error: `Cannot delete class. It currently has ${target._count.students} students assigned.` },
        { status: 400 }
      )
    }

    if (target._count.sections > 0) {
      return NextResponse.json(
        { error: `Cannot delete class. Please remove or reassign its ${target._count.sections} section(s) first.` },
        { status: 400 }
      )
    }

    await db.class.delete({ where: { id: classId } })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'DELETE',
      entityType: 'Class',
      entityId: classId,
      oldValue: { name: target.name },
    })

    return NextResponse.json({ success: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error deleting class:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

