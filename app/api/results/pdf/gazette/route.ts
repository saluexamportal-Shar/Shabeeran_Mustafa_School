import { SCHOOL_NAME } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/permissions'
import { computeClassRankings, calculateGrade, getOrdinal } from '@/lib/results'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const examId = parseInt(searchParams.get('examId') || '', 10)
    const sectionId = searchParams.get('sectionId') ? parseInt(searchParams.get('sectionId')!, 10) : undefined

    if (isNaN(examId)) {
      return NextResponse.json({ error: 'examId is required' }, { status: 400 })
    }

    // Role check: Teachers, Headmasters, Admins only
    if (user.role === 'student' || user.role === 'parent') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const [exam, schoolSettings] = await Promise.all([
      db.exam.findUnique({
        where: { id: examId },
        include: {
          class: true,
        },
      }),
      db.schoolSettings.findFirst(),
    ])

    if (!exam) {
      return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    }

    const assignments = await db.teacherAssignment.findMany({
      where: { classId: exam.classId },
      select: { subject: true },
      distinct: ['subjectId'],
    })
    let subjects = assignments.map((a) => a.subject)
    if (subjects.length === 0) {
      subjects = await db.subject.findMany({ orderBy: { name: 'asc' } })
    }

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
        include: { section: true },
        orderBy: [{ sectionId: 'asc' }, { rollNumber: 'asc' }],
      }),
      db.examMark.findMany({
        where: { examId },
      }),
    ])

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

    const totalStudents = rankedRoster.length
    const passedCount = rankedRoster.filter((r) => r.isPassing).length
    const passPercentage =
      totalStudents > 0 ? Math.round((passedCount / totalStudents) * 1000) / 10 : 0
    const highestMarks =
      rankedRoster.length > 0 ? Math.max(...rankedRoster.map((r) => r.totalObtainedMarks)) : 0

    // Initialize Landscape A4 PDF
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    })

    const schoolName = schoolSettings?.name || SCHOOL_NAME

    // Header styling
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.setTextColor(30, 41, 59)
    doc.text(schoolName.toUpperCase(), 148.5, 14, { align: 'center' })

    doc.setFontSize(11)
    doc.setTextColor(71, 85, 105)
    doc.text(
      `OFFICIAL CLASS GAZETTE — ${exam.name.toUpperCase()} (${exam.academicYear})`,
      148.5,
      20,
      { align: 'center' }
    )

    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(
      `Class: ${exam.class.name} | Total Candidates: ${totalStudents} | Passed: ${passedCount} | Pass Rate: ${passPercentage}% | Highest: ${highestMarks} | Generated: ${new Date().toLocaleDateString()}`,
      148.5,
      25,
      { align: 'center' }
    )

    // Construct table columns & data
    const tableHeaders = ['Pos', 'Roll', 'Student Name', 'Sec']
    for (const sub of subjects) {
      tableHeaders.push(sub.code || sub.name.slice(0, 7))
    }
    tableHeaders.push('Total', '%', 'Grade', 'Status')

    const tableRows = rankedRoster.map((r) => {
      const row = [
        getOrdinal(r.position),
        r.rollNumber,
        r.studentName,
        r.sectionName,
      ]

      for (const sub of subjects) {
        const sm = r.subjectMarks[sub.id]
        row.push(sm ? `${sm.obtained}` : '—')
      }

      row.push(
        `${r.totalObtainedMarks}/${r.totalMaxMarks}`,
        `${r.percentage}%`,
        r.grade,
        r.isPassing ? 'PASS' : 'FAIL'
      )
      return row
    })

    autoTable(doc, {
      startY: 28,
      head: [tableHeaders],
      body: tableRows,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        halign: 'center',
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        2: { halign: 'left', fontStyle: 'bold' }, // Student Name left-aligned
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const statusColIndex = tableHeaders.length - 1
          if (data.column.index === statusColIndex) {
            if (data.cell.raw === 'PASS') {
              data.cell.styles.textColor = [16, 185, 129] // Emerald
              data.cell.styles.fontStyle = 'bold'
            } else if (data.cell.raw === 'FAIL') {
              data.cell.styles.textColor = [225, 29, 72] // Rose
              data.cell.styles.fontStyle = 'bold'
            }
          }
        }
      },
      margin: { left: 10, right: 10, bottom: 25 },
    })

    // Signatures footer at page bottom
    const pageHeight = doc.internal.pageSize.getHeight()
    const finalY = pageHeight - 16

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)

    doc.line(20, finalY, 70, finalY)
    doc.text('Tabulator / Class Teacher', 45, finalY + 4, { align: 'center' })

    doc.line(125, finalY, 175, finalY)
    doc.text('Examination In-Charge', 150, finalY + 4, { align: 'center' })

    doc.line(225, finalY, 275, finalY)
    doc.text('Headmaster / Principal', 250, finalY + 4, { align: 'center' })

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'))
    const fileName = `Gazette_${exam.class.name}_${exam.name.replace(/\s+/g, '_')}.pdf`

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${fileName}"`,
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error generating gazette PDF:', err)
    return NextResponse.json({ error: 'Failed to generate gazette PDF' }, { status: 500 })
  }
}

