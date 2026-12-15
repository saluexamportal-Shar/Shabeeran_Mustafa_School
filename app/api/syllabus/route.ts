import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth, isAdminOrHeadmaster } from '@/lib/permissions'
import { writeAuditLog } from '@/lib/audit'
import { type Prisma, SyllabusTopicStatus } from '@prisma/client'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const classId = searchParams.get('classId') ? parseInt(searchParams.get('classId')!, 10) : undefined
    const sectionId = searchParams.get('sectionId') ? parseInt(searchParams.get('sectionId')!, 10) : undefined
    const subjectId = searchParams.get('subjectId') ? parseInt(searchParams.get('subjectId')!, 10) : undefined
    const academicYear = searchParams.get('academicYear') || '2026-27'

    const where: Prisma.SyllabusTopicWhereInput = { academicYear }
    if (classId) where.classId = classId
    if (sectionId) where.sectionId = sectionId
    if (subjectId) where.subjectId = subjectId

    // If teacher, only allow their own assignments unless specific query
    if (user.role === 'teacher') {
      const staffAssignments = await db.teacherAssignment.findMany({
        where: { staffId: user.staffId || 0 },
        select: { classId: true, sectionId: true, subjectId: true },
      })
      if (!classId && !sectionId && !subjectId) {
        where.OR = staffAssignments.map((a) => ({
          classId: a.classId,
          sectionId: a.sectionId,
          subjectId: a.subjectId,
        }))
      }
    }

    const topics = await db.syllabusTopic.findMany({
      where,
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
      },
      orderBy: [{ classId: 'asc' }, { sectionId: 'asc' }, { createdAt: 'asc' }],
    })

    const total = topics.length
    const completed = topics.filter((t) => t.status === SyllabusTopicStatus.Completed).length
    const inProgress = topics.filter((t) => t.status === SyllabusTopicStatus.InProgress).length
    const notStarted = total - completed - inProgress
    const coveragePercent = total > 0 ? Math.round((completed / total) * 1000) / 10 : 0

    return NextResponse.json({
      topics,
      stats: {
        total,
        completed,
        inProgress,
        notStarted,
        coveragePercent,
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching syllabus topics:', err)
    return NextResponse.json({ error: 'Failed to fetch syllabus topics' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const { classId, sectionId, subjectId, topicName, academicYear = '2026-27' } = body

    if (!classId || !sectionId || !subjectId || !topicName?.trim()) {
      return NextResponse.json(
        { error: 'classId, sectionId, subjectId, and topicName are required' },
        { status: 400 }
      )
    }

    const parsedClassId = parseInt(String(classId), 10)
    const parsedSectionId = parseInt(String(sectionId), 10)
    const parsedSubjectId = parseInt(String(subjectId), 10)

    // Determine staffId
    let staffId = user.staffId || 0
    if (user.role === 'teacher') {
      const assignment = await db.teacherAssignment.findFirst({
        where: {
          staffId: user.staffId || 0,
          classId: parsedClassId,
          sectionId: parsedSectionId,
          subjectId: parsedSubjectId,
        },
      })
      if (!assignment) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to this subject/section' },
          { status: 403 }
        )
      }
      staffId = assignment.staffId
    } else if (isAdminOrHeadmaster(user)) {
      // Find assigned teacher if any, or default to 0
      const assignment = await db.teacherAssignment.findFirst({
        where: {
          classId: parsedClassId,
          sectionId: parsedSectionId,
          subjectId: parsedSubjectId,
        },
      })
      if (assignment) staffId = assignment.staffId
    } else {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const topic = await db.syllabusTopic.create({
      data: {
        classId: parsedClassId,
        sectionId: parsedSectionId,
        subjectId: parsedSubjectId,
        staffId,
        topicName: topicName.trim(),
        academicYear,
        status: SyllabusTopicStatus.NotStarted,
      },
      include: {
        class: true,
        section: true,
        subject: true,
      },
    })

    await writeAuditLog({
      userId: parseInt(user.id, 10),
      action: 'CREATE',
      entityType: 'SyllabusTopic',
      entityId: String(topic.id),
      newValue: topic,
    })

    return NextResponse.json({ topic }, { status: 201 })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error creating syllabus topic:', err)
    return NextResponse.json({ error: 'Failed to create syllabus topic' }, { status: 500 })
  }
}

