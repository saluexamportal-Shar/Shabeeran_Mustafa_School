import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/permissions'
import { type Prisma, WhatsAppStatus } from '@prisma/client'
import { enqueueFeeReminders, enqueueSingleMessage, dispatchQueue } from '@/lib/whatsapp/queue'
import { getWhatsAppProvider } from '@/lib/whatsapp/provider'

export async function GET(req: NextRequest) {
  try {
    await requireRole('admin', 'accountant')

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') || '25', 10)))
    const status = searchParams.get('status')
    const search = searchParams.get('search')?.trim()

    const where: Prisma.WhatsAppMessageWhereInput = {}

    if (status && status !== 'all') {
      where.status = status as WhatsAppStatus
    }

    if (search) {
      where.OR = [
        { family: { parentName: { contains: search, mode: 'insensitive' } } },
        { family: { whatsAppNumber: { contains: search } } },
        { family: { familyCode: { contains: search, mode: 'insensitive' } } },
      ]
    }

    const [items, total, statsPending, statsDry, statsSent, statsFailed] = await Promise.all([
      db.whatsAppMessage.findMany({
        where,
        include: {
          family: {
            select: {
              id: true,
              familyCode: true,
              parentName: true,
              whatsAppNumber: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.whatsAppMessage.count({ where }),
      db.whatsAppMessage.count({ where: { status: WhatsAppStatus.Pending } }),
      db.whatsAppMessage.count({ where: { status: WhatsAppStatus.Dry } }),
      db.whatsAppMessage.count({ where: { status: WhatsAppStatus.Sent } }),
      db.whatsAppMessage.count({ where: { status: WhatsAppStatus.Failed } }),
    ])

    const provider = getWhatsAppProvider()

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      stats: {
        total: statsPending + statsDry + statsSent + statsFailed,
        pending: statsPending,
        dry: statsDry,
        sent: statsSent,
        failed: statsFailed,
        provider: provider.name,
        isDryRun: provider.isDryRun,
      },
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching WhatsApp queue:', err)
    return NextResponse.json({ error: 'Failed to fetch WhatsApp queue' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole('admin', 'accountant')
    const body = await req.json()
    const { action } = body

    if (action === 'enqueue_fee_reminders') {
      const { academicYear, month, language, dueDate } = body

      if (!academicYear || !month) {
        return NextResponse.json(
          { error: 'academicYear and month are required' },
          { status: 400 }
        )
      }

      const result = await enqueueFeeReminders({
        academicYear,
        month: parseInt(String(month), 10),
        language: language || 'EN',
        dueDate,
        userId: parseInt(user.id, 10),
      })

      return NextResponse.json({
        message: `Successfully queued ${result.enqueuedCount} fee reminders (${result.skippedCount} skipped/paid/duplicate)`,
        ...result,
      })
    }

    if (action === 'dispatch') {
      const batchLimit = parseInt(body.batchLimit || '20', 10)
      const result = await dispatchQueue(batchLimit)
      return NextResponse.json({
        message: `Processed ${result.processed} messages (${result.dry} dry-run, ${result.sent} live, ${result.failed} failed)`,
        ...result,
      })
    }

    if (action === 'retry') {
      const messageId = parseInt(body.messageId, 10)
      if (!messageId) {
        return NextResponse.json({ error: 'messageId is required' }, { status: 400 })
      }

      const msg = await db.whatsAppMessage.update({
        where: { id: messageId },
        data: {
          status: WhatsAppStatus.Pending,
          errorMessage: null,
        },
      })

      await db.whatsAppLog.create({
        data: {
          messageId,
          event: 'RETRY_REQUESTED',
          detail: `User ${user.username} manually requested queue retry`,
        },
      })

      return NextResponse.json({ message: 'Message requeued', item: msg })
    }

    if (action === 'delete') {
      const messageId = parseInt(body.messageId, 10)
      if (!messageId) {
        return NextResponse.json({ error: 'messageId is required' }, { status: 400 })
      }

      await db.whatsAppLog.deleteMany({ where: { messageId } })
      await db.whatsAppMessage.delete({ where: { id: messageId } })

      return NextResponse.json({ message: 'Message removed from queue' })
    }

    if (action === 'send_single') {
      const { familyId, templateKey, payload } = body
      if (!familyId || !templateKey || !payload) {
        return NextResponse.json({ error: 'Missing familyId, templateKey or payload' }, { status: 400 })
      }

      const msg = await enqueueSingleMessage({
        familyId: parseInt(familyId, 10),
        templateKey,
        payload,
      })

      return NextResponse.json({ message: 'Single message enqueued', item: msg })
    }

    return NextResponse.json({ error: `Unknown action: "${action}"` }, { status: 400 })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error in WhatsApp queue action:', err)
    return NextResponse.json(
      { error: (err instanceof Error && err.message) || 'Failed to process WhatsApp action' },
      { status: 500 }
    )
  }
}

