import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'
import { generateReceiptNumber, getAcademicYear } from '../../../lib/utils'

// POST /api/fees/family - Create fee records for multiple students in a family
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const {
            familyId,
            studentIds, // Array of student IDs
            amount, // Total amount or amount per student
            paymentDate,
            paymentMode,
            feeMonth,
            feeYear,
            notes,
            isTotalAmount, // If true, amount is total; if false, amount per student
        } = body

        // Get all students in the family
        const students = await db.student.findMany({
            where: {
                id: { in: studentIds.map((id: string) => parseInt(id)) },
                familyId: parseInt(familyId),
                status: 'active',
            },
        })

        if (students.length === 0) {
            return NextResponse.json(
                { error: 'No valid students found for this family' },
                { status: 400 }
            )
        }

        // Get existing receipt numbers
        const existingReceipts = await db.feeRecord.findMany({
            select: { receiptNumber: true },
        })

        const academicYear = getAcademicYear(new Date(paymentDate))
        const feeRecords = []

        // Calculate amount per student
        const amountPerStudent = isTotalAmount
            ? parseFloat(amount) / students.length
            : parseFloat(amount)

        // Create fee record for each student
        for (const student of students) {
            const receiptNumber = generateReceiptNumber(
                existingReceipts.map((r) => r.receiptNumber)
            )
            existingReceipts.push({ receiptNumber })

            const feeRecord = await db.feeRecord.create({
                data: {
                    receiptNumber,
                    studentId: student.id,
                    familyId: parseInt(familyId),
                    amount: amountPerStudent,
                    paymentDate: new Date(paymentDate),
                    paymentMode,
                    feeMonth,
                    feeYear: parseInt(feeYear),
                    academicYear,
                    feeType: 'Monthly Fee',
                    notes,
                },
                include: {
                    student: true,
                    family: true,
                },
            })

            feeRecords.push(feeRecord)
        }

        return NextResponse.json({
            message: `Fee payment recorded for ${feeRecords.length} student(s)`,
            feeRecords,
            totalAmount: amountPerStudent * students.length,
        }, { status: 201 })
    } catch (error) {
        console.error('Error creating family fee records:', error)
        return NextResponse.json(
            { error: 'Failed to create fee records' },
            { status: 500 }
        )
    }
}
