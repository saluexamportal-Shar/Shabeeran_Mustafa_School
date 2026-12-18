import { SCHOOL_ADDRESS, SCHOOL_NAME } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/permissions'
import { calculateGrade, computeClassRankings, getOrdinal } from '@/lib/results'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const examId = parseInt(searchParams.get('examId') || '', 10)
    const studentId = parseInt(searchParams.get('studentId') || '', 10)

    if (isNaN(examId) || isNaN(studentId)) {
      return NextResponse.json({ error: 'examId and studentId are required' }, { status: 400 })
    }

    const [exam, student, schoolSettings] = await Promise.all([
      db.exam.findUnique({
        where: { id: examId },
        include: { class: true },
      }),
      db.student.findUnique({
        where: { id: studentId },
        include: {
          class: true,
          section: true,
          family: true,
        },
      }),
      db.schoolSettings.findFirst(),
    ])

    if (!exam || !student) {
      return NextResponse.json({ error: 'Exam or Student not found' }, { status: 404 })
    }

    // Permission guard
    if (user.role === 'student' && user.studentId !== student.id) {
      return NextResponse.json({ error: 'Forbidden: You can only view your own result card' }, { status: 403 })
    }
    if (user.role === 'parent' && user.familyId !== student.familyId) {
      return NextResponse.json({ error: 'Forbidden: You can only view your own child\'s result card' }, { status: 403 })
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

    // Fetch all marks for this class & exam to accurately compute class position
    const [allClassStudents, allExamMarks] = await Promise.all([
      db.student.findMany({
        where: { classId: exam.classId, deletedAt: null, status: 'active' },
        include: { section: true },
      }),
      db.examMark.findMany({
        where: { examId },
      }),
    ])

    const marksByStudent = new Map<number, Map<number, { obtained: number; max: number; grade: string }>>()
    for (const m of allExamMarks) {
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

    const unranked = allClassStudents.map((s) => {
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

    const ranked = computeClassRankings(unranked)
    const targetRank = ranked.find((r) => r.studentId === student.id)

    // Build subject rows for this student
    const studentMarksMap = marksByStudent.get(student.id) || new Map()
    let grandTotalMax = 0
    let grandTotalObtained = 0

    const subjectRows = subjects.map((sub) => {
      const mark = studentMarksMap.get(sub.id)
      const maxMarks = mark?.max ?? 100
      const obtained = mark?.obtained ?? 0
      const passMarks = Math.ceil(maxMarks * 0.33)
      const { percentage, grade, isPassing } = calculateGrade(obtained, maxMarks)

      grandTotalMax += maxMarks
      grandTotalObtained += obtained

      return [
        sub.name,
        String(maxMarks),
        String(passMarks),
        String(obtained),
        `${percentage}%`,
        grade,
        isPassing ? 'Passed' : 'Failed',
      ]
    })

    const overall = calculateGrade(grandTotalObtained, Math.max(1, grandTotalMax))
    const positionStr = targetRank ? getOrdinal(targetRank.position) : '—'

    // Initialize Portrait A4 PDF
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    const schoolName = schoolSettings?.name || SCHOOL_NAME
    const schoolAddress = schoolSettings?.address || SCHOOL_ADDRESS

    // Header styling
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.setTextColor(30, 41, 59)
    doc.text(schoolName.toUpperCase(), 105, 18, { align: 'center' })

    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(100, 116, 139)
    doc.text(schoolAddress, 105, 23, { align: 'center' })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(79, 70, 229) // Indigo
    doc.text(`OFFICIAL STUDENT PROGRESS REPORT CARD`, 105, 30, { align: 'center' })

    doc.setFontSize(10)
    doc.setTextColor(71, 85, 105)
    doc.text(`${exam.name.toUpperCase()} (${exam.academicYear})`, 105, 35, { align: 'center' })

    // Student Info Box
    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(14, 40, 182, 28, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(71, 85, 105)

    doc.text('Student Name:', 18, 47)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(student.name, 45, 47)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Father Name:', 18, 54)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(student.fatherName || '—', 45, 54)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('B-Form / CNIC:', 18, 61)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(student.bFormOrCnic || '—', 45, 61)

    // Right side of info box
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Class & Section:', 115, 47)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(`${student.class.name} - ${student.section.name}`, 148, 47)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Roll Number:', 115, 54)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(student.rollNumber, 148, 54)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('GR / Reg No:', 115, 61)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(student.studentCode, 148, 61)

    // Marks Table
    autoTable(doc, {
      startY: 72,
      head: [['Subject Name', 'Max Marks', 'Pass Marks', 'Obtained', 'Percent', 'Grade', 'Remarks']],
      body: subjectRows,
      theme: 'grid',
      styles: {
        fontSize: 8.5,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        halign: 'center',
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 9,
      },
      columnStyles: {
        0: { halign: 'left', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          if (data.column.index === 6) {
            if (data.cell.raw === 'Passed') {
              data.cell.styles.textColor = [16, 185, 129] // Emerald
              data.cell.styles.fontStyle = 'bold'
            } else {
              data.cell.styles.textColor = [225, 29, 72] // Rose
              data.cell.styles.fontStyle = 'bold'
            }
          }
        }
      },
      margin: { left: 14, right: 14 },
    })

    // Summary Box
    const { lastAutoTable } = doc as jsPDF & { lastAutoTable: { finalY: number } }
    const tableEndY = lastAutoTable.finalY + 6
    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(14, tableEndY, 182, 34, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(71, 85, 105)

    doc.text('Total Maximum Marks:', 18, tableEndY + 9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(String(grandTotalMax), 65, tableEndY + 9)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Total Marks Obtained:', 18, tableEndY + 18)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(String(grandTotalObtained), 65, tableEndY + 18)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Overall Percentage:', 18, tableEndY + 27)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(`${overall.percentage}%`, 65, tableEndY + 27)

    // Right Column
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Overall Grade:', 115, tableEndY + 9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(overall.grade, 155, tableEndY + 9)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Position in Class:', 115, tableEndY + 18)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(79, 70, 229)
    doc.text(positionStr, 155, tableEndY + 18)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('Final Result Status:', 115, tableEndY + 27)
    doc.setFont('helvetica', 'bold')
    if (overall.isPassing) {
      doc.setTextColor(16, 185, 129)
      doc.text('PASSED / PROMOTED', 155, tableEndY + 27)
    } else {
      doc.setTextColor(225, 29, 72)
      doc.text('FAILED / DETRAINED', 155, tableEndY + 27)
    }

    // Signatures footer
    const sigY = tableEndY + 55
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(100, 116, 139)

    doc.line(20, sigY, 65, sigY)
    doc.text('Class Teacher Signature', 42.5, sigY + 5, { align: 'center' })

    doc.line(85, sigY, 130, sigY)
    doc.text('Examination In-Charge', 107.5, sigY + 5, { align: 'center' })

    doc.line(145, sigY, 190, sigY)
    doc.text('Headmaster Signature & Stamp', 167.5, sigY + 5, { align: 'center' })

    // Issue date
    doc.setFontSize(7.5)
    doc.text(`Report Generated On: ${new Date().toLocaleDateString()}`, 14, sigY + 18)

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'))
    const fileName = `ResultCard_${student.rollNumber}_${student.name.replace(/\s+/g, '_')}.pdf`

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${fileName}"`,
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error generating result card PDF:', err)
    return NextResponse.json({ error: 'Failed to generate result card PDF' }, { status: 500 })
  }
}

