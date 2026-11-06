import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'

// DELETE /api/assignments/[id] - Remove teacher assignment
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const { id } = await params
    const assignmentId = parseInt(id)

    if (isNaN(assignmentId)) {
      return NextResponse.json({ error: 'Invalid assignment ID' }, { status: 400 })
    }

    const target = await db.teacherAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        staff: { select: { name: true } },
        class: { select: { name: true } },
        section: { select: { name: true } },
        subject: { select: { name: true } },
      },
    })

    if (!target) {
      return NextResponse.json({ error: 'Assignment not found' }, { status: 404 })
    }

    await db.teacherAssignment.delete({ where: { id: assignmentId } })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'DELETE',
      entityType: 'TeacherAssignment',
      entityId: assignmentId,
      oldValue: {
        teacher: target.staff.name,
        class: target.class.name,
        section: target.section.name,
        subject: target.subject.name,
      },
    })

    return NextResponse.json({ success: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error deleting assignment:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

