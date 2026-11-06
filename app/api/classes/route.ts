import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const createClassSchema = z.object({
  name: z.string().min(1, 'Class name is required').max(50),
  displayOrder: z.coerce.number().int().default(0),
})

// GET /api/classes - List all classes with sections & count of students
export async function GET() {
  try {
    await requireAuth()

    const classes = await db.class.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        sections: {
          orderBy: { name: 'asc' },
          include: {
            classTeacher: {
              select: {
                id: true,
                name: true,
                staffCode: true,
              },
            },
            _count: {
              select: {
                students: { where: { status: 'active' } },
              },
            },
          },
        },
        _count: {
          select: {
            students: { where: { status: 'active' } },
          },
        },
      },
    })

    return NextResponse.json({ classes })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching classes:', e)
    return NextResponse.json({ error: 'Failed to fetch classes' }, { status: 500 })
  }
}

// POST /api/classes - Create new class (Admin / Headmaster only)
export async function POST(req: NextRequest) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const body = await req.json()
    const parsed = createClassSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const { name, displayOrder } = parsed.data

    const existing = await db.class.findUnique({
      where: { name: name.trim() },
    })

    if (existing) {
      return NextResponse.json({ error: 'A class with this name already exists.' }, { status: 409 })
    }

    const newClass = await db.class.create({
      data: {
        name: name.trim(),
        displayOrder,
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'CREATE',
      entityType: 'Class',
      entityId: newClass.id,
      newValue: { name: newClass.name, displayOrder: newClass.displayOrder },
    })

    return NextResponse.json(newClass, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating class:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

