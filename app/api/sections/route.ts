import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const createSectionSchema = z.object({
  classId: z.coerce.number().int(),
  name: z.string().min(1, 'Section name is required').max(20),
  classTeacherId: z.coerce.number().int().nullable().optional(),
})

// GET /api/sections - List sections, optionally filtered by classId
export async function GET(req: NextRequest) {
  try {
    await requireAuth()

    const { searchParams } = new URL(req.url)
    const classIdParam = searchParams.get('classId')

    const where = classIdParam ? { classId: parseInt(classIdParam) } : {}

    const sections = await db.section.findMany({
      where,
      orderBy: [{ classId: 'asc' }, { name: 'asc' }],
      include: {
        class: { select: { id: true, name: true } },
        classTeacher: { select: { id: true, name: true, staffCode: true } },
        _count: {
          select: {
            students: { where: { status: 'active' } },
          },
        },
      },
    })

    return NextResponse.json({ sections })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching sections:', e)
    return NextResponse.json({ error: 'Failed to fetch sections' }, { status: 500 })
  }
}

// POST /api/sections - Create section
export async function POST(req: NextRequest) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const body = await req.json()
    const parsed = createSectionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const { classId, name, classTeacherId } = parsed.data

    const classExists = await db.class.findUnique({ where: { id: classId } })
    if (!classExists) {
      return NextResponse.json({ error: 'Selected class does not exist' }, { status: 404 })
    }

    const sectionName = name.trim().toUpperCase()

    const duplicate = await db.section.findUnique({
      where: {
        classId_name: {
          classId,
          name: sectionName,
        },
      },
    })

    if (duplicate) {
      return NextResponse.json(
        { error: `Section ${sectionName} already exists in ${classExists.name}.` },
        { status: 409 }
      )
    }

    const newSection = await db.section.create({
      data: {
        classId,
        name: sectionName,
        classTeacherId: classTeacherId || null,
      },
      include: {
        class: { select: { name: true } },
        classTeacher: { select: { name: true } },
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'CREATE',
      entityType: 'Section',
      entityId: newSection.id,
      newValue: {
        classId: newSection.classId,
        name: newSection.name,
        classTeacherId: newSection.classTeacherId,
      },
    })

    return NextResponse.json(newSection, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating section:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

