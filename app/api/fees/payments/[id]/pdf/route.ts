import { SCHOOL_ADDRESS, SCHOOL_NAME } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { resolveFeeFamilyScope } from '@/lib/fee-access'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    const paymentId = parseInt(id)

    if (isNaN(paymentId)) {
      return NextResponse.json({ error: 'Invalid payment ID' }, { status: 400 })
    }

    const familyScope = await resolveFeeFamilyScope(user)
    if (familyScope.kind === 'denied') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (familyScope.kind === 'unlinked') {
      return NextResponse.json({ error: 'No linked family or student record' }, { status: 404 })
    }

    const settings = await db.schoolSettings.findFirst()

    const payment = await db.payment.findUnique({
      where: { id: paymentId },
      include: {
        family: true,
        paymentAllocations: {
          include: {
            student: {
              include: { class: true, section: true },
            },
            studentFeeRecord: true,
          },
        },
      },
    })

    if (!payment) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 })
    }

    if (
      (familyScope.kind === 'family' || familyScope.kind === 'student') &&
      familyScope.familyId !== payment.familyId
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const allocations = familyScope.kind === 'student'
      ? payment.paymentAllocations.filter((allocation) => allocation.studentId === familyScope.studentId)
      : payment.paymentAllocations
    if (familyScope.kind === 'student' && allocations.length === 0) {
      return NextResponse.json({ error: 'Payment is not allocated to this student' }, { status: 403 })
    }
    const receiptAmount = familyScope.kind === 'student'
      ? allocations.reduce((total, allocation) => total + Number(allocation.amount), 0)
      : Number(payment.amount)

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a5', // Elegant A5 receipt format
    })

    const schoolName = settings?.name || SCHOOL_NAME
    const schoolAddress = settings?.address || SCHOOL_ADDRESS

    // Header
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(30, 41, 59)
    doc.text(schoolName, 74, 14, { align: 'center', maxWidth: 120 })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(schoolAddress, 74, 19, { align: 'center' })

    // Receipt Badge
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(79, 70, 229)
    doc.text('OFFICIAL FEE PAYMENT RECEIPT', 74, 26, { align: 'center' })

    // Reversal watermark if reversed
    if (payment.reversedAt) {
      doc.setFontSize(28)
      doc.setTextColor(244, 63, 94) // rose-500
      doc.text('CANCELLED / REVERSED', 74, 80, { align: 'center', angle: 30 })
    }

    // Meta box
    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(10, 31, 128, 22, 2, 2, 'FD')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(71, 85, 105)
    doc.text(`Receipt No: ${payment.receiptNumber}`, 14, 37)
    doc.text(`Payment Date: ${new Date(payment.paymentDate).toLocaleDateString('en-GB')}`, 14, 43)
    doc.text(`Payment Mode: ${payment.paymentMode}`, 14, 49)

    doc.text(`Family Code: ${payment.family.familyCode}`, 80, 37)
    doc.text(`Guardian: ${payment.family.parentName}`, 80, 43)
    doc.text(`Phone: ${payment.family.whatsAppNumber || '—'}`, 80, 49)

    const monthNames = [
      '', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ]

    // Table of allocations
    const head = [['Student Name', 'Class/Roll', 'Fee Month', 'Allocated']]
    const body = allocations.map((a) => [
      a.student.name,
      `${a.student.class.name}-${a.student.section.name} (R#${a.student.rollNumber})`,
      `${monthNames[a.studentFeeRecord.month]} ${a.studentFeeRecord.academicYear}`,
      `Rs. ${Number(a.amount).toLocaleString()}/-`,
    ])

    autoTable(doc, {
      startY: 56,
      head,
      body,
      margin: { left: 10, right: 10 },
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        valign: 'middle',
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        3: { halign: 'right', fontStyle: 'bold' },
      },
    })

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110

    // Amount Total Box
    doc.setFillColor(238, 242, 255)
    doc.setDrawColor(199, 210, 254)
    doc.roundedRect(10, finalY + 4, 128, 12, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(49, 46, 129)
    doc.text('TOTAL AMOUNT RECEIVED:', 14, finalY + 11.5)
    doc.setFontSize(11)
    doc.text(`Rs. ${receiptAmount.toLocaleString()}/-`, 134, finalY + 11.5, { align: 'right' })

    // Signatures
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(`Issued on: ${new Date(payment.createdAt).toLocaleDateString('en-GB')}`, 10, 195)

    doc.line(95, 192, 138, 192)
    doc.text('Cashier / Accountant Stamp', 98, 196)

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'))

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Receipt_${payment.receiptNumber}.pdf"`,
        'Cache-Control': 'no-cache',
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error generating receipt PDF:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
