import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../lib/db'
import { generateFamilyCode } from '../../lib/utils'

// GET /api/families - List all families with optional search and pagination
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const search = searchParams.get('search') || ''
        const page = parseInt(searchParams.get('page') || '1')
        const limit = parseInt(searchParams.get('limit') || '50')
        const skip = (page - 1) * limit

        const where = search
            ? {
                OR: [
                    { familyName: { contains: search } },
                    { familyCode: { contains: search } },
                    { fatherName: { contains: search } },
                    { contactNumber: { contains: search } },
                    { phone: { contains: search } },
                    { email: { contains: search } },
                ],
            }
            : {}

        const [families, total] = await Promise.all([
            db.family.findMany({
                where,
                include: {
                    students: true,
                    _count: {
                        select: { students: true },
                    },
                },
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            db.family.count({ where }),
        ])

        return NextResponse.json({
            families,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        })
    } catch (error) {
        console.error('Error fetching families:', error)
        return NextResponse.json(
            { error: 'Failed to fetch families' },
            { status: 500 }
        )
    }
}

// POST /api/families - Create a new family
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { familyName, fatherName, fatherCNIC, contactNumber, address, phone, email } = body

        // Check if family with same CNIC already exists
        if (fatherCNIC) {
            const existingFamily = await (db.family as any).findFirst({
                where: { fatherCNIC },
            })
            if (existingFamily) {
                return NextResponse.json(
                    { error: 'A family with this CNIC already exists' },
                    { status: 400 }
                )
            }
        }

        // Generate unique family code
        const existingCodes = await db.family.findMany({
            select: { familyCode: true },
        })
        const familyCode = generateFamilyCode(
            existingCodes.map((f) => f.familyCode)
        )

        const family = await db.family.create({
            data: {
                familyCode,
                familyName,
                fatherName: fatherName || null,
                fatherCNIC: fatherCNIC || null,
                contactNumber: contactNumber || null,
                address,
                phone,
                email: email || null,
            } as any,
        })

        return NextResponse.json(family, { status: 201 })
    } catch (error: any) {
        console.error('Error creating family:', error)
        
        if (error.code === 'P2002') {
            return NextResponse.json(
                { error: 'A family with this CNIC or code already exists' },
                { status: 400 }
            )
        }
        
        return NextResponse.json(
            { error: error.message || 'Failed to create family' },
            { status: 500 }
        )
    }
}

// PUT /api/families - Update a family
export async function PUT(request: NextRequest) {
    try {
        const body = await request.json()
        const { id, familyName, fatherName, fatherCNIC, contactNumber, address, phone, email } = body

        if (!id) {
            return NextResponse.json(
                { error: 'Family ID is required' },
                { status: 400 }
            )
        }

        const familyId = typeof id === 'string' ? parseInt(id) : id

        if (isNaN(familyId)) {
            return NextResponse.json(
                { error: 'Invalid family ID' },
                { status: 400 }
            )
        }

        // Check if family exists
        const existingFamily = await db.family.findUnique({
            where: { id: familyId },
        })

        if (!existingFamily) {
            return NextResponse.json(
                { error: 'Family not found' },
                { status: 404 }
            )
        }

        // Check if another family with same CNIC exists (if CNIC is being updated)
        if (fatherCNIC && fatherCNIC !== (existingFamily as any).fatherCNIC) {
            const familyWithCNIC = await (db.family as any).findFirst({
                where: { fatherCNIC },
            })
            if (familyWithCNIC && familyWithCNIC.id !== familyId) {
                return NextResponse.json(
                    { error: 'Another family with this CNIC already exists' },
                    { status: 400 }
                )
            }
        }

        const family = await db.family.update({
            where: { id: familyId },
            data: {
                familyName,
                fatherName: fatherName || null,
                fatherCNIC: fatherCNIC || null,
                contactNumber: contactNumber || null,
                address,
                phone,
                email: email || null,
            } as any,
        })

        return NextResponse.json(family)
    } catch (error: any) {
        console.error('Error updating family:', error)
        
        // Provide more specific error messages
        if (error.code === 'P2025') {
            return NextResponse.json(
                { error: 'Family not found' },
                { status: 404 }
            )
        }
        
        if (error.code === 'P2002') {
            return NextResponse.json(
                { error: 'A family with this CNIC already exists' },
                { status: 400 }
            )
        }

        return NextResponse.json(
            { error: error.message || 'Failed to update family' },
            { status: 500 }
        )
    }
}

// DELETE /api/families - Delete a family
export async function DELETE(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const id = parseInt(searchParams.get('id') || '0')

        // Check if family has students
        const studentsCount = await db.student.count({
            where: { familyId: id },
        })

        if (studentsCount > 0) {
            return NextResponse.json(
                { error: 'Cannot delete family with linked students' },
                { status: 400 }
            )
        }

        await db.family.delete({
            where: { id },
        })

        return NextResponse.json({ message: 'Family deleted successfully' })
    } catch (error) {
        console.error('Error deleting family:', error)
        return NextResponse.json(
            { error: 'Failed to delete family' },
            { status: 500 }
        )
    }
}
