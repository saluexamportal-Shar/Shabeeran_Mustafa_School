import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { db } from './db'
import { isExamClass } from './exam-classes'
import { isAdminOrHeadmaster, requireRole, type SessionUser } from './permissions'

export type SittingContext = { params: Promise<{ id: string }> }

export const examRoles = ['admin', 'headmaster', 'teacher', 'attendanceMarker'] as const

export const invigilatorWhere: Prisma.UserWhereInput = {
  role: { in: ['teacher', 'attendanceMarker'] },
  deletedAt: null,
  isLocked: false,
  OR: [{ staffId: null }, { staff: { status: 'active', deletedAt: null } }],
}

export const assignment = z.object({ invigilatorId: z.number().int().positive().max(2147483647).nullable() })
export const examPaper = z.object({
  paper: z.string().trim().min(1).max(120),
  venue: z.string().trim().min(1).max(120),
  startTime: z.iso.time({ precision: -1 }),
  date: z.iso.date(),
})

export async function validateInvigilator(id: number | null) {
  if (id === null) return
  const staff = await db.user.findFirst({
    where: { ...invigilatorWhere, id },
    select: { id: true },
  })
  if (!staff) throw Response.json({ error: 'Choose an active teacher or attendance marker.' }, { status: 400 })
}

export function schoolDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi' }).format(new Date())
}

export function sittingScope(user: SessionUser) {
  return isAdminOrHeadmaster(user) ? {} : { invigilatorId: Number(user.id) }
}

export async function paperTimetable(timetableId: string, user: SessionUser) {
  return db.examSitting.findMany({
    where: { timetableId, ...sittingScope(user) },
    select: { id: true, paper: true, date: true, startTime: true, venue: true },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  })
}

export const candidateSelect = {
  id: true,
  seatNumber: true,
  studentCode: true,
  studentName: true,
  fatherName: true,
  rollNumber: true,
  attendedAt: true,
} as const

export const sittingInclude = {
  invigilator: { select: { username: true, staff: { select: { name: true } } } },
  _count: { select: { candidates: true } },
} as const

export function sittingSummary(
  record: Prisma.ExamSittingGetPayload<{ include: typeof sittingInclude }>,
  present: number
) {
  const { _count, invigilator, ...sitting } = record
  return {
    ...sitting,
    date: sitting.date.toISOString().slice(0, 10),
    total: _count.candidates,
    present,
    invigilatorName: invigilator?.staff?.name ?? invigilator?.username ?? null,
  }
}

export async function requireSitting(context: SittingContext) {
  const user = await requireRole(...examRoles)
  const { id } = await context.params
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
    throw Response.json({ error: 'Invalid sitting.' }, { status: 400 })
  }

  const sitting = await db.examSitting.findFirst({
    where: { id: Number(id), ...sittingScope(user) },
    include: sittingInclude,
  })
  if (!sitting || !isExamClass(sitting.className)) {
    throw Response.json({ error: 'Exam sitting unavailable.' }, { status: 404 })
  }
  return { user, sitting }
}

export function examError(error: unknown) {
  if (error instanceof Response) return error
  if (error instanceof z.ZodError || error instanceof SyntaxError) {
    return Response.json({ error: 'Check the submitted exam information.' }, { status: 400 })
  }
  return Response.json({ error: 'Unable to complete the exam request. Please try again.' }, { status: 500 })
}
