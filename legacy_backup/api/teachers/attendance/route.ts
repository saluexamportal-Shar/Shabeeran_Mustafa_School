import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'

// GET /api/teachers/attendance - Get attendance records
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const teacherId = searchParams.get('teacherId')
        const date = searchParams.get('date')
        const month = searchParams.get('month')
        const academicYear = searchParams.get('academicYear')

        const where: any = {}

        if (teacherId) {
            where.teacherId = parseInt(teacherId)
        }

        if (date) {
            where.date = new Date(date)
        }

        if (month) {
            where.month = month
        }

        if (academicYear) {
            where.academicYear = academicYear
        }

        const records = await (db as any).teacherAttendanceRecord.findMany({
            where,
            include: {
                teacher: true,
            },
            orderBy: [{ date: 'desc' }],
        })

        return NextResponse.json({ records })
    } catch (error) {
        console.error('Error fetching teacher attendance:', error)
        return NextResponse.json(
            { error: 'Failed to fetch teacher attendance' },
            { status: 500 }
        )
    }
}

// POST /api/teachers/attendance - Create or update attendance
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { teacherId, date, status, checkIn, checkOut, remarks, academicYear, month } = body

        // Get or create attendance record
        const attendanceDate = new Date(date)
        const record = await (db as any).teacherAttendanceRecord.upsert({
            where: {
                teacherId_date: {
                    teacherId: parseInt(teacherId),
                    date: attendanceDate,
                },
            },
            update: {
                status,
                checkIn: checkIn ? new Date(checkIn) : null,
                checkOut: checkOut ? new Date(checkOut) : null,
                remarks: remarks || null,
                academicYear,
                month,
            },
            create: {
                teacherId: parseInt(teacherId),
                date: attendanceDate,
                status,
                checkIn: checkIn ? new Date(checkIn) : null,
                checkOut: checkOut ? new Date(checkOut) : null,
                remarks: remarks || null,
                academicYear,
                month,
            } as any,
        })

        return NextResponse.json(record, { status: 201 })
    } catch (error: any) {
        console.error('Error recording teacher attendance:', error)
        return NextResponse.json(
            { error: error.message || 'Failed to record attendance' },
            { status: 500 }
        )
    }
}
