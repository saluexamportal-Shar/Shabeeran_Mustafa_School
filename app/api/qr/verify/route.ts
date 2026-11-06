import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'

export async function POST(req: NextRequest) {
  try {
    await requireAuth()

    const body = await req.json()
    const token = (body.token || '').trim()

    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 })
    }

    // Check Student
    const student = await db.student.findUnique({
      where: { qrToken: token },
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        family: { select: { parentName: true, whatsAppNumber: true } },
      },
    })

    if (student && !student.deletedAt) {
      return NextResponse.json({
        type: 'student',
        valid: true,
        data: {
          id: student.id,
          studentCode: student.studentCode,
          name: student.name,
          fatherName: student.fatherName,
          class: student.class,
          section: student.section,
          rollNumber: student.rollNumber,
          photoUrl: student.photoUrl,
          status: student.status,
          qrTokenIssuedAt: student.qrTokenIssuedAt,
        },
      })
    }

    // Check Staff
    const staff = await db.staff.findUnique({
      where: { qrToken: token },
      select: {
        id: true,
        staffCode: true,
        name: true,
        designation: true,
        photoUrl: true,
        phone: true,
        status: true,
        qrTokenIssuedAt: true,
        deletedAt: true,
      },
    })

    if (staff && !staff.deletedAt) {
      return NextResponse.json({
        type: 'staff',
        valid: true,
        data: staff,
      })
    }

    // Not found or token has been invalidated by a reissue
    return NextResponse.json(
      {
        error: 'Invalid or expired QR card. This card token is not recognized or has been invalidated by a reissue.',
        valid: false,
      },
      { status: 404 }
    )
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error verifying token:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
