import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'
import { calculateGrade } from '../../../lib/utils'

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { academicYear, term, classValue, marksData } = body

        // marksData is an array of { studentId, marks: { subject: marks } }
        const records = []

        for (const studentData of marksData) {
            const { studentId, marks } = studentData

            for (const [subject, marksValue] of Object.entries(marks)) {
                const { maxMarks, obtainedMarks } = marksValue as any
                const grade = calculateGrade(obtainedMarks, maxMarks)

                // Upsert: update if exists, create if not
                const record = await db.marksRecord.upsert({
                    where: {
                        studentId_academicYear_term_subject: {
                            studentId: parseInt(studentId),
                            academicYear,
                            term,
                            subject,
                        },
                    },
                    update: {
                        maxMarks: parseInt(maxMarks),
                        obtainedMarks: parseInt(obtainedMarks),
                        grade,
                    },
                    create: {
                        studentId: parseInt(studentId),
                        academicYear,
                        term,
                        class: classValue,
                        subject,
                        maxMarks: parseInt(maxMarks),
                        obtainedMarks: parseInt(obtainedMarks),
                        grade,
                    },
                })

                records.push(record)
            }
        }

        return NextResponse.json({
            message: 'Marks saved successfully',
            count: records.length,
        })
    } catch (error) {
        console.error('Error saving bulk marks:', error)
        return NextResponse.json(
            { error: 'Failed to save marks' },
            { status: 500 }
        )
    }
}
