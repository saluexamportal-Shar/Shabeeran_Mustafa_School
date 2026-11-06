import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../lib/db'
import { calculateGrade } from '../../lib/utils'

// GET /api/marks - List marks records
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const studentId = searchParams.get('studentId')
        const academicYear = searchParams.get('academicYear')
        const term = searchParams.get('term')
        const classFilter = searchParams.get('class')

        const where: any = {}

        if (studentId) where.studentId = parseInt(studentId)
        if (academicYear) where.academicYear = academicYear
        if (term) where.term = term
        if (classFilter) where.class = classFilter

        const marksRecords = await db.marksRecord.findMany({
            where,
            include: {
                student: true,
            },
            orderBy: [{ academicYear: 'desc' }, { term: 'desc' }],
        })

        return NextResponse.json({ marksRecords })
    } catch (error) {
        console.error('Error fetching marks records:', error)
        return NextResponse.json(
            { error: 'Failed to fetch marks records' },
            { status: 500 }
        )
    }
}

// POST /api/marks - Create a marks record
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const {
            studentId,
            academicYear,
            term,
            classValue,
            subject,
            maxMarks,
            obtainedMarks,
        } = body

        const grade = calculateGrade(obtainedMarks, maxMarks)

        const marksRecord = await db.marksRecord.create({
            data: {
                studentId: parseInt(studentId),
                academicYear,
                term,
                class: classValue,
                subject,
                maxMarks: parseInt(maxMarks),
                obtainedMarks: parseInt(obtainedMarks),
                grade,
            },
            include: {
                student: true,
            },
        })

        return NextResponse.json(marksRecord, { status: 201 })
    } catch (error) {
        console.error('Error creating marks record:', error)
        return NextResponse.json(
            { error: 'Failed to create marks record' },
            { status: 500 }
        )
    }
}

// PUT /api/marks - Update marks record
export async function PUT(request: NextRequest) {
    try {
        const body = await request.json()
        const { id, maxMarks, obtainedMarks } = body

        const grade = calculateGrade(obtainedMarks, maxMarks)

        const marksRecord = await db.marksRecord.update({
            where: { id },
            data: {
                maxMarks: parseInt(maxMarks),
                obtainedMarks: parseInt(obtainedMarks),
                grade,
            },
        })

        return NextResponse.json(marksRecord)
    } catch (error) {
        console.error('Error updating marks record:', error)
        return NextResponse.json(
            { error: 'Failed to update marks record' },
            { status: 500 }
        )
    }
}
