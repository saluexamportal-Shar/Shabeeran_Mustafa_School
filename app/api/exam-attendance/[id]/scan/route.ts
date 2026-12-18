import { db } from '@/lib/db'
import {
  candidateSelect, examError, requireSitting, schoolDate, type SittingContext, sittingScope,
} from '@/lib/exam-attendance'

export async function POST(req: Request, context: SittingContext) {
  try {
    const { user, sitting } = await requireSitting(context)
    if (sitting.date.toISOString().slice(0, 10) !== schoolDate()) {
      return Response.json({ error: 'Attendance is available only on the paper date (Pakistan time).' }, { status: 409 })
    }
    const body = await req.json()
    const raw = body?.token
    const match = typeof raw === 'string' && /^EXAM:([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.exec(raw.trim())
    if (!match) return Response.json({ error: 'Scan the QR code on an exam slip.' }, { status: 400 })
    const scheduleVersion = body.scheduleVersion ?? 1
    if (scheduleVersion !== sitting.scheduleVersion) {
      return Response.json({ error: 'The paper has changed. Refresh and confirm the paper before scanning.' }, { status: 409 })
    }
    const where = { sittingId: sitting.id, token: match[1], sitting: sittingScope(user) }
    const markedById = Number(user.id)

    // A single conditional update lets two scanners race without changing the first scan.
    const result = await db.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT "id" FROM "ExamSitting"
        WHERE "id" = ${sitting.id} AND "scheduleVersion" = ${sitting.scheduleVersion}
        FOR SHARE
      `
      if (!locked.length) {
        throw Response.json({ error: 'The paper has changed. Refresh and confirm the paper before scanning.' }, { status: 409 })
      }
      const marked = await tx.examCandidate.updateMany({
        where: { ...where, attendedAt: null },
        data: { attendedAt: new Date(), markedById },
      })
      const candidate = await tx.examCandidate.findFirst({ where, select: candidateSelect })
      if (!candidate) {
        throw Response.json({ error: 'This slip does not belong to the selected paper.' }, { status: 404 })
      }
      if (marked.count) {
        await tx.auditLog.create({
          data: {
            userId: markedById, action: 'SCAN', entityType: 'ExamCandidate', entityId: String(candidate.id),
            newValue: { sittingId: sitting.id, attendedAt: candidate.attendedAt?.toISOString() },
          },
        })
      }
      return { candidate, alreadyMarked: marked.count === 0 }
    })
    return Response.json(result)
  } catch (error) {
    return examError(error)
  }
}
