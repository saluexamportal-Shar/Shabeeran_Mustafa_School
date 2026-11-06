import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import type { Role } from '@prisma/client'

const createUserSchema = z.object({
  username: z.string().min(3).max(60),
  role: z.enum(['admin', 'headmaster', 'accountant', 'teacher', 'parent', 'student', 'attendanceMarker'] as [Role, ...Role[]]),
  temporaryPassword: z.string().min(8),
  email: z.string().email().optional().or(z.literal('')),
})

// GET /api/users — Admin only
export async function GET(req: NextRequest) {
  try {
    await requireRole('admin')
    const sp = req.nextUrl.searchParams
    const page = Math.max(1, parseInt(sp.get('page') ?? '1'))
    const limit = Math.min(100, parseInt(sp.get('limit') ?? '50'))
    const skip = (page - 1) * limit
    const search = sp.get('search') ?? ''
    const role = sp.get('role') as Role | null

    const where = {
      deletedAt: null,
      ...(search ? { username: { contains: search, mode: 'insensitive' as const } } : {}),
      ...(role ? { role } : {}),
    }

    const [users, total] = await Promise.all([
      db.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          mustChangePassword: true,
          isLocked: true,
          createdAt: true,
          staff: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      db.user.count({ where }),
    ])

    return NextResponse.json({ users, total, page, limit })
  } catch (e) {
    if (e instanceof Response) return e
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/users — Admin only
export async function POST(req: NextRequest) {
  try {
    const caller = await requireRole('admin')
    const body = await req.json()
    const parsed = createUserSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const { username, role, temporaryPassword, email } = parsed.data

    const exists = await db.user.findUnique({ where: { username } })
    if (exists) {
      return NextResponse.json({ error: 'Username already taken.' }, { status: 409 })
    }

    const passwordHash = await bcrypt.hash(temporaryPassword, 12)

    const newUser = await db.user.create({
      data: {
        username,
        role,
        passwordHash,
        email: email || null,
        mustChangePassword: true,
        createdBy: parseInt(caller.id),
      },
      select: { id: true, username: true, role: true },
    })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: 'CREATE',
      entityType: 'User',
      entityId: newUser.id,
      newValue: { username: newUser.username, role: newUser.role },
    })

    return NextResponse.json(newUser, { status: 201 })
  } catch (e) {
    if (e instanceof Response) return e
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

