import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'
import { MONTHS } from '../../../lib/utils'

export async function GET(request: NextRequest) {
    try {
        // Get all active students
        const students = await db.student.findMany({
            where: { status: 'active' },
            include: {
                feeRecords: true,
            },
        })

        const currentDate = new Date()
        const currentYear = currentDate.getFullYear()
        const currentMonth = currentDate.getMonth()

        let totalPending = 0

        // Calculate pending fees for each student
        for (const student of students) {
            const paidMonths = new Set(
                student.feeRecords.map((r) => `${r.feeMonth}-${r.feeYear}`)
            )

            // Check last 12 months for pending fees
            let pendingMonths = 0
            for (let i = 0; i < 12; i++) {
                const monthIndex = (currentMonth - i + 12) % 12
                const year = currentMonth - i < 0 ? currentYear - 1 : currentYear
                const monthName = MONTHS[monthIndex]
                const key = `${monthName}-${year}`

                if (!paidMonths.has(key)) {
                    pendingMonths++
                }
            }

            totalPending += pendingMonths * Number(student.monthlyFee)
        }

        return NextResponse.json({ pendingFees: totalPending })
    } catch (error) {
        console.error('Error calculating pending fees:', error)
        return NextResponse.json(
            { error: 'Failed to calculate pending fees' },
            { status: 500 }
        )
    }
}
