import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { isAdminOrHeadmaster } from '@/lib/permissions'
import { candidateSelect, examError, paperTimetable, requireSitting, type SittingContext } from '@/lib/exam-attendance'
import { renderExamPdf } from '@/lib/exam-print'
import { SCHOOL_ADDRESS, SCHOOL_NAME } from '@/lib/school'

const pdfQuery = z.object({
  kind: z.enum(['slips', 'sheet']),
  candidateId: z.coerce.number().int().positive().max(2147483647).optional(),
  fromSeat: z.coerce.number().int().positive().max(2147483647).default(1),
})

export async function GET(req: NextRequest, context: SittingContext) {
  try {
    const { sitting, user } = await requireSitting(context)
    const { kind, candidateId, fromSeat } = pdfQuery.parse(Object.fromEntries(req.nextUrl.searchParams))
    const slips = kind === 'slips'
    if (slips && !isAdminOrHeadmaster(user)) {
      return Response.json({ error: 'Only school administrators and headmasters can issue slips.' }, { status: 403 })
    }

    const [school, rows, timetable] = await Promise.all([
      db.schoolSettings.findFirst({ select: { name: true, address: true } }),
      db.examCandidate.findMany({
        where: {
          sittingId: sitting.id,
          id: slips ? candidateId : undefined,
          seatNumber: slips && !candidateId ? { gte: fromSeat } : undefined,
        },
        select: { ...candidateSelect, token: slips },
        orderBy: { seatNumber: 'asc' },
        take: slips ? 200 : undefined,
      }),
      slips ? paperTimetable(sitting.timetableId, user) : undefined,
    ])
    if (!rows.length) return Response.json({ error: 'No matching seats.' }, { status: 404 })
    const pdf = await renderExamPdf(
      kind,
      school ?? { name: SCHOOL_NAME, address: SCHOOL_ADDRESS },
      sitting,
      rows.map(row => ({ ...row, token: slips ? row.token : '' })),
      timetable
    )
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="exam-${sitting.id}-${kind}${slips ? '-seat-' + rows[0].seatNumber : ''}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return examError(error)
  }
}
