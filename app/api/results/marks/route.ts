import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth, isAdminOrHeadmaster } from '@/lib/permissions'
import { writeAuditLog } from '@/lib/audit'
import { calculateGrade } from '@/lib/results'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const examId = parseInt(searchParams.get('examId') || '', 10)
    const sectionId = parseInt(searchParams.get('sectionId') || '', 10)
    const subjectId = parseInt(searchParams.get('subjectId') || '', 10)

    if (isNaN(examId) || isNaN(sectionId) || isNaN(subjectId)) {
      return NextResponse.json(
        { error: 'examId, sectionId, and subjectId are required numbers' },
        { status: 400 }
      )
    }

    // Permission check for Teacher
    if (user.role === 'teacher') {
      const assignment = await db.teacherAssignment.findFirst({
        where: {
          staffId: user.staffId || 0,
          sectionId,
          subjectId,
        },
      })
      if (!assignment) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to teach this subject in this section' },
          { status: 403 }
        )
      }
    }

    const [exam, section, subject, students, existingMarks] = await Promise.all([
      db.exam.findUnique({
        where: { id: examId },
        include: { class: true },
      }),
      db.section.findUnique({
        where: { id: sectionId },
        include: { class: true },
      }),
      db.subject.findUnique({
        where: { id: subjectId },
      }),
      db.student.findMany({
        where: {
          sectionId,
          deletedAt: null,
          status: 'active',
        },
        orderBy: { rollNumber: 'asc' },
      }),
      db.examMark.findMany({
        where: {
          examId,
          subjectId,
        },
      }),
    ])

    if (!exam || !section || !subject) {
      return NextResponse.json({ error: 'Exam, section, or subject not found' }, { status: 404 })
    }

    const marksMap = new Map<number, (typeof existingMarks)[0]>()
    for (const m of existingMarks) {
      marksMap.set(m.studentId, m)
    }

    const roster = students.map((s) => {
      const existing = marksMap.get(s.id)
      const maxMarks = existing?.maxMarks ?? 100
      const obtainedMarks = existing?.obtainedMarks ?? null
      const gradeInfo =
        obtainedMarks !== null ? calculateGrade(obtainedMarks, maxMarks) : null

      return {
        studentId: s.id,
        rollNumber: s.rollNumber,
        studentName: s.name,
        studentCode: s.studentCode,
        fatherName: s.fatherName,
        maxMarks,
        obtainedMarks,
        grade: gradeInfo?.grade ?? null,
        percentage: gradeInfo?.percentage ?? null,
        isPassing: gradeInfo?.isPassing ?? null,
      }
    })

    return NextResponse.json({
      exam,
      section,
      subject,
      roster,
      isLocked: exam.isLocked,
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching marks roster:', err)
    return NextResponse.json({ error: 'Failed to fetch marks roster' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const { examId, sectionId, subjectId, marks } = body

    if (!examId || !sectionId || !subjectId || !Array.isArray(marks)) {
      return NextResponse.json(
        { error: 'examId, sectionId, subjectId, and marks array are required' },
        { status: 400 }
      )
    }

    const parsedExamId = parseInt(String(examId), 10)
    const parsedSectionId = parseInt(String(sectionId), 10)
    const parsedSubjectId = parseInt(String(subjectId), 10)

    // Check if exam is locked
    const exam = await db.exam.findUnique({
      where: { id: parsedExamId },
    })

    if (!exam) {
      return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    }

    if (exam.isLocked) {
      return NextResponse.json(
        { error: 'Exam is locked by Headmaster. Marks cannot be modified.' },
        { status: 409 }
      )
    }

    // Permission check for Teacher
    let staffIdToRecord = user.staffId || 0
    if (user.role === 'teacher') {
      const assignment = await db.teacherAssignment.findFirst({
        where: {
          staffId: user.staffId || 0,
          sectionId: parsedSectionId,
          subjectId: parsedSubjectId,
        },
      })
      if (!assignment) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to enter marks for this subject' },
          { status: 403 }
        )
      }
      staffIdToRecord = assignment.staffId
    } else if (!isAdminOrHeadmaster(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Save marks
    const savedRecords = []
    for (const m of marks) {
      if (m.obtainedMarks === null || m.obtainedMarks === undefined || m.obtainedMarks === '') {
        continue
      }

      const obtained = Math.max(0, parseInt(String(m.obtainedMarks), 10))
      const max = Math.max(1, parseInt(String(m.maxMarks || 100), 10))

      if (obtained > max) {
        return NextResponse.json(
          { error: `Obtained marks (${obtained}) cannot exceed max marks (${max}) for student #${m.studentId}` },
          { status: 400 }
        )
      }

      const record = await db.examMark.upsert({
        where: {
          examId_studentId_subjectId: {
            examId: parsedExamId,
            studentId: parseInt(String(m.studentId), 10),
            subjectId: parsedSubjectId,
          },
        },
        create: {
          examId: parsedExamId,
          studentId: parseInt(String(m.studentId), 10),
          subjectId: parsedSubjectId,
          staffId: staffIdToRecord,
          maxMarks: max,
          obtainedMarks: obtained,
        },
        update: {
          maxMarks: max,
          obtainedMarks: obtained,
          staffId: staffIdToRecord,
        },
      })
      savedRecords.push(record)
    }

    await writeAuditLog({
      userId: parseInt(user.id, 10),
      action: 'UPDATE',
      entityType: 'ExamMark',
      entityId: `Exam:${parsedExamId}_Subject:${parsedSubjectId}`,
      newValue: { count: savedRecords.length, examId: parsedExamId, subjectId: parsedSubjectId },
    })

    return NextResponse.json({
      message: `Successfully saved marks for ${savedRecords.length} students.`,
      count: savedRecords.length,
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error saving marks:', err)
    return NextResponse.json({ error: 'Failed to save marks' }, { status: 500 })
  }
}

