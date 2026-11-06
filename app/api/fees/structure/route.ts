import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'

// Class group helper
function inferClassGroup(className: string): string {
  const lower = className.toLowerCase()
  if (lower.includes('nursery') || lower.includes('prep') || lower.includes('1') || lower.includes('2') || lower.includes('3') || lower.includes('4') || lower.includes('5')) {
    return 'Primary Wing (Prep - 5th)'
  }
  if (lower.includes('6') || lower.includes('7') || lower.includes('8')) {
    return 'Middle Wing (6th - 8th)'
  }
  if (lower.includes('9') || lower.includes('10')) {
    return 'Secondary Matric (Science / Arts)'
  }
  return 'General Academic'
}

// GET /api/fees/structure
export async function GET(req: NextRequest) {
  try {
    await requireAuth()
    const { searchParams } = new URL(req.url)
    let academicYear = searchParams.get('academicYear')

    if (!academicYear) {
      const settings = await db.schoolSettings.findFirst({ select: { academicYear: true } })
      academicYear = settings?.academicYear || '2026-27'
    }

    const classes = await db.class.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        feeStructures: {
          where: { academicYear },
        },
      },
    })

    const feeStructures = classes.map((c) => {
      const fs = c.feeStructures[0]
      return {
        classId: c.id,
        className: c.name,
        classGroup: fs?.classGroup || inferClassGroup(c.name),
        monthlyFee: fs ? Number(fs.monthlyFee) : 1500,
        admissionFee: fs ? Number(fs.admissionFee) : 0,
        examFee: fs ? Number(fs.examFee) : 0,
        labFee: fs ? Number(fs.labFee) : 0,
        sportsFee: fs ? Number(fs.sportsFee) : 0,
        lateFine: fs ? Number(fs.lateFine) : 100,
        totalCompositeMonthly: (fs ? Number(fs.monthlyFee) : 1500) + (fs ? Number(fs.labFee) : 0) + (fs ? Number(fs.sportsFee) : 0),
        feeStructureId: fs?.id || null,
        academicYear,
      }
    })

    return NextResponse.json({ academicYear, feeStructures })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching fee structure:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/fees/structure — Set fee structure (HM or System Administrator ONLY!)
export async function POST(req: NextRequest) {
  try {
    // STRICT GUARD: ONLY Headmaster (HM) or Admin can configure fee structures
    const user = await requireRole('admin', 'headmaster')
    const body = await req.json()
    const {
      classId,
      classIds,
      monthlyFee,
      admissionFee = 0,
      examFee = 0,
      labFee = 0,
      sportsFee = 0,
      lateFine = 100,
      classGroup,
      academicYear,
    } = body

    if ((!classId && (!Array.isArray(classIds) || classIds.length === 0)) || monthlyFee === undefined || !academicYear) {
      return NextResponse.json(
        { error: 'Missing required fields: classId (or classIds), monthlyFee, academicYear' },
        { status: 400 }
      )
    }

    const feeNum = parseFloat(monthlyFee)
    const admNum = parseFloat(admissionFee || 0)
    const exNum = parseFloat(examFee || 0)
    const labNum = parseFloat(labFee || 0)
    const sportsNum = parseFloat(sportsFee || 0)
    const fineNum = parseFloat(lateFine || 100)

    if (isNaN(feeNum) || feeNum < 0) {
      return NextResponse.json({ error: 'monthlyFee must be a non-negative number' }, { status: 400 })
    }

    const targetClassIds: number[] = Array.isArray(classIds)
      ? classIds.map((id: unknown) => parseInt(String(id), 10)).filter((n) => !isNaN(n))
      : [parseInt(String(classId), 10)].filter((n) => !isNaN(n))

    if (targetClassIds.length === 0) {
      return NextResponse.json({ error: 'Valid classId or classIds required' }, { status: 400 })
    }

    const results = []
    for (const cId of targetClassIds) {
      const cls = await db.class.findUnique({ where: { id: cId } })
      const resolvedGroup = classGroup || (cls ? inferClassGroup(cls.name) : 'General')

      const structure = await db.feeStructure.upsert({
        where: {
          classId_academicYear: {
            classId: cId,
            academicYear,
          },
        },
        create: {
          classId: cId,
          academicYear,
          classGroup: resolvedGroup,
          monthlyFee: feeNum,
          admissionFee: admNum,
          examFee: exNum,
          labFee: labNum,
          sportsFee: sportsNum,
          lateFine: fineNum,
        },
        update: {
          classGroup: resolvedGroup,
          monthlyFee: feeNum,
          admissionFee: admNum,
          examFee: exNum,
          labFee: labNum,
          sportsFee: sportsNum,
          lateFine: fineNum,
        },
        include: {
          class: { select: { name: true } },
        },
      })

      await writeAuditLog({
        userId: parseInt(user.id, 10),
        action: 'UPDATE',
        entityType: 'FeeStructure',
        entityId: String(structure.id),
        newValue: {
          classId: cId,
          academicYear,
          classGroup: resolvedGroup,
          monthlyFee: feeNum,
          admissionFee: admNum,
          examFee: exNum,
          labFee: labNum,
          sportsFee: sportsNum,
          lateFine: fineNum,
        },
      })

      results.push(structure)
    }

    return NextResponse.json({
      success: true,
      message: `Updated fee structure for ${results.length} class(es)`,
      structures: results,
      structure: results[0],
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error saving fee structure:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
