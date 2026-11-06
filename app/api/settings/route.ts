import { NextRequest, NextResponse } from 'next/server'
import { requireRole, requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'

// GET /api/settings — Auth required
export async function GET() {
  try {
    await requireAuth()
    let settings = await db.schoolSettings.findFirst()
    if (!settings) {
      // Create default if none
      settings = await db.schoolSettings.create({ data: {} })
    }
    return NextResponse.json(settings)
  } catch (e) {
    if (e instanceof Response) return e
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PUT /api/settings — Admin or Headmaster
export async function PUT(req: NextRequest) {
  try {
    await requireRole('admin', 'headmaster')
    const body = await req.json() as Record<string, unknown>
    const data = { ...body }
    delete data.id

    // Only allow safe scalar fields
    const allowed = [
      'name', 'address', 'phone', 'email', 'academicYear',
      'attendanceCutoffTime', 'monthlyLeaveQuota', 'yearlyLeaveQuota',
    ]
    const filtered: Record<string, unknown> = {}
    for (const key of allowed) {
      if (key in data) filtered[key] = data[key]
    }

    let settings = await db.schoolSettings.findFirst()
    if (!settings) {
      settings = await db.schoolSettings.create({ data: filtered as Parameters<typeof db.schoolSettings.create>[0]['data'] })
    } else {
      settings = await db.schoolSettings.update({
        where: { id: settings.id },
        data: filtered as Parameters<typeof db.schoolSettings.update>[0]['data'],
      })
    }

    return NextResponse.json(settings)
  } catch (e) {
    if (e instanceof Response) return e
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

