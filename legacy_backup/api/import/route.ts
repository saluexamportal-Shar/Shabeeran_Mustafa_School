import { NextRequest, NextResponse } from 'next/server'
import { db } from '../../../lib/db'
import { generateStudentCode, calculateMonthlyFee, generateFamilyCode } from '../../../lib/utils'

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { csvData, columnMapping, class: classValue, section } = body

        if (!classValue || !section) {
            return NextResponse.json(
                { error: 'Class and Section are required' },
                { status: 400 }
            )
        }

        if (!csvData || !Array.isArray(csvData) || csvData.length === 0) {
            return NextResponse.json(
                { error: 'Invalid CSV data' },
                { status: 400 }
            )
        }

        const results = {
            success: 0,
            failed: 0,
            errors: [] as string[],
        }

        // Get existing codes for generation
        const existingStudentCodes = await db.student.findMany({
            select: { studentCode: true },
        })
        const existingFamilyCodes = await db.family.findMany({
            select: { familyCode: true },
        })

        // Process each row
        for (let i = 0; i < csvData.length; i++) {
            const row = csvData[i]
            try {
                // Map CSV columns to database fields
                const name = row[columnMapping.name]?.trim() || ''
                const dobStr = row[columnMapping.dateOfBirth]?.trim() || ''
                const rollNumber = row[columnMapping.rollNumber]?.trim() || ''
                const cnic = row[columnMapping.cnic]?.trim() || ''
                const familyName = row[columnMapping.familyName]?.trim() || ''
                const familyCode = row[columnMapping.familyCode]?.trim() || ''

                // Validation
                if (!name || !dobStr || !rollNumber) {
                    results.failed++
                    results.errors.push(`Row ${i + 2}: Missing required fields (Name, Date of Birth, Roll Number)`)
                    continue
                }

                // Parse date of birth - accepts both DD-MM-YYYY and DD-MMM-YYYY formats
                const monthMap: { [key: string]: number } = {
                    'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
                    'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11,
                }
                const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
                
                const dobParts = dobStr.split('-')
                if (dobParts.length !== 3) {
                    results.failed++
                    results.errors.push(`Row ${i + 2}: Invalid date format. Use DD-MM-YYYY (e.g., 01-01-2010) or DD-MMM-YYYY (e.g., 01-Jan-2010)`)
                    continue
                }
                
                let day: number, month: number, year: number
                
                // Check if it's DD-MM-YYYY format (numeric month)
                if (dobParts[1].length === 2 && /^\d+$/.test(dobParts[1])) {
                    day = parseInt(dobParts[0])
                    month = parseInt(dobParts[1]) - 1 // 0-indexed
                    year = parseInt(dobParts[2])
                    
                    if (isNaN(day) || isNaN(month) || isNaN(year) || month < 0 || month > 11) {
                        results.failed++
                        results.errors.push(`Row ${i + 2}: Invalid date format`)
                        continue
                    }
                } else {
                    // DD-MMM-YYYY format (text month)
                    day = parseInt(dobParts[0])
                    month = monthMap[dobParts[1]]
                    year = parseInt(dobParts[2])
                    
                    if (isNaN(day) || isNaN(year) || month === undefined) {
                        results.failed++
                        results.errors.push(`Row ${i + 2}: Invalid date format`)
                        continue
                    }
                }
                
                const dateOfBirth = new Date(year, month, day)

                // Validate CNIC format if provided
                if (cnic && !/^\d{5}-\d{7}-\d{1}$/.test(cnic)) {
                    results.failed++
                    results.errors.push(`Row ${i + 2}: Invalid CNIC format. Use 00000-0000000-0`)
                    continue
                }

                // Validate roll number (numbers only)
                if (!/^\d+$/.test(rollNumber)) {
                    results.failed++
                    results.errors.push(`Row ${i + 2}: Roll Number must contain only numbers`)
                    continue
                }

                // Find or create family
                let familyId: number
                if (familyCode) {
                    const existingFamily = await db.family.findUnique({
                        where: { familyCode },
                    })
                    if (existingFamily) {
                        familyId = existingFamily.id
                    } else {
                        const newFamily = await db.family.create({
                            data: {
                                familyCode,
                                familyName: familyName || familyCode,
                                address: '',
                                phone: '',
                            },
                        })
                        familyId = newFamily.id
                    }
                } else if (familyName) {
                    // Try to find by name
                    const existingFamily = await db.family.findFirst({
                        where: { familyName },
                    })
                    if (existingFamily) {
                        familyId = existingFamily.id
                    } else {
                        const newFamilyCode = generateFamilyCode(
                            existingFamilyCodes.map((f) => f.familyCode)
                        )
                        const newFamily = await db.family.create({
                            data: {
                                familyCode: newFamilyCode,
                                familyName,
                                address: '',
                                phone: '',
                            },
                        })
                        familyId = newFamily.id
                        existingFamilyCodes.push({ familyCode: newFamilyCode })
                    }
                } else {
                    // Create a default family
                    const newFamilyCode = generateFamilyCode(
                        existingFamilyCodes.map((f) => f.familyCode)
                    )
                    const newFamily = await db.family.create({
                        data: {
                            familyCode: newFamilyCode,
                            familyName: `${name}'s Family`,
                            address: '',
                            phone: '',
                        },
                    })
                    familyId = newFamily.id
                    existingFamilyCodes.push({ familyCode: newFamilyCode })
                }

                // Check if student already exists (by roll number, class, section)
                const existingStudent = await db.student.findFirst({
                    where: {
                        rollNumber,
                        class: classValue,
                        section,
                    },
                })

                if (existingStudent) {
                    // Update existing student
                    await db.student.update({
                        where: { id: existingStudent.id },
                        data: {
                            name,
                            dateOfBirth,
                            cnic: cnic || null,
                            familyId,
                            monthlyFee: calculateMonthlyFee(classValue),
                        } as any,
                    })
                } else {
                    // Create new student
                    const studentCode = generateStudentCode(
                        existingStudentCodes.map((s) => s.studentCode)
                    )
                    await db.student.create({
                        data: {
                            studentCode,
                            name,
                            dateOfBirth,
                            class: classValue,
                            section,
                            rollNumber,
                            cnic: cnic || null,
                            familyId,
                            monthlyFee: calculateMonthlyFee(classValue),
                        } as any,
                    })
                    existingStudentCodes.push({ studentCode })
                }

                results.success++
            } catch (error: any) {
                results.failed++
                results.errors.push(`Row ${i + 2}: ${error.message || 'Unknown error'}`)
            }
        }

        return NextResponse.json({
            message: `Import completed: ${results.success} successful, ${results.failed} failed`,
            results,
        })
    } catch (error) {
        console.error('Error importing students:', error)
        return NextResponse.json(
            { error: 'Failed to import students' },
            { status: 500 }
        )
    }
}
