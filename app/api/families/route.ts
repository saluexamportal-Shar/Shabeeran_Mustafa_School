import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canManageStudents, isParent } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { z } from 'zod'

const createFamilySchema = z.object({
  parentName: z.string().min(2, 'Parent name is required').max(100),
  whatsAppNumber: z.string().min(10, 'Valid WhatsApp number is required').max(20),
  cnic: z.string().max(20).optional().nullable(),
  address: z.string().min(3, 'Address is required').max(500),
  email: z.string().email().optional().nullable().or(z.literal('')),
})

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const sp = req.nextUrl.searchParams
    const search = sp.get('search') ?? ''
    const page = Math.max(1, parseInt(sp.get('page') ?? '1'))
    const limit = Math.min(200, parseInt(sp.get('limit') ?? '50'))
    const skip = (page - 1) * limit

    const where: Record<string, unknown> = { deletedAt: null }

    if (isParent(user)) {
      if (!user.familyId) return NextResponse.json({ families: [], total: 0 })
      where.id = user.familyId
    }

    if (search) {
      where.OR = [
        { parentName: { contains: search, mode: 'insensitive' } },
        { familyCode: { contains: search, mode: 'insensitive' } },
        { whatsAppNumber: { contains: search, mode: 'insensitive' } },
        { cnic: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [families, total] = await Promise.all([
      db.family.findMany({
        where,
        include: {
          students: {
            where: { deletedAt: null },
            select: {
              id: true,
              studentCode: true,
              name: true,
              rollNumber: true,
              class: { select: { name: true } },
              section: { select: { name: true } },
              status: true,
            },
          },
          _count: {
            select: { students: { where: { deletedAt: null } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      db.family.count({ where }),
    ])

    return NextResponse.json({ families, total, page, limit })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error fetching families:', e)
    return NextResponse.json({ error: 'Failed to fetch families' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const parsed = createFamilySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    // Generate unique family code: FAM-XXXXX
    const count = await db.family.count()
    const familyCode = `FAM-${String(count + 1).padStart(4, '0')}`

    const family = await db.family.create({
      data: {
        familyCode,
        parentName: parsed.data.parentName,
        whatsAppNumber: parsed.data.whatsAppNumber,
        cnic: parsed.data.cnic || null,
        address: parsed.data.address,
        email: parsed.data.email || null,
      },
    })

    await writeAuditLog({
      action: 'CREATE',
      entityType: 'Family',
      entityId: String(family.id),
      newValue: family,
    })

    return NextResponse.json({ family }, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error creating family:', e)
    return NextResponse.json({ error: 'Failed to create family' }, { status: 500 })
  }
}

