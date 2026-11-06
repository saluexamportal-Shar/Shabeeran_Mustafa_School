import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'
import { renderToBuffer } from '@react-pdf/renderer'
import { createInvoicePDF } from '../../../lib/pdf-invoice'

// GET /api/fees/invoice?familyId=123 - Generate PDF invoice for a family
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const familyId = searchParams.get('familyId')

        if (!familyId) {
            return NextResponse.json(
                { error: 'Family ID is required' },
                { status: 400 }
            )
        }

        // Fetch family with students
        const family = await db.family.findUnique({
            where: { id: parseInt(familyId) },
            include: {
                students: {
                    where: { status: 'active' },
                    orderBy: [{ class: 'asc' }, { section: 'asc' }],
                },
            },
        })

        if (!family) {
            return NextResponse.json(
                { error: 'Family not found' },
                { status: 404 }
            )
        }

        // Fetch paid fee records (last 10)
        const feeRecords = await db.feeRecord.findMany({
            where: { familyId: parseInt(familyId) },
            include: {
                student: true,
            },
            orderBy: { paymentDate: 'desc' },
            take: 10,
        })

        // Calculate pending fees for all students
        const currentDate = new Date()
        const currentYear = currentDate.getFullYear()
        const currentMonth = currentDate.getMonth()
        const { MONTHS } = await import('../../../lib/utils')

        const pendingFees: any[] = []
        for (const student of family.students) {
            const studentFees = await db.feeRecord.findMany({
                where: { studentId: student.id },
            })
            const paidMonths = new Set(
                studentFees.map((r) => `${r.feeMonth}-${r.feeYear}`)
            )

            // Check last 12 months
            for (let i = 0; i < 12; i++) {
                const monthIndex = (currentMonth - i + 12) % 12
                const year = currentMonth - i < 0 ? currentYear - 1 : currentYear
                const monthName = MONTHS[monthIndex]
                const key = `${monthName}-${year}`

                if (!paidMonths.has(key)) {
                    pendingFees.push({
                        studentName: student.name,
                        class: student.class,
                        section: student.section,
                        month: monthName,
                        year: year,
                        amount: Number(student.monthlyFee),
                    })
                }
            }
        }

        // Example extra fees (you can make this dynamic)
        const extraFees = [
            { name: 'Exam Fee', amount: 500, description: 'Annual examination fee' },
            { name: 'Result Card Fee', amount: 200, description: 'Result card printing fee' },
        ]

        // Generate PDF
        const pdfDoc = createInvoicePDF(family, feeRecords, pendingFees, extraFees)

        const pdfBuffer = await renderToBuffer(pdfDoc)

        // Return PDF as response
        return new NextResponse(pdfBuffer as any, {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="fee-invoice-${family.familyCode}-${new Date().toISOString().split('T')[0]}.pdf"`,
            },
        })
    } catch (error) {
        console.error('Error generating invoice:', error)
        return NextResponse.json(
            { error: 'Failed to generate invoice' },
            { status: 500 }
        )
    }
}
