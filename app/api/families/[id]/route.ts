import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canManageStudents, isParent } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const updateFamilySchema = z.object({
  parentName: z.string().min(2, 'Parent name is required').max(100),
  whatsAppNumber: z.string().min(10, 'Valid WhatsApp number is required').max(20),
  cnic: z.string().max(20).optional().nullable(),
  address: z.string().min(3, 'Address is required').max(500),
  email: z.string().email().optional().nullable().or(z.literal('')),
})

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    const familyId = parseInt(id)

    if (isNaN(familyId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    if (isParent(user) && user.familyId !== familyId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const family = await db.family.findUnique({
      where: { id: familyId },
      include: {
        students: {
          where: { deletedAt: null },
          include: {
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
          },
          orderBy: { rollNumber: 'asc' },
        },
        studentFeeRecords: {
          select: {
            id: true,
            month: true,
            academicYear: true,
            monthlyFee: true,
            fine: true,
            discount: true,
            previousDues: true,
            paid: true,
            status: true,
          },
          orderBy: [{ academicYear: 'desc' }, { month: 'desc' }],
        },
      },
    })

    if (!family || family.deletedAt) {
      return NextResponse.json({ error: 'Family not found' }, { status: 404 })
    }

    // Compute family-level fee summaries server-side
    let totalDue = 0
    let totalPaid = 0
    let totalBalance = 0

    const formattedRecords = family.studentFeeRecords.map((r) => {
      const recordDue =
        Number(r.monthlyFee || 0) +
        Number(r.fine || 0) +
        Number(r.previousDues || 0) -
        Number(r.discount || 0)
      const recordPaid = Number(r.paid || 0)
      const recordBalance = recordDue - recordPaid

      totalDue += recordDue
      totalPaid += recordPaid
      totalBalance += recordBalance

      return {
        ...r,
        totalDue: recordDue,
        paidAmount: recordPaid,
        balance: recordBalance,
      }
    })

    return NextResponse.json({
      family: {
        ...family,
        studentFeeRecords: formattedRecords,
      },
      feeSummary: {
        totalDue,
        totalPaid,
        totalBalance,
      },
    })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching family:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const familyId = parseInt(id)
    if (isNaN(familyId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const existing = await db.family.findUnique({ where: { id: familyId } })
    if (!existing || existing.deletedAt) {
      return NextResponse.json({ error: 'Family not found' }, { status: 404 })
    }

    const body = await req.json()
    const parsed = updateFamilySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const updated = await db.family.update({
      where: { id: familyId },
      data: {
        parentName: parsed.data.parentName,
        whatsAppNumber: parsed.data.whatsAppNumber,
        cnic: parsed.data.cnic || null,
        address: parsed.data.address,
        email: parsed.data.email || null,
      },
    })

    await writeAuditLog({
      action: 'UPDATE',
      entityType: 'Family',
      entityId: String(familyId),
      oldValue: existing,
      newValue: updated,
    })

    return NextResponse.json({ family: updated })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error updating family:', e)
    return NextResponse.json({ error: 'Failed to update family' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const familyId = parseInt(id)
    if (isNaN(familyId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const existing = await db.family.findUnique({ where: { id: familyId } })
    if (!existing || existing.deletedAt) {
      return NextResponse.json({ error: 'Family not found' }, { status: 404 })
    }

    // Soft delete
    const archived = await db.family.update({
      where: { id: familyId },
      data: { deletedAt: new Date() },
    })

    await writeAuditLog({
      action: 'DELETE',
      entityType: 'Family',
      entityId: String(familyId),
      oldValue: existing,
      newValue: { deletedAt: archived.deletedAt },
    })

    return NextResponse.json({ success: true, message: 'Family archived' })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error deleting family:', e)
    return NextResponse.json({ error: 'Failed to delete family' }, { status: 500 })
  }
}
