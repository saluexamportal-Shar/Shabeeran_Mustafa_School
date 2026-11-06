import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/permissions'
import { SyllabusTopicStatus } from '@prisma/client'

export async function GET(req: NextRequest) {
  try {
    await requireAuth()
    const { searchParams } = new URL(req.url)
    const academicYear = searchParams.get('academicYear') || '2026-27'

    // Fetch all teacher assignments with class, section, subject, and staff
    const assignments = await db.teacherAssignment.findMany({
      where: { academicYear },
      include: {
        class: true,
        section: true,
        subject: true,
        staff: true,
      },
      orderBy: [{ class: { displayOrder: 'asc' } }, { section: { name: 'asc' } }],
    })

    // Fetch all syllabus topics for this academic year
    const topics = await db.syllabusTopic.findMany({
      where: { academicYear },
    })

    const overview = assignments.map((a) => {
      const courseTopics = topics.filter(
        (t) =>
          t.classId === a.classId &&
          t.sectionId === a.sectionId &&
          t.subjectId === a.subjectId
      )

      const total = courseTopics.length
      const completed = courseTopics.filter((t) => t.status === SyllabusTopicStatus.Completed).length
      const inProgress = courseTopics.filter((t) => t.status === SyllabusTopicStatus.InProgress).length
      const coveragePercent = total > 0 ? Math.round((completed / total) * 1000) / 10 : 0

      return {
        id: a.id,
        classId: a.classId,
        className: a.class.name,
        sectionId: a.sectionId,
        sectionName: a.section.name,
        subjectId: a.subjectId,
        subjectName: a.subject.name,
        teacherName: a.staff.name,
        staffId: a.staffId,
        totalTopics: total,
        completedTopics: completed,
        inProgressTopics: inProgress,
        coveragePercent,
      }
    })

    const overallTotal = topics.length
    const overallCompleted = topics.filter((t) => t.status === SyllabusTopicStatus.Completed).length
    const overallPercent =
      overallTotal > 0 ? Math.round((overallCompleted / overallTotal) * 1000) / 10 : 0

    return NextResponse.json({
      overview,
      stats: {
        totalCourses: assignments.length,
        totalTopics: overallTotal,
        completedTopics: overallCompleted,
        overallPercent,
      },
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching syllabus overview:', err)
    return NextResponse.json({ error: 'Failed to fetch syllabus overview' }, { status: 500 })
  }
}

