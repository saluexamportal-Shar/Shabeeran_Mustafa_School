import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { date, absences } = body

        // absences is an array of { studentId, status, remarks }
        const attendanceDate = new Date(date)

        for (const absence of absences) {
            await db.attendanceRecord.update({
                where: {
                    studentId_date: {
                        studentId: parseInt(absence.studentId),
                        date: attendanceDate,
                    },
                },
                data: {
                    status: absence.status, // 'Absent', 'Leave', or 'Holiday'
                    remarks: absence.remarks,
                },
            })
        }

        return NextResponse.json({
            message: 'Attendance updated successfully',
            count: absences.length,
        })
    } catch (error) {
        console.error('Error updating attendance:', error)
        return NextResponse.json(
            { error: 'Failed to update attendance' },
            { status: 500 }
        )
    }
}
