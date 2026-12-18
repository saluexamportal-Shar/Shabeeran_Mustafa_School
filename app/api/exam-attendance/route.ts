import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { db } from '@/lib/db'
import { isExamClass, MAX_EXAM_PAPERS } from '@/lib/exam-classes'
import { isAdminOrHeadmaster, requireRole } from '@/lib/permissions'
import {
  assignment, examError, examPaper, examRoles, invigilatorWhere, schoolDate,
  sittingInclude, sittingScope, sittingSummary, validateInvigilator,
} from '@/lib/exam-attendance'

const newTimetable = assignment.extend({
  examName: z.string().trim().min(1).max(120),
  papers: z.array(examPaper).min(1).max(MAX_EXAM_PAPERS),
  source: z.enum(['students', 'register']),
  sectionId: z.number().int().positive().max(2147483647).nullable(),
  className: z.string().trim().min(1).max(128),
  sectionName: z.string().trim().min(1).max(128),
})

const activeStudent = { deletedAt: null, status: 'active' }

async function rosterChoices() {
  const [register, sections] = await Promise.all([
    db.generalRegisterEntry.groupBy({
      by: ['className', 'sectionName'],
      _count: true,
      orderBy: [{ className: 'asc' }, { sectionName: 'asc' }],
    }),
    db.section.findMany({
      where: { students: { some: activeStudent } },
      select: {
        id: true, name: true, class: { select: { name: true } },
        _count: { select: { students: { where: activeStudent } } },
      },
      orderBy: [{ class: { displayOrder: 'asc' } }, { name: 'asc' }],
    }),
  ])
  return [
    ...register.map(row => ({
      source: 'register', sectionId: null, className: row.className, sectionName: row.sectionName, count: row._count,
    })),
    ...sections.map(section => ({
      source: 'students', sectionId: section.id, className: section.class.name, sectionName: section.name,
      count: section._count.students,
    })),
  ].filter(roster => isExamClass(roster.className))
}

export async function GET() {
  try {
    const user = await requireRole(...examRoles)
    const where = sittingScope(user)
    const manage = isAdminOrHeadmaster(user)
    const [sittings, counts, rosters, invigilators] = await Promise.all([
      db.examSitting.findMany({
        where, include: sittingInclude,
        orderBy: [{ date: 'desc' }, { startTime: 'desc' }, { id: 'desc' }],
      }),
      db.examCandidate.groupBy({
        by: ['sittingId'], where: { sitting: where, attendedAt: { not: null } }, _count: true,
      }),
      manage ? rosterChoices() : [],
      manage ? db.user.findMany({
        where: invigilatorWhere,
        select: { id: true, username: true, role: true, staff: { select: { name: true } } },
        orderBy: { username: 'asc' },
      }) : [],
    ])
    const present = new Map(counts.map(row => [row.sittingId, row._count]))
    return Response.json({
      today: schoolDate(),
      sittings: sittings.filter(row => isExamClass(row.className))
        .map(row => sittingSummary(row, present.get(row.id) ?? 0)),
      rosters,
      invigilators: invigilators.map(({ staff, ...user }) => ({ ...user, name: staff?.name ?? null })),
    })
  } catch (error) {
    return examError(error)
  }
}

async function rosterFor(input: z.infer<typeof newTimetable>) {
  const { source, sectionId, className, sectionName } = input
  if (source === 'register') {
    const rows = await db.generalRegisterEntry.findMany({
      where: { className, sectionName },
      select: { id: true, grNumber: true, studentName: true, fatherName: true },
    })
    return rows.map(row => ({
      registerEntryId: row.id,
      studentName: row.studentName,
      fatherName: row.fatherName,
      studentCode: row.grNumber,
      rollNumber: null,
    }))
  }
  if (!sectionId) return []
  const students = await db.student.findMany({
    where: { ...activeStudent, sectionId, class: { name: className }, section: { name: sectionName } },
    select: { id: true, name: true, fatherName: true, rollNumber: true, studentCode: true },
  })
  return students.map(({ id, name, ...row }) => ({ studentId: id, studentName: name, ...row }))
}

export async function POST(req: Request) {
  try {
    const user = await requireRole('admin', 'headmaster')
    const input = newTimetable.parse(await req.json())
    if (!isExamClass(input.className)) {
      return Response.json({ error: 'Exam slips are available only for Classes VI, VII and VIII.' }, { status: 400 })
    }
    const slot = (row: z.infer<typeof examPaper>) => row.date + 'T' + row.startTime
    const papers = input.papers.sort((a, b) => slot(a).localeCompare(slot(b)))
    if (new Set(papers.map(slot)).size !== papers.length) {
      return Response.json({ error: 'Each paper needs a different date or start time.' }, { status: 400 })
    }
    await validateInvigilator(input.invigilatorId)
    const roster = await rosterFor(input)
    if (roster.length === 0) {
      return Response.json({ error: 'No students found in this class and section.' }, { status: 400 })
    }
    const order = new Intl.Collator('en', { numeric: true })
    roster.sort((a, b) => order.compare(a.rollNumber ?? a.studentCode, b.rollNumber ?? b.studentCode)
      || a.studentCode.localeCompare(b.studentCode))
    const { examName, className, sectionName, source, invigilatorId } = input
    const timetableId = crypto.randomUUID()
    // One opaque code per student for the whole timetable. Each paper has its own attendance.
    const seats = roster.map((row, index) => ({ ...row, seatNumber: index + 1, token: crypto.randomUUID() }))
    const result = await db.$transaction(async tx => {
      const sittings = await tx.examSitting.createManyAndReturn({
        data: papers.map(({ paper, date, startTime, venue }) => ({
          timetableId, examName, paper, venue, className, sectionName, source, invigilatorId, startTime,
          date: new Date(date),
        })),
        select: { id: true, date: true, startTime: true },
      })
      await tx.examCandidate.createMany({
        data: sittings.flatMap(({ id }) => seats.map(seat => ({ ...seat, sittingId: id }))),
      })
      await tx.auditLog.createMany({
        data: sittings.map(({ id }) => ({
          userId: Number(user.id), action: 'CREATE', entityType: 'ExamSitting', entityId: String(id),
          newValue: { total: roster.length, invigilatorId, source, timetableId },
        })),
      })
      const first = sittings.find(s => s.date.toISOString().slice(0, 10) === papers[0].date && s.startTime === papers[0].startTime)
      return { id: first?.id ?? sittings[0].id }
    }, { timeout: 20000 })
    return Response.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return Response.json({ error: 'A paper in this timetable already exists. Check the exam and dates.' }, { status: 409 })
    }
    return examError(error)
  }
}
