import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'

// GET /api/teacher-attendance/markers
export async function GET() {
  try {
    const user = await requireAuth()

    if (user.role !== 'admin' && user.role !== 'headmaster') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const markers = await db.attendanceMarkerAssignment.findMany({
      include: {
        staff: {
          select: {
            id: true,
            name: true,
            staffCode: true,
            designation: true,
            phone: true,
            photoUrl: true,
          },
        },
        section: {
          select: {
            id: true,
            name: true,
            class: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const formatted = markers.map((m) => {
      const start = new Date(m.startDate)
      const end = new Date(m.endDate)
      const isActive = today >= start && today <= end

      return {
        id: m.id,
        staffId: m.staffId,
        staff: m.staff,
        markerType: m.markerType,
        section: m.section
          ? {
              id: m.section.id,
              name: m.section.name,
              className: m.section.class.name,
            }
          : null,
        startDate: m.startDate.toISOString().split('T')[0],
        endDate: m.endDate.toISOString().split('T')[0],
        isActive,
        createdAt: m.createdAt,
      }
    })

    return NextResponse.json({ markers: formatted })
  } catch (error) {
    console.error('Error fetching attendance markers:', error)
    return NextResponse.json({ error: 'Failed to retrieve attendance markers' }, { status: 500 })
  }
}

// POST /api/teacher-attendance/markers
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (user.role !== 'admin' && user.role !== 'headmaster') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const staffId = parseInt(body.staffId)
    const markerType = body.markerType === 'student' ? 'student' : 'teacher'
    const sectionId = body.sectionId ? parseInt(body.sectionId) : null
    const startDateInput = body.startDate
    const endDateInput = body.endDate

    if (!staffId || !startDateInput || !endDateInput) {
      return NextResponse.json(
        { error: 'Staff member, start date, and end date are required' },
        { status: 400 }
      )
    }

    const startDate = new Date(`${startDateInput}T00:00:00.000Z`)
    const endDate = new Date(`${endDateInput}T00:00:00.000Z`)

    if (endDate < startDate) {
      return NextResponse.json(
        { error: 'End date cannot be earlier than start date' },
        { status: 400 }
      )
    }

    // Verify staff member exists
    const staff = await db.staff.findUnique({
      where: { id: staffId },
      select: { id: true, name: true },
    })

    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }

    const marker = await db.attendanceMarkerAssignment.create({
      data: {
        staffId,
        markerType,
        sectionId: markerType === 'student' ? sectionId : null,
        startDate,
        endDate,
        assignedBy: parseInt(user.id) || 1,
      },
    })

    await writeAuditLog({
      userId: user.id,
      action: 'CREATE',
      entityType: 'AttendanceMarkerAssignment',
      entityId: marker.id,
      newValue: {
        staffId,
        staffName: staff.name,
        markerType,
        sectionId,
        startDate: startDateInput,
        endDate: endDateInput,
      },
    })

    return NextResponse.json({
      message: `Assigned ${staff.name} as ${markerType === 'teacher' ? 'Faculty Gate Marker' : 'Student Attendance Marker'}`,
      marker,
    })
  } catch (error) {
    console.error('Error creating marker assignment:', error)
    return NextResponse.json({ error: 'Failed to assign attendance marker' }, { status: 500 })
  }
}

// DELETE /api/teacher-attendance/markers?id=123
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (user.role !== 'admin' && user.role !== 'headmaster') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const id = parseInt(searchParams.get('id') || '')

    if (!id) {
      return NextResponse.json({ error: 'Marker assignment ID is required' }, { status: 400 })
    }

    const existing = await db.attendanceMarkerAssignment.findUnique({
      where: { id },
      include: { staff: { select: { name: true } } },
    })

    if (!existing) {
      return NextResponse.json({ error: 'Marker assignment not found' }, { status: 404 })
    }

    await db.attendanceMarkerAssignment.delete({ where: { id } })

    await writeAuditLog({
      userId: user.id,
      action: 'DELETE',
      entityType: 'AttendanceMarkerAssignment',
      entityId: id,
      oldValue: {
        staffId: existing.staffId,
        staffName: existing.staff.name,
        markerType: existing.markerType,
      },
    })

    return NextResponse.json({ message: 'Attendance marker assignment removed successfully' })
  } catch (error) {
    console.error('Error deleting marker assignment:', error)
    return NextResponse.json({ error: 'Failed to delete attendance marker' }, { status: 500 })
  }
}

