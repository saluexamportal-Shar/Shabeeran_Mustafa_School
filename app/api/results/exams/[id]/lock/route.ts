import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth, isAdminOrHeadmaster } from '@/lib/permissions'
import { writeAuditLog } from '@/lib/audit'

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    if (!isAdminOrHeadmaster(user)) {
      return NextResponse.json({ error: 'Forbidden: Admin or Headmaster only' }, { status: 403 })
    }

    const { id } = await context.params
    const examId = parseInt(id, 10)
    if (isNaN(examId)) {
      return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 })
    }

    const exam = await db.exam.findUnique({
      where: { id: examId },
    })

    if (!exam) {
      return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    }

    const body = await req.json().catch(() => ({}))
    const shouldLock = body.isLocked !== undefined ? Boolean(body.isLocked) : !exam.isLocked

    const updatedExam = await db.exam.update({
      where: { id: examId },
      data: {
        isLocked: shouldLock,
        lockedBy: shouldLock ? parseInt(user.id, 10) : null,
        lockedAt: shouldLock ? new Date() : null,
      },
    })

    await writeAuditLog({
      userId: parseInt(user.id, 10),
      action: shouldLock ? 'LOCK' : 'UNLOCK',
      entityType: 'Exam',
      entityId: String(exam.id),
      oldValue: { isLocked: exam.isLocked },
      newValue: { isLocked: updatedExam.isLocked },
    })

    return NextResponse.json({
      message: shouldLock ? 'Exam has been successfully locked.' : 'Exam has been unlocked.',
      exam: updatedExam,
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error locking/unlocking exam:', err)
    return NextResponse.json({ error: 'Failed to update exam lock status' }, { status: 500 })
  }
}

