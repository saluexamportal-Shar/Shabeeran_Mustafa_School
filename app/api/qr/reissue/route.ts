import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canManageStudents } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { v4 as uuidv4 } from 'uuid'
import { z } from 'zod'

const reissueSchema = z.object({
  type: z.enum(['student', 'staff']),
  id: z.coerce.number().int().positive(),
})

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const parsed = reissueSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const { type, id } = parsed.data
    const newToken = uuidv4()
    const issuedAt = new Date()

    if (type === 'student') {
      const student = await db.student.findUnique({ where: { id } })
      if (!student || student.deletedAt) {
        return NextResponse.json({ error: 'Student not found' }, { status: 404 })
      }

      const oldToken = student.qrToken
      const updated = await db.student.update({
        where: { id },
        data: {
          qrToken: newToken,
          qrTokenIssuedAt: issuedAt,
        },
        select: {
          id: true,
          studentCode: true,
          name: true,
          qrToken: true,
          qrTokenIssuedAt: true,
        },
      })

      await writeAuditLog({
        userId: user.id,
        action: 'REISSUE_QR_CARD',
        entityType: 'Student',
        entityId: id,
        oldValue: { qrToken: oldToken },
        newValue: { qrToken: newToken, issuedAt },
      })

      return NextResponse.json({
        success: true,
        message: `ID Card for student "${updated.name}" reissued successfully. Old QR token invalidated.`,
        record: updated,
      })
    } else {
      const staff = await db.staff.findUnique({ where: { id } })
      if (!staff || staff.deletedAt) {
        return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
      }

      const oldToken = staff.qrToken
      const updated = await db.staff.update({
        where: { id },
        data: {
          qrToken: newToken,
          qrTokenIssuedAt: issuedAt,
        },
        select: {
          id: true,
          staffCode: true,
          name: true,
          qrToken: true,
          qrTokenIssuedAt: true,
        },
      })

      await writeAuditLog({
        userId: user.id,
        action: 'REISSUE_QR_CARD',
        entityType: 'Staff',
        entityId: id,
        oldValue: { qrToken: oldToken },
        newValue: { qrToken: newToken, issuedAt },
      })

      return NextResponse.json({
        success: true,
        message: `ID Card for staff "${updated.name}" reissued successfully. Old QR token invalidated.`,
        record: updated,
      })
    }
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error reissuing card:', e)
    return NextResponse.json({ error: 'Failed to reissue card' }, { status: 500 })
  }
}

