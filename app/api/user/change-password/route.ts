import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { currentPassword, newPassword } = await req.json() as {
      currentPassword: string
      newPassword: string
    }

    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: 'Both fields are required.' }, { status: 400 })
    }
    if (newPassword.length < 8) {
      return NextResponse.json({ error: 'New password must be at least 8 characters.' }, { status: 400 })
    }

    const dbUser = await db.user.findUnique({
      where: { id: parseInt(user.id) },
      select: { passwordHash: true },
    })

    if (!dbUser) return NextResponse.json({ error: 'User not found.' }, { status: 404 })

    const valid = await bcrypt.compare(currentPassword, dbUser.passwordHash)
    if (!valid) return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 })

    const newHash = await bcrypt.hash(newPassword, 12)
    await db.user.update({
      where: { id: parseInt(user.id) },
      data: { passwordHash: newHash, mustChangePassword: false },
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e instanceof Response) return e
    console.error(e)
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

