import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/permissions'
import { computeClassRankings, calculateGrade } from '@/lib/results'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const examId = parseInt(searchParams.get('examId') || '', 10)
    const sectionId = searchParams.get('sectionId') ? parseInt(searchParams.get('sectionId')!, 10) : undefined

    if (isNaN(examId)) {
      return NextResponse.json({ error: 'examId is required' }, { status: 400 })
    }

    const exam = await db.exam.findUnique({
      where: { id: examId },
      include: {
        class: {
          include: {
            sections: true,
          },
        },
      },
    })

    if (!exam) {
      return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    }

    // Role guard: if student or parent, restrict
    if (user.role === 'student') {
      return NextResponse.json({ error: 'Gazette overview is restricted' }, { status: 403 })
    }
    if (user.role === 'parent') {
      return NextResponse.json({ error: 'Gazette overview is restricted' }, { status: 403 })
    }

    // Fetch subjects taught in this class
    const assignments = await db.teacherAssignment.findMany({
      where: { classId: exam.classId },
      select: { subject: true },
      distinct: ['subjectId'],
    })
    let subjects = assignments.map((a) => a.subject)
    if (subjects.length === 0) {
      subjects = await db.subject.findMany({ orderBy: { name: 'asc' } })
    }

    // Fetch students
    const studentWhere: Prisma.StudentWhereInput = {
      classId: exam.classId,
      deletedAt: null,
      status: 'active',
    }
    if (sectionId) {
      studentWhere.sectionId = sectionId
    }

    const [students, examMarks] = await Promise.all([
      db.student.findMany({
        where: studentWhere,
        include: {
          section: true,
        },
        orderBy: [{ sectionId: 'asc' }, { rollNumber: 'asc' }],
      }),
      db.examMark.findMany({
        where: { examId },
        include: { subject: true },
      }),
    ])

    // Group marks by studentId -> subjectId
    const marksByStudent = new Map<number, Map<number, { obtained: number; max: number; grade: string }>>()
    for (const m of examMarks) {
      if (!marksByStudent.has(m.studentId)) {
        marksByStudent.set(m.studentId, new Map())
      }
      const gradeResult = calculateGrade(m.obtainedMarks, m.maxMarks)
      marksByStudent.get(m.studentId)!.set(m.subjectId, {
        obtained: m.obtainedMarks,
        max: m.maxMarks,
        grade: gradeResult.grade,
      })
    }

    // Build unranked student objects
    const unranked = students.map((s) => {
      const sMarks = marksByStudent.get(s.id) || new Map()
      const subjectMarksObj: Record<number, { obtained: number; max: number; grade: string }> = {}

      let totalMaxMarks = 0
      let totalObtainedMarks = 0

      for (const sub of subjects) {
        const mark = sMarks.get(sub.id)
        if (mark) {
          subjectMarksObj[sub.id] = mark
          totalMaxMarks += mark.max
          totalObtainedMarks += mark.obtained
        } else {
          // If not taken or not entered yet
          subjectMarksObj[sub.id] = { obtained: 0, max: 100, grade: '—' }
          totalMaxMarks += 100
        }
      }

      return {
        studentId: s.id,
        studentName: s.name,
        rollNumber: s.rollNumber,
        studentCode: s.studentCode,
        sectionName: s.section.name,
        subjectMarks: subjectMarksObj,
        totalMaxMarks: Math.max(1, totalMaxMarks),
        totalObtainedMarks,
      }
    })

    const rankedRoster = computeClassRankings(unranked)

    // Compute Summary KPIs
    const totalStudents = rankedRoster.length
    const passedCount = rankedRoster.filter((r) => r.isPassing).length
    const failedCount = totalStudents - passedCount
    const passPercentage =
      totalStudents > 0 ? Math.round((passedCount / totalStudents) * 1000) / 10 : 0
    const highestMarks =
      rankedRoster.length > 0
        ? Math.max(...rankedRoster.map((r) => r.totalObtainedMarks))
        : 0
    const classTotalPercentageSum = rankedRoster.reduce((acc, r) => acc + r.percentage, 0)
    const classAveragePercentage =
      totalStudents > 0 ? Math.round((classTotalPercentageSum / totalStudents) * 10) / 10 : 0

    return NextResponse.json({
      exam,
      subjects,
      rankedRoster,
      stats: {
        totalStudents,
        passedCount,
        failedCount,
        passPercentage,
        highestMarks,
        classAveragePercentage,
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error compiling gazette:', err)
    return NextResponse.json({ error: 'Failed to compile gazette' }, { status: 500 })
  }
}

