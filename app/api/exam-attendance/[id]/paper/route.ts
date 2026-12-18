import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { db } from '@/lib/db'
import { examError, examPaper, requireSitting, type SittingContext } from '@/lib/exam-attendance'
import { isAdminOrHeadmaster } from '@/lib/permissions'

const change = examPaper.extend({ scheduleVersion: z.number().int().positive().max(2147483647) })

export async function PATCH(req: Request, context: SittingContext) {
  try {
    const { user, sitting } = await requireSitting(context)
    if (!isAdminOrHeadmaster(user)) return Response.json({ error: 'Forbidden' }, { status: 403 })
    const { scheduleVersion, ...next } = change.parse(await req.json())
    const { id, paper, startTime, date, venue } = sitting
    await db.$transaction(async tx => {
      // Lock the paper before checking attendance. A simultaneous first scan either
      // finishes before this check, or sees the new schedule and asks for a refresh.
      const changed = await tx.examSitting.updateMany({
        where: { id, scheduleVersion },
        data: { ...next, date: new Date(next.date), scheduleVersion: { increment: 1 } },
      })
      if (!changed.count) {
        throw Response.json({ error: 'The paper has changed. Refresh the timetable and try again.' }, { status: 409 })
      }
      const attended = await tx.examCandidate.findFirst({
        where: { sittingId: id, attendedAt: { not: null } },
        select: { id: true },
      })
      if (attended) {
        throw Response.json({ error: 'This paper is locked because attendance has started.' }, { status: 409 })
      }
      await tx.auditLog.create({
        data: {
          userId: Number(user.id), action: 'UPDATE', entityType: 'ExamSitting', entityId: String(id),
          oldValue: { paper, date: date.toISOString().slice(0, 10), startTime, venue, scheduleVersion },
          newValue: { ...next, scheduleVersion: scheduleVersion + 1 },
        },
      })
    })
    return Response.json({ ok: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return Response.json({ error: 'This schedule conflicts with an existing paper. Check the date and start time.' }, { status: 409 })
    }
    return examError(error)
  }
}
