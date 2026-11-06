import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/permissions'

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole('admin', 'accountant')
    const { id } = await context.params
    const messageId = parseInt(id, 10)

    if (isNaN(messageId)) {
      return NextResponse.json({ error: 'Invalid message ID' }, { status: 400 })
    }

    const message = await db.whatsAppMessage.findUnique({
      where: { id: messageId },
      include: {
        family: true,
        logs: {
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    if (!message) {
      return NextResponse.json({ error: 'WhatsApp message not found' }, { status: 404 })
    }

    return NextResponse.json({ message })
  } catch (err: any) {
    if (err instanceof Response) return err
    console.error('Error fetching WhatsApp message logs:', err)
    return NextResponse.json({ error: 'Failed to fetch message logs' }, { status: 500 })
  }
}

