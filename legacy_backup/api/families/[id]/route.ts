import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'
import { MONTHS } from '../../../lib/utils'

// GET /api/families/[id] - Get family details with students and fees
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params
        const familyId = parseInt(id)

        const family = await db.family.findUnique({
            where: { id: familyId },
            include: {
                students: {
                    where: { status: 'active' },
                    orderBy: [{ class: 'asc' }, { section: 'asc' }, { rollNumber: 'asc' }],
                },
                feeRecords: {
                    include: {
                        student: true,
                    },
                    orderBy: { paymentDate: 'desc' },
                    take: 50, // Last 50 fee records
                },
                _count: {
                    select: {
                        students: true,
                        feeRecords: true,
                    },
                },
            },
        })

        if (!family) {
            return NextResponse.json(
                { error: 'Family not found' },
                { status: 404 }
            )
        }

        // Calculate total fees collected for this family
        const totalCollected = family.feeRecords.reduce(
            (sum, record) => sum + Number(record.amount),
            0
        )

        // Calculate pending fees for all students in family
        const currentDate = new Date()
        const currentYear = currentDate.getFullYear()
        const currentMonth = currentDate.getMonth()
        
        let totalPending = 0
        for (const student of family.students) {
            const studentFees = family.feeRecords.filter(r => r.studentId === student.id)
            const paidMonths = new Set(
                studentFees.map((r) => `${r.feeMonth}-${r.feeYear}`)
            )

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

        return NextResponse.json({
            family,
            totalCollected,
            totalPending,
        })
    } catch (error) {
        console.error('Error fetching family details:', error)
        return NextResponse.json(
            { error: 'Failed to fetch family details' },
            { status: 500 }
        )
    }
}
