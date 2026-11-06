import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { computeFeeValues } from '@/lib/fees'
import { resolveFeeFamilyScope } from '@/lib/fee-access'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    const familyScope = await resolveFeeFamilyScope(user)
    if (familyScope.kind === 'denied') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (familyScope.kind === 'unlinked') {
      return NextResponse.json({ error: 'No linked family or student record' }, { status: 404 })
    }

    const familyIdParam = searchParams.get('familyId')
    const monthParam = searchParams.get('month')
    let academicYear = searchParams.get('academicYear')

    const settings = await db.schoolSettings.findFirst()
    if (!academicYear) {
      academicYear = settings?.academicYear || '2026-27'
    }

    let targetFamilyId =
      familyScope.kind === 'family' || familyScope.kind === 'student'
        ? familyScope.familyId
        : undefined
    if (familyScope.kind === 'all' && familyIdParam) {
      targetFamilyId = parseInt(familyIdParam, 10)
      if (!Number.isInteger(targetFamilyId) || targetFamilyId < 1) {
        return NextResponse.json({ error: 'Invalid familyId' }, { status: 400 })
      }
    }

    if (!targetFamilyId) {
      return NextResponse.json({ error: 'familyId is required' }, { status: 400 })
    }

    const monthNum = monthParam ? parseInt(monthParam) : new Date().getMonth() + 1

    // Fetch family and all students with their fee records for this month
    const family = await db.family.findUnique({
      where: { id: targetFamilyId },
      include: {
        students: {
          where: {
            deletedAt: null,
            ...(familyScope.kind === 'student' ? { id: familyScope.studentId } : {}),
          },
          include: {
            class: true,
            section: true,
            studentFeeRecords: {
              where: {
                academicYear,
                month: monthNum,
              },
            },
          },
        },
      },
    })

    if (!family) {
      return NextResponse.json({ error: 'Family not found' }, { status: 404 })
    }

    const monthNames = [
      '', 'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ]

    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    })

    // Landscape A4 = 297mm width x 210mm height
    // We create 3 columns: Bank Copy (x: 10-95), School Copy (x: 105-190), Student Copy (x: 200-285)
    const copyTitles = ['BANK COPY', 'SCHOOL COPY', 'STUDENT / PARENT COPY']
    const colWidth = 88
    const colGap = 7
    const leftMargin = 10

    const schoolName = settings?.name || 'Shabeeran Mustafa School Bhudal Abad'
    const schoolAddress = settings?.address || 'Bhudal Abad, Sindh'
    const challanMonth = `${monthNames[monthNum]} ${academicYear}`

    // Calculate total family fees
    let totalFamilyDue = 0
    let totalFamilyPaid = 0
    let totalFamilyBalance = 0

    const studentRows: {
      name: string
      classSection: string
      roll: string
      fee: number
      discount: number
      dues: number
      net: number
    }[] = []

    family.students.forEach((student) => {
      const feeRec = student.studentFeeRecords[0]
      if (feeRec) {
        const { totalDue, balance } = computeFeeValues(feeRec)
        totalFamilyDue += totalDue
        totalFamilyPaid += Number(feeRec.paid)
        totalFamilyBalance += balance

        studentRows.push({
          name: student.name,
          classSection: `${student.class.name}-${student.section.name}`,
          roll: student.rollNumber,
          fee: Number(feeRec.monthlyFee),
          discount: Number(feeRec.discount),
          dues: Number(feeRec.previousDues) + Number(feeRec.fine),
          net: totalDue,
        })
      }
    })

    // Render 3 slips
    for (let c = 0; c < 3; c++) {
      const startX = leftMargin + c * (colWidth + colGap)

      // Outer border box for the slip
      doc.setDrawColor(148, 163, 184) // slate-400
      doc.setLineWidth(0.3)
      doc.rect(startX, 8, colWidth, 194)

      // Cut guide dashed line between copies
      if (c > 0) {
        doc.setLineDashPattern([2, 2], 0)
        doc.line(startX - (colGap / 2), 5, startX - (colGap / 2), 205)
        doc.setLineDashPattern([], 0)
      }

      // Slip Header
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(30, 41, 59)
      doc.text(schoolName, startX + colWidth / 2, 14, { align: 'center', maxWidth: colWidth - 6 })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(100, 116, 139)
      doc.text(schoolAddress, startX + colWidth / 2, 18, { align: 'center' })

      // Copy badge
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      doc.setTextColor(79, 70, 229) // indigo-600
      doc.text(`— ${copyTitles[c]} —`, startX + colWidth / 2, 23, { align: 'center' })

      // Meta grid
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(51, 65, 85)
      doc.text(`Challan Month: ${challanMonth}`, startX + 4, 29)
      doc.text(`Family Code: ${family.familyCode}`, startX + 4, 33)
      doc.text(`Guardian: ${family.parentName}`, startX + 4, 37)
      doc.text(`Phone: ${family.whatsAppNumber || '—'}`, startX + 4, 41)

      doc.text(`Issue Date: ${new Date().toLocaleDateString('en-GB')}`, startX + colWidth - 4, 29, { align: 'right' })
      doc.text(`Due Date: 10th of month`, startX + colWidth - 4, 33, { align: 'right' })

      // Table of children fees
      autoTable(doc, {
        startY: 44,
        margin: { left: startX + 2 },
        tableWidth: colWidth - 4,
        head: [['Child / Class', 'Fee', 'Disc', 'Dues', 'Total']],
        body: studentRows.map((r) => [
          `${r.name}\n${r.classSection} (R#${r.roll})`,
          `Rs.${r.fee}`,
          r.discount > 0 ? `-${r.discount}` : '0',
          `+${r.dues}`,
          `Rs.${r.net}`,
        ]),
        styles: {
          fontSize: 6,
          cellPadding: 1.5,
          halign: 'center',
          valign: 'middle',
          lineWidth: 0.1,
          lineColor: [203, 213, 225],
        },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 6,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { halign: 'left', cellWidth: 32 },
          4: { fontStyle: 'bold' },
        },
      })

      const tableEnd = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110

      // Total Net Payable Box
      doc.setFillColor(238, 242, 255) // indigo-50
      doc.setDrawColor(199, 210, 254) // indigo-200
      doc.rect(startX + 4, tableEnd + 4, colWidth - 8, 14, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.setTextColor(49, 46, 129)
      doc.text('NET PAYABLE AMOUNT:', startX + 7, tableEnd + 11)
      doc.setFontSize(10)
      doc.text(`Rs. ${totalFamilyBalance.toLocaleString()}/-`, startX + colWidth - 7, tableEnd + 12, { align: 'right' })

      // Bank Instructions
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(5.5)
      doc.setTextColor(100, 116, 139)
      doc.text('Payment accepted via Cash at School Counter / Allied Bank / HBL.', startX + 4, tableEnd + 23)
      doc.text('Late fee surcharge of Rs. 100/- applies after due date.', startX + 4, tableEnd + 26)

      // Signature lines
      doc.line(startX + 6, 192, startX + 32, 192)
      doc.text('Cashier / Bank Stamp', startX + 7, 196)

      doc.line(startX + colWidth - 32, 192, startX + colWidth - 6, 192)
      doc.text('Depositor Signature', startX + colWidth - 31, 196)
    }

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'))

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Challan_${family.familyCode}_M${monthNum}.pdf"`,
        'Cache-Control': 'no-cache',
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error generating fee challan PDF:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
