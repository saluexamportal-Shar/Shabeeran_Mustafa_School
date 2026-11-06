import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole('admin', 'headmaster')
    const { id } = await params
    const slotId = parseInt(id)

    if (isNaN(slotId)) {
      return NextResponse.json({ error: 'Invalid slot ID' }, { status: 400 })
    }

    const existing = await db.timetableSlot.findUnique({
      where: { id: slotId },
      include: {
        class: { select: { name: true } },
        section: { select: { name: true } },
        subject: { select: { name: true } },
        staff: { select: { name: true } },
      },
    })

    if (!existing) {
      return NextResponse.json({ error: 'Timetable slot not found' }, { status: 404 })
    }

    await db.timetableSlot.delete({
      where: { id: slotId },
    })

    await writeAuditLog({
      userId: user.id,
      action: 'DELETE',
      entityType: 'TimetableSlot',
      entityId: slotId,
      oldValue: {
        class: existing.class.name,
        section: existing.section.name,
        subject: existing.subject.name,
        teacher: existing.staff.name,
        dayOfWeek: existing.dayOfWeek,
        period: existing.period,
      },
    })

    return NextResponse.json({ success: true, message: 'Timetable slot deleted' })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error deleting timetable slot:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
