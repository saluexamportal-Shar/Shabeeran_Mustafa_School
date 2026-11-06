import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../lib/db'
import { getAcademicYear, MONTHS } from '../../lib/utils'
import { format } from 'date-fns'

// GET /api/attendance - List attendance records
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const studentId = searchParams.get('studentId')
        const date = searchParams.get('date')
        const classFilter = searchParams.get('class')
        const sectionFilter = searchParams.get('section')

        const where: any = {}

        if (studentId) where.studentId = parseInt(studentId)
        if (date) where.date = new Date(date)

        let attendanceRecords = await db.attendanceRecord.findMany({
            where,
            include: {
                student: true,
            },
            orderBy: { date: 'desc' },
        })

        // Filter by class/section if needed
        if (classFilter || sectionFilter) {
            attendanceRecords = attendanceRecords.filter((record) => {
                if (classFilter && record.student.class !== classFilter) return false
                if (sectionFilter && record.student.section !== sectionFilter)
                    return false
                return true
            })
        }

        return NextResponse.json({ attendanceRecords })
    } catch (error) {
        console.error('Error fetching attendance records:', error)
        return NextResponse.json(
            { error: 'Failed to fetch attendance records' },
            { status: 500 }
        )
    }
}

// POST /api/attendance - Create attendance records (auto-present)
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { date, classValue, section } = body

        const attendanceDate = new Date(date)
        const academicYear = getAcademicYear(attendanceDate)
        const month = MONTHS[attendanceDate.getMonth()]

        // Get all active students in the class/section
        const students = await db.student.findMany({
            where: {
                class: classValue,
                section,
                status: 'active',
            },
        })

        // Create attendance records with status 'Present' for all students
        const records = []
        for (const student of students) {
            const record = await db.attendanceRecord.upsert({
                where: {
                    studentId_date: {
                        studentId: student.id,
                        date: attendanceDate,
                    },
                },
                update: {
                    status: 'Present',
                    academicYear,
                    month,
                },
                create: {
                    studentId: student.id,
                    date: attendanceDate,
                    status: 'Present',
                    academicYear,
                    month,
                },
            })
            records.push(record)
        }

        return NextResponse.json({
            message: 'Attendance initialized successfully',
            count: records.length,
        })
    } catch (error) {
        console.error('Error creating attendance records:', error)
        return NextResponse.json(
            { error: 'Failed to create attendance records' },
            { status: 500 }
        )
    }
}
