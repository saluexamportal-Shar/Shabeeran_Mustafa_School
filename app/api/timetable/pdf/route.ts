import { SCHOOL_ADDRESS, SCHOOL_NAME } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { DAYS_OF_WEEK } from '@/lib/timetable'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    const classIdParam = searchParams.get('classId')
    const sectionIdParam = searchParams.get('sectionId')
    const staffIdParam = searchParams.get('staffId')
    let academicYear = searchParams.get('academicYear')

    const settings = await db.schoolSettings.findFirst()
    if (!academicYear) {
      academicYear = settings?.academicYear || '2026-27'
    }

    // Role-based access validation
    let targetStaffId: number | undefined
    let targetSectionId: number | undefined

    if (user.role === 'teacher') {
      if (staffIdParam) {
        if (parseInt(staffIdParam) !== user.staffId) {
          return NextResponse.json({ error: 'Teachers can only print their own timetable' }, { status: 403 })
        }
        targetStaffId = user.staffId
      } else if (!sectionIdParam && !classIdParam) {
        targetStaffId = user.staffId ?? undefined
      }
    } else if (user.role === 'student') {
      const student = await db.student.findFirst({
        where: user.studentId
          ? { id: user.studentId, deletedAt: null }
          : { user: { id: parseInt(user.id, 10) }, deletedAt: null },
      })
      if (!student) {
        return NextResponse.json({ error: 'Student not found' }, { status: 404 })
      }
      targetSectionId = student.sectionId
    } else if (user.role === 'parent') {
      if (!user.familyId) {
        return NextResponse.json({ error: 'Family not linked' }, { status: 404 })
      }
      if (sectionIdParam) {
        const hasChild = await db.student.findFirst({
          where: { familyId: user.familyId, sectionId: parseInt(sectionIdParam), deletedAt: null },
        })
        if (!hasChild) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
        targetSectionId = parseInt(sectionIdParam)
      }
    } else {
      if (staffIdParam) targetStaffId = parseInt(staffIdParam)
      if (sectionIdParam) targetSectionId = parseInt(sectionIdParam)
    }

    if (!targetStaffId && !targetSectionId) {
      return NextResponse.json({ error: 'Specify either sectionId or staffId' }, { status: 400 })
    }

    // Fetch entity info
    let title = ''
    let subtitle = ''
    let filename = 'timetable.pdf'

    if (targetStaffId) {
      const staff = await db.staff.findUnique({
        where: { id: targetStaffId },
      })
      if (!staff) {
        return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
      }
      title = `Teacher Timetable: ${staff.name} (${staff.designation || 'Faculty'})`
      subtitle = `Staff Code: ${staff.staffCode} | Academic Session: ${academicYear}`
      filename = `Timetable_${staff.staffCode}_${academicYear}.pdf`
    } else if (targetSectionId) {
      const section = await db.section.findUnique({
        where: { id: targetSectionId },
        include: {
          class: true,
          classTeacher: true,
        },
      })
      if (!section) {
        return NextResponse.json({ error: 'Section not found' }, { status: 404 })
      }
      title = `Class Timetable: Class ${section.class.name} — Section ${section.name}`
      subtitle = `Class Teacher: ${section.classTeacher ? section.classTeacher.name : 'Unassigned'} | Academic Session: ${academicYear}`
      filename = `Timetable_Class_${section.class.name}_Sec_${section.name}.pdf`
    }

    // Fetch slots
    const slots = await db.timetableSlot.findMany({
      where: {
        academicYear,
        ...(targetStaffId ? { staffId: targetStaffId } : {}),
        ...(targetSectionId ? { sectionId: targetSectionId } : {}),
      },
      include: {
        class: true,
        section: true,
        subject: true,
        staff: true,
      },
    })

    // Build slot lookup: key = `${dayOfWeek}-${period}`
    const slotMap = new Map<string, typeof slots[0]>()
    slots.forEach((s) => {
      slotMap.set(`${s.dayOfWeek}-${s.period}`, s)
    })

    // Create landscape A4 PDF document
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    })

    const schoolName = settings?.name || SCHOOL_NAME
    const schoolAddress = settings?.address || SCHOOL_ADDRESS

    // Header styling
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.setTextColor(30, 41, 59) // slate-800
    doc.text(schoolName, 148.5, 14, { align: 'center' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(100, 116, 139) // slate-500
    doc.text(schoolAddress, 148.5, 19, { align: 'center' })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(49, 46, 129) // indigo-900
    doc.text(title, 148.5, 26, { align: 'center' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(71, 85, 105) // slate-600
    doc.text(subtitle, 148.5, 31, { align: 'center' })

    // Build Table Columns:
    // Day | P1 | P2 | P3 | P4 | RECESS | P5 | P6 | P7 | P8
    const head = [
      [
        'Day',
        'P1\n08:00-08:45',
        'P2\n08:45-09:30',
        'P3\n09:30-10:15',
        'P4\n10:15-11:00',
        'RECESS\n11:00-11:30',
        'P5\n11:30-12:10',
        'P6\n12:10-12:50',
        'P7\n12:50-13:30',
        'P8\n13:30-14:10',
      ],
    ]

    const body: string[][] = []

    DAYS_OF_WEEK.forEach((day) => {
      const row: string[] = [day.name]

      // Periods 1 to 4
      for (let p = 1; p <= 4; p++) {
        const slot = slotMap.get(`${day.day}-${p}`)
        if (slot) {
          if (targetStaffId) {
            row.push(`${slot.class.name}-${slot.section.name}\n${slot.subject.name}`)
          } else {
            row.push(`${slot.subject.name}\n(${slot.staff.name})`)
          }
        } else {
          row.push('—')
        }
      }

      // Recess
      row.push('BREAK')

      // Periods 5 to 8
      for (let p = 5; p <= 8; p++) {
        const slot = slotMap.get(`${day.day}-${p}`)
        if (slot) {
          if (targetStaffId) {
            row.push(`${slot.class.name}-${slot.section.name}\n${slot.subject.name}`)
          } else {
            row.push(`${slot.subject.name}\n(${slot.staff.name})`)
          }
        } else {
          row.push('—')
        }
      }

      body.push(row)
    })

    autoTable(doc, {
      startY: 36,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 8,
        halign: 'center',
        valign: 'middle',
        cellPadding: 2.5,
        lineWidth: 0.2,
        lineColor: [203, 213, 225], // slate-300
      },
      headStyles: {
        fillColor: [30, 41, 59], // slate-800
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        0: { halign: 'left', fontStyle: 'bold', cellWidth: 24, fillColor: [248, 250, 252] },
        5: { fillColor: [241, 245, 249], textColor: [100, 116, 139], fontStyle: 'bold', cellWidth: 20 },
      },
      alternateRowStyles: {
        fillColor: [255, 255, 255],
      },
    })

    // Signatures / footer
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 160

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184) // slate-400
    doc.text(
      `Printed on: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} • ${schoolName} Portal`,
      14,
      Math.min(finalY + 15, 195)
    )

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text('__________________________________', 220, Math.min(finalY + 14, 194))
    doc.text('Headmaster / In-Charge Signature', 222, Math.min(finalY + 19, 199))

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'))

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${filename}"`,
        'Cache-Control': 'no-cache',
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error generating timetable PDF:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
