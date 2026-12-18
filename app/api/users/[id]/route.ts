import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { isStaffRole } from '@/lib/staff-roles'
import type { Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

const resetSchema = z.object({
  action: z.enum(['reset-password', 'lock', 'unlock', 'delete']),
  newPassword: z.string().min(8).refine(value => !bcrypt.truncates(value), 'Password exceeds 72 UTF-8 bytes.').optional(),
})

// PATCH /api/users/[id] — Admin only
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin')
    const { id } = await params
    const userId = Number(id)
    if (!Number.isSafeInteger(userId) || userId < 1) {
      return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 })
    }
    const body = await req.json().catch(() => null)
    const parsed = resetSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const target = await db.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { isLocked: true, role: true },
    })
    if (!target || !isStaffRole(target.role)) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 })
    }

    const { action, newPassword } = parsed.data

    let updateData: Prisma.UserUpdateManyMutationInput
    let passwordHash: string | undefined
    let auditAction = action.toUpperCase()

    switch (action) {
      case 'reset-password': {
        if (!newPassword) return NextResponse.json({ error: 'newPassword required.' }, { status: 400 })
        passwordHash = await bcrypt.hash(newPassword, 12)
        updateData = { mustChangePassword: true, failedLoginCount: 0, isLocked: false, lockedUntil: null }
        auditAction = 'RESET_PASSWORD'
        break
      }
      case 'lock':
        updateData = { isLocked: true, lockedUntil: null }
        break
      case 'unlock':
        updateData = { isLocked: false, failedLoginCount: 0, lockedUntil: null }
        break
      case 'delete':
        updateData = { deletedAt: new Date() }
        break
    }

    const { count } = await db.user.updateMany({
      where: { id: userId, deletedAt: null, role: target.role },
      data: { ...updateData, passwordHash },
    })
    if (!count) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 })
    }

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: auditAction,
      entityType: 'User',
      entityId: userId,
      oldValue: { isLocked: target.isLocked },
      newValue: updateData,
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Failed to update staff account')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

