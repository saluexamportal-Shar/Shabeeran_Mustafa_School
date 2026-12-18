import { db } from '@/lib/db'
import { isAdminOrHeadmaster } from '@/lib/permissions'
import {
  assignment, candidateSelect, examError, paperTimetable, requireSitting, schoolDate,
  type SittingContext, sittingSummary, validateInvigilator,
} from '@/lib/exam-attendance'

export async function GET(_req: Request, context: SittingContext) {
  try {
    const { sitting, user } = await requireSitting(context)
    const [candidates, papers] = await Promise.all([
      db.examCandidate.findMany({
        where: { sittingId: sitting.id },
        select: candidateSelect,
        orderBy: { seatNumber: 'asc' },
      }),
      paperTimetable(sitting.timetableId, user),
    ])
    const timetable = papers.map(row => ({ ...row, date: row.date.toISOString().slice(0, 10) }))
    const present = candidates.filter(row => row.attendedAt).length
    return Response.json({ sitting: sittingSummary(sitting, present), today: schoolDate(), candidates, timetable })
  } catch (error) {
    return examError(error)
  }
}

export async function PATCH(req: Request, context: SittingContext) {
  try {
    const { sitting, user } = await requireSitting(context)
    if (!isAdminOrHeadmaster(user)) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const { invigilatorId } = assignment.parse(await req.json())
    await validateInvigilator(invigilatorId)
    await db.$transaction(async tx => {
      const updated = await tx.examSitting.updateMany({
        where: { id: sitting.id, invigilatorId: sitting.invigilatorId },
        data: { invigilatorId },
      })
      if (!updated.count) {
        throw Response.json({ error: 'Assignment changed. Refresh and try again.' }, { status: 409 })
      }
      await tx.auditLog.create({
        data: {
          userId: Number(user.id), action: 'UPDATE', entityType: 'ExamSitting', entityId: String(sitting.id),
          oldValue: { invigilatorId: sitting.invigilatorId }, newValue: { invigilatorId },
        },
      })
    })
    return Response.json({ ok: true })
  } catch (error) {
    return examError(error)
  }
}
