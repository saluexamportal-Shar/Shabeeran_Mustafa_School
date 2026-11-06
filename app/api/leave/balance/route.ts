import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { getStaffLeaveBalance } from '@/lib/leave'

// GET /api/leave/balance?staffId=...
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const staffIdParam = searchParams.get('staffId')

    let staffId: number
    const isPrivileged = user.role === 'admin' || user.role === 'headmaster'

    if (!isPrivileged) {
      if (user.role !== 'teacher' || !user.staffId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      staffId = user.staffId
    } else {
      if (!staffIdParam) {
        return NextResponse.json({ error: 'staffId is required' }, { status: 400 })
      }
      staffId = parseInt(staffIdParam)
    }

    const balance = await getStaffLeaveBalance(staffId)
    return NextResponse.json(balance)
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching leave balance:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

