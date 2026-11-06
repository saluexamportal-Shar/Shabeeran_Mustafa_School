import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'

export async function POST(request: NextRequest) {
    try {
        // Get existing family codes
        const existingFamilies = await db.family.findMany({
            select: { familyCode: true },
        })
        const existingCodes = existingFamilies.map((f) => f.familyCode)

        // Generate families from FAM-001 to FAM-150
        const familiesToCreate = []
        const createdFamilies = []
        const skippedFamilies = []

        for (let i = 1; i <= 150; i++) {
            const familyCode = `FAM-${String(i).padStart(3, '0')}`
            
            // Check if family already exists
            if (existingCodes.includes(familyCode)) {
                skippedFamilies.push(familyCode)
                continue
            }

            familiesToCreate.push({
                familyCode,
                familyName: `Family ${i}`,
                address: '',
                phone: '',
            })
        }

        // Create families in batches
        if (familiesToCreate.length > 0) {
            for (const familyData of familiesToCreate) {
                try {
                    const family = await db.family.create({
                        data: familyData,
                    })
                    createdFamilies.push(family.familyCode)
                } catch (error: any) {
                    console.error(`Error creating ${familyData.familyCode}:`, error)
                }
            }
        }

        return NextResponse.json({
            message: `Family generation completed`,
            created: createdFamilies.length,
            skipped: skippedFamilies.length,
            createdFamilies: createdFamilies.slice(0, 10), // Show first 10
            skippedFamilies: skippedFamilies.slice(0, 10),
        })
    } catch (error) {
        console.error('Error auto-generating families:', error)
        return NextResponse.json(
            { error: 'Failed to auto-generate families' },
            { status: 500 }
        )
    }
}
