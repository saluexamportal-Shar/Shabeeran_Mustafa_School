import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth, isAdminOrHeadmaster } from '@/lib/permissions'
import { writeAuditLog } from '@/lib/audit'
import { type Prisma, SyllabusTopicStatus } from '@prisma/client'

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await context.params
    const topicId = parseInt(id, 10)

    if (isNaN(topicId)) {
      return NextResponse.json({ error: 'Invalid topic ID' }, { status: 400 })
    }

    const topic = await db.syllabusTopic.findUnique({
      where: { id: topicId },
    })

    if (!topic) {
      return NextResponse.json({ error: 'Syllabus topic not found' }, { status: 404 })
    }

    // Permission check: Assigned teacher, admin, or headmaster
    if (user.role === 'teacher' && user.staffId !== topic.staffId) {
      return NextResponse.json(
        { error: 'Forbidden: You can only update syllabus topics assigned to you' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const { status, topicName } = body

    const dataToUpdate: Prisma.SyllabusTopicUpdateInput = {}
    if (topicName && topicName.trim()) {
      dataToUpdate.topicName = topicName.trim()
    }

    if (status && Object.values(SyllabusTopicStatus).includes(status)) {
      dataToUpdate.status = status as SyllabusTopicStatus
      if (status === SyllabusTopicStatus.Completed) {
        dataToUpdate.completedAt = new Date()
      } else {
        dataToUpdate.completedAt = null
      }
    }

    const updated = await db.syllabusTopic.update({
      where: { id: topicId },
      data: dataToUpdate,
      include: {
        class: true,
        section: true,
        subject: true,
      },
    })

    await writeAuditLog({
      userId: parseInt(user.id, 10),
      action: 'UPDATE',
      entityType: 'SyllabusTopic',
      entityId: String(topic.id),
      oldValue: { status: topic.status, topicName: topic.topicName },
      newValue: { status: updated.status, topicName: updated.topicName },
    })

    return NextResponse.json({ topic: updated })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error updating syllabus topic:', err)
    return NextResponse.json({ error: 'Failed to update syllabus topic' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    if (!isAdminOrHeadmaster(user)) {
      return NextResponse.json({ error: 'Forbidden: Admin or Headmaster only' }, { status: 403 })
    }

    const { id } = await context.params
    const topicId = parseInt(id, 10)

    if (isNaN(topicId)) {
      return NextResponse.json({ error: 'Invalid topic ID' }, { status: 400 })
    }

    await db.syllabusTopic.delete({
      where: { id: topicId },
    })

    await writeAuditLog({
      userId: parseInt(user.id, 10),
      action: 'DELETE',
      entityType: 'SyllabusTopic',
      entityId: String(topicId),
    })

    return NextResponse.json({ message: 'Syllabus topic deleted successfully' })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error deleting syllabus topic:', err)
    return NextResponse.json({ error: 'Failed to delete syllabus topic' }, { status: 500 })
  }
}

