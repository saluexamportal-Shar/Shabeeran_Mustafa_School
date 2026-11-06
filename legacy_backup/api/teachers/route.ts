import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../lib/db'

// Helper function to generate teacher code
function generateTeacherCode(existingCodes: string[]): string {
    if (existingCodes.length === 0) {
        return 'TCH-001'
    }

    const numbers = existingCodes
        .map((code) => {
            const cleaned = code.replace(/^TCH-?/, '')
            return parseInt(cleaned)
        })
        .filter((num) => !isNaN(num))

    const maxNumber = Math.max(...numbers, 0)
    const nextNumber = maxNumber + 1

    return `TCH-${String(nextNumber).padStart(3, '0')}`
}

// GET /api/teachers - List all teachers
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const search = searchParams.get('search') || ''
        const statusFilter = searchParams.get('status') || 'active'

        const where: any = {}

        if (statusFilter !== 'all') {
            where.status = statusFilter
        }

        if (search) {
            where.OR = [
                { name: { contains: search } },
                { teacherCode: { contains: search } },
                { phone: { contains: search } },
            ]
        }

        const teachers = await (db as any).teacher.findMany({
            where,
            orderBy: [{ name: 'asc' }],
        })

        return NextResponse.json({ teachers })
    } catch (error) {
        console.error('Error fetching teachers:', error)
        return NextResponse.json(
            { error: 'Failed to fetch teachers' },
            { status: 500 }
        )
    }
}

// POST /api/teachers - Create a new teacher
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { name, cnic, phone, email, address, qualification, subject, classValue, section, joiningDate } = body

        // Generate unique teacher code
        const existingCodes = await (db as any).teacher.findMany({
            select: { teacherCode: true },
        })
        const teacherCode = generateTeacherCode(
            existingCodes.map((t: any) => t.teacherCode)
        )

        const teacher = await (db as any).teacher.create({
            data: {
                teacherCode,
                name,
                cnic: cnic || null,
                phone,
                email: email || null,
                address: address || null,
                qualification: qualification || null,
                subject: subject || null,
                class: classValue || null,
                section: section || null,
                joiningDate: joiningDate ? new Date(joiningDate) : null,
            },
        })

        return NextResponse.json(teacher, { status: 201 })
    } catch (error: any) {
        console.error('Error creating teacher:', error)
        return NextResponse.json(
            { error: error.message || 'Failed to create teacher' },
            { status: 500 }
        )
    }
}

// PUT /api/teachers - Update a teacher
export async function PUT(request: NextRequest) {
    try {
        const body = await request.json()
        const { id, name, cnic, phone, email, address, qualification, subject, classValue, section, joiningDate, status } = body

        const teacher = await (db as any).teacher.update({
            where: { id },
            data: {
                name,
                cnic: cnic || null,
                phone,
                email: email || null,
                address: address || null,
                qualification: qualification || null,
                subject: subject || null,
                class: classValue || null,
                section: section || null,
                joiningDate: joiningDate ? new Date(joiningDate) : null,
                status: status || 'active',
            } as any,
        })

        return NextResponse.json(teacher)
    } catch (error: any) {
        console.error('Error updating teacher:', error)
        return NextResponse.json(
            { error: error.message || 'Failed to update teacher' },
            { status: 500 }
        )
    }
}

// DELETE /api/teachers - Soft delete a teacher
export async function DELETE(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const id = parseInt(searchParams.get('id') || '0')

        const teacher = await (db as any).teacher.update({
            where: { id },
            data: { status: 'inactive' },
        })

        return NextResponse.json({ message: 'Teacher deactivated successfully' })
    } catch (error) {
        console.error('Error deleting teacher:', error)
        return NextResponse.json(
            { error: 'Failed to delete teacher' },
            { status: 500 }
        )
    }
}
