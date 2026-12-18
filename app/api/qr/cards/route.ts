import { SCHOOL_ABBREVIATION, SCHOOL_ADDRESS, SCHOOL_NAME } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canManageStudents } from '@/lib/permissions'
import { db } from '@/lib/db'
import { generateQrDataUrl } from '@/lib/qr'
import { jsPDF } from 'jspdf'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const sp = req.nextUrl.searchParams
    const type = sp.get('type') || 'student' // 'student' | 'staff'
    const classId = sp.get('classId')
    const sectionId = sp.get('sectionId')
    const studentId = sp.get('studentId')
    const staffId = sp.get('staffId')

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    // A4 dimensions: 210mm x 297mm
    // Card dimensions: 86mm x 54mm (CR-80 standard ID card)
    // 2 columns x 4 rows = 8 cards per page
    const cardWidth = 86
    const cardHeight = 54
    const marginX = 14
    const marginY = 12
    const gapX = 10
    const gapY = 8

    if (type === 'student') {
      const where: Record<string, unknown> = { deletedAt: null }
      if (studentId) {
        where.id = parseInt(studentId)
      } else {
        if (classId) where.classId = parseInt(classId)
        if (sectionId) where.sectionId = parseInt(sectionId)
      }

      const students = await db.student.findMany({
        where,
        include: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          family: { select: { parentName: true, whatsAppNumber: true } },
        },
        orderBy: [{ classId: 'asc' }, { sectionId: 'asc' }, { rollNumber: 'asc' }],
      })

      if (students.length === 0) {
        return NextResponse.json({ error: 'No students found matching criteria' }, { status: 404 })
      }

      for (let i = 0; i < students.length; i++) {
        const student = students[i]
        const slotOnPage = i % 8

        if (i > 0 && slotOnPage === 0) {
          doc.addPage()
        }

        const col = slotOnPage % 2
        const row = Math.floor(slotOnPage / 2)
        const x = marginX + col * (cardWidth + gapX)
        const y = marginY + row * (cardHeight + gapY)

        // Draw Card Outer Frame
        doc.setDrawColor(203, 213, 225) // Slate-300
        doc.setFillColor(255, 255, 255)
        doc.roundedRect(x, y, cardWidth, cardHeight, 3, 3, 'FD')

        // Top Header Banner
        doc.setFillColor(30, 41, 59) // Slate-800
        doc.roundedRect(x, y, cardWidth, 12, 3, 3, 'F')
        doc.rect(x, y + 9, cardWidth, 3, 'F') // fill rounded corners bottom

        doc.setTextColor(255, 255, 255)
        doc.setFontSize(8)
        doc.setFont('helvetica', 'bold')
        doc.text(SCHOOL_NAME.toUpperCase(), x + cardWidth / 2, y + 4.5, { align: 'center' })
        doc.setFontSize(5.5)
        doc.setFont('helvetica', 'normal')
        doc.text(`${SCHOOL_ADDRESS} • Student Identity Card`, x + cardWidth / 2, y + 8.5, {
          align: 'center',
        })

        // Generate QR code for student.qrToken
        const qrDataUrl = await generateQrDataUrl(student.qrToken, { width: 120, margin: 0 })
        // Place QR code on the right side
        const qrSize = 22
        const qrX = x + cardWidth - qrSize - 4
        const qrY = y + 16
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize)

        // Student Info on the left side
        doc.setTextColor(15, 23, 42)
        doc.setFontSize(9)
        doc.setFont('helvetica', 'bold')
        const truncatedName =
          student.name.length > 20 ? student.name.substring(0, 18) + '...' : student.name
        doc.text(truncatedName, x + 4, y + 18)

        doc.setFontSize(6.5)
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(71, 85, 105)

        const father = student.fatherName || '—'
        const truncatedFather = father.length > 22 ? father.substring(0, 20) + '...' : father
        doc.text(`Father: ${truncatedFather}`, x + 4, y + 23)

        // Class & Section Badge
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(29, 78, 216) // Blue 700
        doc.text(`Class: ${student.class.name} - ${student.section.name}`, x + 4, y + 28)

        // Roll Number & Student Code
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(71, 85, 105)
        doc.text(`Roll No: ${student.rollNumber}`, x + 4, y + 33)
        doc.text(`ID: ${student.studentCode}`, x + 4, y + 38)

        // Bottom Footer strip
        doc.setDrawColor(241, 245, 249)
        doc.line(x + 2, y + cardHeight - 8, x + cardWidth - 2, y + cardHeight - 8)

        doc.setFontSize(5)
        doc.setTextColor(148, 163, 184)
        doc.text(`Issued: ${new Date().getFullYear()} • Auth Scanner Only`, x + 4, y + cardHeight - 3.5)
        if (student.family.whatsAppNumber) {
          doc.text(`Emerg: ${student.family.whatsAppNumber}`, x + cardWidth - 4, y + cardHeight - 3.5, {
            align: 'right',
          })
        }
      }
    } else {
      // Staff Cards
      const where: Record<string, unknown> = { deletedAt: null, status: 'active' }
      if (staffId) where.id = parseInt(staffId)

      const staffList = await db.staff.findMany({
        where,
        orderBy: { name: 'asc' },
      })

      if (staffList.length === 0) {
        return NextResponse.json({ error: 'No staff found matching criteria' }, { status: 404 })
      }

      for (let i = 0; i < staffList.length; i++) {
        const staff = staffList[i]
        const slotOnPage = i % 8

        if (i > 0 && slotOnPage === 0) {
          doc.addPage()
        }

        const col = slotOnPage % 2
        const row = Math.floor(slotOnPage / 2)
        const x = marginX + col * (cardWidth + gapX)
        const y = marginY + row * (cardHeight + gapY)

        // Draw Card Outer Frame
        doc.setDrawColor(203, 213, 225)
        doc.setFillColor(255, 255, 255)
        doc.roundedRect(x, y, cardWidth, cardHeight, 3, 3, 'FD')

        // Top Header Banner (Burgundy / Dark Teal for Staff)
        doc.setFillColor(15, 76, 92) // Deep Teal
        doc.roundedRect(x, y, cardWidth, 12, 3, 3, 'F')
        doc.rect(x, y + 9, cardWidth, 3, 'F')

        doc.setTextColor(255, 255, 255)
        doc.setFontSize(8)
        doc.setFont('helvetica', 'bold')
        doc.text(SCHOOL_NAME.toUpperCase(), x + cardWidth / 2, y + 4.5, { align: 'center' })
        doc.setFontSize(5.5)
        doc.setFont('helvetica', 'normal')
        doc.text('Faculty & Staff Official Identity Card', x + cardWidth / 2, y + 8.5, {
          align: 'center',
        })

        // Generate QR code for staff.qrToken
        const qrDataUrl = await generateQrDataUrl(staff.qrToken, { width: 120, margin: 0 })
        const qrSize = 22
        const qrX = x + cardWidth - qrSize - 4
        const qrY = y + 16
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize)

        // Staff Info
        doc.setTextColor(15, 23, 42)
        doc.setFontSize(9)
        doc.setFont('helvetica', 'bold')
        doc.text(staff.name.length > 20 ? staff.name.substring(0, 18) + '...' : staff.name, x + 4, y + 18)

        doc.setFontSize(6.5)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(15, 76, 92)
        doc.text(staff.designation || 'Teacher', x + 4, y + 23)

        doc.setFont('helvetica', 'normal')
        doc.setTextColor(71, 85, 105)
        doc.text(`Staff Code: ${staff.staffCode}`, x + 4, y + 28)
        doc.text(`Phone: ${staff.phone}`, x + 4, y + 33)
        if (staff.qualification) {
          doc.text(`Qual: ${staff.qualification}`, x + 4, y + 38)
        }

        // Bottom Footer
        doc.setDrawColor(241, 245, 249)
        doc.line(x + 2, y + cardHeight - 8, x + cardWidth - 2, y + cardHeight - 8)

        doc.setFontSize(5)
        doc.setTextColor(148, 163, 184)
        doc.text(`Staff Attendance & Identification Token`, x + 4, y + cardHeight - 3.5)
        doc.text(`${SCHOOL_ABBREVIATION}-ADMIN`, x + cardWidth - 4, y + cardHeight - 3.5, { align: 'right' })
      }
    }

    const pdfOutput = doc.output('arraybuffer')

    return new Response(Buffer.from(pdfOutput), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="id_cards_${type}_batch.pdf"`,
      },
    })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error generating ID card PDF:', e)
    return NextResponse.json({ error: 'Failed to generate ID cards PDF' }, { status: 500 })
  }
}
