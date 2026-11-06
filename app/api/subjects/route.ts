import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const subjectSchema = z.object({
  name: z.string().min(1, 'Subject name is required').max(100),
  code: z.string().max(20).optional().nullable(),
})

// GET /api/subjects - List all subjects
export async function GET() {
  try {
    await requireAuth()

    const subjects = await db.subject.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            teacherAssignments: true,
          },
        },
      },
    })

    return NextResponse.json({ subjects })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching subjects:', e)
    return NextResponse.json({ error: 'Failed to fetch subjects' }, { status: 500 })
  }
}

// POST /api/subjects - Create a subject
export async function POST(req: NextRequest) {
  try {
    const caller = await requireRole('admin', 'headmaster')
    const body = await req.json()
    const parsed = subjectSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const { name, code } = parsed.data
    const subjectName = name.trim()

    const existing = await db.subject.findUnique({
      where: { name: subjectName },
    })

    if (existing) {
      return NextResponse.json({ error: 'A subject with this name already exists' }, { status: 409 })
    }

    const newSubject = await db.subject.create({
      data: {
        name: subjectName,
        code: code ? code.trim().toUpperCase() : null,
      },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'CREATE',
      entityType: 'Subject',
      entityId: newSubject.id,
      newValue: { name: newSubject.name, code: newSubject.code },
    })

    return NextResponse.json(newSubject, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating subject:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

