import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const createStaffSchema = z.object({
  name: z.string().min(2, 'Name is required').max(100),
  designation: z.string().max(100).optional().nullable(),
  phone: z.string().min(8, 'Phone number is required').max(20),
  whatsAppNumber: z.string().max(20).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  cnic: z.string().max(20).optional().nullable(),
  qualification: z.string().max(200).optional().nullable(),
})

// GET /api/staff - List all active staff
export async function GET() {
  try {
    await requireAuth()

    const staffList = await db.staff.findMany({
      where: {
        deletedAt: null,
        status: 'active',
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        staffCode: true,
        name: true,
        designation: true,
        phone: true,
        whatsAppNumber: true,
        email: true,
        qualification: true,
        classTeacherOf: {
          select: {
            id: true,
            name: true,
            class: { select: { id: true, name: true } },
          },
        },
      },
    })

    return NextResponse.json({ staff: staffList })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching staff:', e)
    return NextResponse.json({ error: 'Failed to fetch staff members' }, { status: 500 })
  }
}

// POST /api/staff - Add a new staff member (Admin / Headmaster)
export async function POST(req: NextRequest) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const body = await req.json()
    const parsed = createStaffSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const data = parsed.data

    // Generate unique staffCode: TCH001, TCH002...
    const count = await db.staff.count()
    const staffCode = `TCH${String(count + 1).padStart(3, '0')}`

    const newStaff = await db.staff.create({
      data: {
        staffCode,
        name: data.name.trim(),
        designation: data.designation?.trim() || 'Teacher',
        phone: data.phone.trim(),
        whatsAppNumber: data.whatsAppNumber?.trim() || null,
        email: data.email?.trim() || null,
        cnic: data.cnic?.trim() || null,
        qualification: data.qualification?.trim() || null,
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'CREATE',
      entityType: 'Staff',
      entityId: newStaff.id,
      newValue: { name: newStaff.name, staffCode: newStaff.staffCode },
    })

    return NextResponse.json(newStaff, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating staff:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

