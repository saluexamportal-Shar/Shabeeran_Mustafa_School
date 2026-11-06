import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'

// GET /api/families/search?cnic=00000-0000000-0 - Search family by father's CNIC
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const cnic = searchParams.get('cnic')

        if (!cnic) {
            return NextResponse.json(
                { error: 'CNIC parameter is required' },
                { status: 400 }
            )
        }

        // Find family by father's CNIC (using findFirst since it might not be unique yet)
        const family = await (db.family as any).findFirst({
            where: { fatherCNIC: cnic },
            include: {
                students: {
                    where: { status: 'active' },
                    select: {
                        id: true,
                        name: true,
                        class: true,
                        section: true,
                    },
                },
            },
        })

        if (!family) {
            return NextResponse.json(
                { found: false, message: 'No family found with this CNIC' },
                { status: 404 }
            )
        }

        return NextResponse.json({
            found: true,
            family,
        })
    } catch (error) {
        console.error('Error searching family by CNIC:', error)
        return NextResponse.json(
            { error: 'Failed to search family' },
            { status: 500 }
        )
    }
}
