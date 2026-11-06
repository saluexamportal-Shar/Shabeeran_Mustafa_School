import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

const resetSchema = z.object({
  action: z.enum(['reset-password', 'lock', 'unlock', 'delete']),
  newPassword: z.string().min(8).optional(),
})

// PATCH /api/users/[id] — Admin only
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await requireRole('admin')
    const { id } = await params
    const userId = parseInt(id)
    const body = await req.json()
    const parsed = resetSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
    }

    const target = await db.user.findUnique({ where: { id: userId } })
    if (!target || target.deletedAt) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 })
    }

    const { action, newPassword } = parsed.data

    let updateData: Record<string, unknown> = {}
    let auditAction = action.toUpperCase()

    switch (action) {
      case 'reset-password': {
        if (!newPassword) return NextResponse.json({ error: 'newPassword required.' }, { status: 400 })
        const passwordHash = await bcrypt.hash(newPassword, 12)
        updateData = { passwordHash, mustChangePassword: true, failedLoginCount: 0, isLocked: false }
        auditAction = 'RESET_PASSWORD'
        break
      }
      case 'lock':
        updateData = { isLocked: true }
        break
      case 'unlock':
        updateData = { isLocked: false, failedLoginCount: 0, lockedUntil: null }
        break
      case 'delete':
        updateData = { deletedAt: new Date() }
        break
    }

    await db.user.update({ where: { id: userId }, data: updateData })

    await writeAuditLog({
      userId: parseInt(caller.id),
      action: auditAction,
      entityType: 'User',
      entityId: userId,
      oldValue: { isLocked: target.isLocked },
      newValue: updateData as Record<string, unknown>,
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

