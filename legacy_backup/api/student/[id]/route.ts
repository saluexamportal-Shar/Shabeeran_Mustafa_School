import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../../lib/db'
import { MONTHS } from '../../../../lib/utils'

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params
        const studentId = parseInt(id)

        // Get all fee records for student
        const feeRecords = await db.feeRecord.findMany({
            where: { studentId },
            orderBy: { paymentDate: 'desc' },
        })

        // Get student info
        const student = await db.student.findUnique({
            where: { id: studentId },
            include: { family: true },
        })

        if (!student) {
            return NextResponse.json(
                { error: 'Student not found' },
                { status: 404 }
            )
        }

        // Calculate pending months
        const currentDate = new Date()
        const currentYear = currentDate.getFullYear()
        const currentMonth = currentDate.getMonth()

        const paidMonths = new Set(
            feeRecords.map((record) => `${record.feeMonth}-${record.feeYear}`)
        )

        const pendingMonths = []

        // Check last 12 months
        for (let i = 0; i < 12; i++) {
            const monthIndex = (currentMonth - i + 12) % 12
            const year = currentMonth - i < 0 ? currentYear - 1 : currentYear
            const monthName = MONTHS[monthIndex]
            const key = `${monthName}-${year}`

            if (!paidMonths.has(key)) {
                pendingMonths.push({ month: monthName, year })
            }
        }

        return NextResponse.json({
            student,
            feeRecords,
            pendingMonths,
            totalPaid: feeRecords.reduce((sum, r) => sum + Number(r.amount), 0),
            pendingAmount: pendingMonths.length * Number(student.monthlyFee),
        })
    } catch (error) {
        console.error('Error fetching student fee history:', error)
        return NextResponse.json(
            { error: 'Failed to fetch fee history' },
            { status: 500 }
        )
    }
}
