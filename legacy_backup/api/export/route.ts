import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'

export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const classFilter = searchParams.get('class') || ''
        const sectionFilter = searchParams.get('section') || ''

        const where: any = { status: 'active' }

        if (classFilter) {
            where.class = classFilter
        }

        if (sectionFilter) {
            where.section = sectionFilter
        }

        const students = await db.student.findMany({
            where,
            include: {
                family: true,
            },
            orderBy: [{ class: 'asc' }, { section: 'asc' }, { rollNumber: 'asc' }],
        })

        // Generate CSV content with appropriate columns for class/section
        const headers = [
            'Roll Number',
            'Name',
            'Date of Birth',
            'CNIC',
            'Date of Admission',
            'Family Code',
            'Family Name',
            'Family Phone',
            'Family Address',
            'Monthly Fee',
        ]

        const rows = students.map((student: any) => {
            const dob = new Date(student.dateOfBirth)
            const formattedDob = `${String(dob.getDate()).padStart(2, '0')}-${dob.toLocaleString('en-US', { month: 'short' })}-${dob.getFullYear()}`
            
            const admissionDate = student.dateOfAdmission 
                ? (() => {
                    const adm = new Date(student.dateOfAdmission)
                    return `${String(adm.getDate()).padStart(2, '0')}-${adm.toLocaleString('en-US', { month: 'short' })}-${adm.getFullYear()}`
                })()
                : ''
            
            return [
                student.rollNumber,
                student.name,
                formattedDob,
                (student as any).cnic || '',
                admissionDate,
                student.family?.familyCode || '',
                student.family?.familyName || '',
                student.family?.phone || '',
                student.family?.address || '',
                String(student.monthlyFee),
            ]
        })

        const csvContent = [
            headers.join(','),
            ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
        ].join('\n')

        const filename = classFilter && sectionFilter
            ? `Class_${classFilter}_${sectionFilter}_Students.csv`
            : classFilter
            ? `Class_${classFilter}_Students.csv`
            : 'All_Students.csv'

        return new NextResponse(csvContent, {
            headers: {
                'Content-Type': 'text/csv',
                'Content-Disposition': `attachment; filename="${filename}"`,
            },
        })
    } catch (error) {
        console.error('Error exporting students:', error)
        return NextResponse.json(
            { error: 'Failed to export students' },
            { status: 500 }
        )
    }
}
