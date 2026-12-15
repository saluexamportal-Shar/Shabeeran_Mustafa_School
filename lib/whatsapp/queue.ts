/**
 * WhatsApp Queue Processing Engine
 * Manages rate limiting, dry-run routing, batch enqueuing, and execution.
 */

import { db } from '@/lib/db'
import { type Prisma, WhatsAppStatus } from '@prisma/client'
import { getWhatsAppProvider } from './provider'
import { renderTemplate, TemplateLanguage } from './templates'
import { computeFeeValues } from '@/lib/fees'

const MONTH_NAMES = [
  '',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

// Sliding window rate limiter state (in-memory per worker)
const MAX_MESSAGES_PER_MINUTE = 30
const dispatchedTimestamps: number[] = []

function checkRateLimit(): boolean {
  const now = Date.now()
  const oneMinuteAgo = now - 60000

  // Filter out timestamps older than 1 minute
  while (dispatchedTimestamps.length > 0 && dispatchedTimestamps[0] < oneMinuteAgo) {
    dispatchedTimestamps.shift()
  }

  return dispatchedTimestamps.length < MAX_MESSAGES_PER_MINUTE
}

function recordDispatched() {
  dispatchedTimestamps.push(Date.now())
}

export interface EnqueueFeeRemindersOptions {
  academicYear: string
  month: number
  language?: TemplateLanguage
  dueDate?: string
  userId?: number
}

/**
 * Scans all families with outstanding fee balances for a specific month/year
 * and enqueues ONE consolidated reminder per family (never per child).
 */
export async function enqueueFeeReminders(options: EnqueueFeeRemindersOptions) {
  const { academicYear, month, language = 'EN', dueDate = '10th of this month' } = options
  const monthName = MONTH_NAMES[month] || `Month ${month}`

  // Fetch all families that have a WhatsApp number and active students
  const families = await db.family.findMany({
    where: {
      deletedAt: null,
      whatsAppNumber: { not: null },
      students: {
        some: {
          deletedAt: null,
        },
      },
    },
    include: {
      students: {
        where: { deletedAt: null },
        include: {
          class: true,
          section: true,
          studentFeeRecords: {
            where: {
              academicYear,
              month,
            },
          },
        },
      },
    },
  })

  let enqueuedCount = 0
  let skippedCount = 0
  const provider = getWhatsAppProvider()

  for (const family of families) {
    if (!family.whatsAppNumber || family.whatsAppNumber.trim().length < 8) {
      skippedCount++
      continue
    }

    let familyTotalBalance = 0
    const studentNames: string[] = []

    for (const student of family.students) {
      studentNames.push(student.name)
      const record = student.studentFeeRecords[0]
      if (record) {
        const { balance } = computeFeeValues(record)
        familyTotalBalance += balance
      }
    }

    // Only enqueue if the family has an outstanding balance
    if (familyTotalBalance > 0) {
      // Check if a pending reminder for this family and month already exists
      const existingPending = await db.whatsAppMessage.findFirst({
        where: {
          familyId: family.id,
          templateKey: 'FEE_REMINDER',
          status: WhatsAppStatus.Pending,
        },
      })

      if (existingPending) {
        skippedCount++
        continue
      }

      const payload = {
        familyId: family.id,
        familyCode: family.familyCode,
        parentName: family.parentName,
        whatsAppNumber: family.whatsAppNumber,
        childrenNames: studentNames.join(', '),
        amount: Math.round(familyTotalBalance).toLocaleString(),
        month,
        monthName,
        academicYear,
        dueDate,
        language,
      }

      const message = await db.whatsAppMessage.create({
        data: {
          familyId: family.id,
          templateKey: 'FEE_REMINDER',
          payload,
          status: WhatsAppStatus.Pending,
          provider: provider.name,
        },
      })

      await db.whatsAppLog.create({
        data: {
          messageId: message.id,
          event: 'ENQUEUED',
          detail: `Consolidated fee reminder queued for PKR ${Math.round(familyTotalBalance).toLocaleString()} (${studentNames.join(', ')})`,
        },
      })

      enqueuedCount++
    } else {
      skippedCount++
    }
  }

  return {
    enqueuedCount,
    skippedCount,
    totalFamiliesProcessed: families.length,
  }
}

/**
 * Enqueues a single notification for a specific family.
 */
export async function enqueueSingleMessage(data: {
  familyId: number
  templateKey: string
  payload: Prisma.InputJsonObject
  scheduledAt?: Date
}) {
  const provider = getWhatsAppProvider()

  const message = await db.whatsAppMessage.create({
    data: {
      familyId: data.familyId,
      templateKey: data.templateKey,
      payload: data.payload,
      status: WhatsAppStatus.Pending,
      provider: provider.name,
      scheduledAt: data.scheduledAt,
    },
  })

  await db.whatsAppLog.create({
    data: {
      messageId: message.id,
      event: 'ENQUEUED',
      detail: `Single ${data.templateKey} message queued`,
    },
  })

  return message
}

/**
 * Dispatches a batch of pending messages from the queue.
 * Respects rate limits, executes delivery (Dry-Run or Live), and writes audit logs.
 */
export async function dispatchQueue(batchLimit: number = 20) {
  const provider = getWhatsAppProvider()

  // Pull oldest pending messages
  const pendingMessages = await db.whatsAppMessage.findMany({
    where: {
      status: WhatsAppStatus.Pending,
      OR: [
        { scheduledAt: null },
        { scheduledAt: { lte: new Date() } },
      ],
    },
    include: {
      family: true,
    },
    orderBy: { createdAt: 'asc' },
    take: batchLimit,
  })

  let processed = 0
  let sent = 0
  let dry = 0
  let failed = 0
  let rateLimited = false

  for (const msg of pendingMessages) {
    if (!checkRateLimit()) {
      rateLimited = true
      break
    }

    const payload = msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
      ? msg.payload
      : {}
    const recipientPhone = payload.whatsAppNumber || msg.family.whatsAppNumber
    const lang = payload.language === 'UR' ? 'UR' : 'EN'
    const renderedText = renderTemplate(msg.templateKey, lang, payload)

    try {
      const result = await provider.send({
        to: typeof recipientPhone === 'string' ? recipientPhone : null,
        templateKey: msg.templateKey,
        payload,
        renderedText,
      })

      recordDispatched()
      processed++

      if (result.success) {
        const newStatus = provider.isDryRun ? WhatsAppStatus.Dry : WhatsAppStatus.Sent
        await db.whatsAppMessage.update({
          where: { id: msg.id },
          data: {
            status: newStatus,
            provider: result.provider,
            sentAt: new Date(),
            errorMessage: null,
          },
        })

        await db.whatsAppLog.create({
          data: {
            messageId: msg.id,
            event: provider.isDryRun ? 'DRY_RUN_DELIVERY' : 'SENT',
            detail: `Delivered to ${recipientPhone} (External ID: ${result.externalId || 'simulated'})`,
          },
        })

        if (provider.isDryRun) dry++
        else sent++
      } else {
        const nextRetry = msg.retryCount + 1
        const willFailPermanently = nextRetry >= 3
        const newStatus = willFailPermanently ? WhatsAppStatus.Failed : WhatsAppStatus.Pending

        await db.whatsAppMessage.update({
          where: { id: msg.id },
          data: {
            status: newStatus,
            retryCount: nextRetry,
            errorMessage: result.error || 'Unknown dispatch failure',
          },
        })

        await db.whatsAppLog.create({
          data: {
            messageId: msg.id,
            event: 'DISPATCH_ERROR',
            detail: `Attempt ${nextRetry} failed: ${result.error || 'Unknown error'}${willFailPermanently ? ' (Status set to Failed)' : ''}`,
          },
        })

        failed++
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : undefined
      processed++
      failed++
      await db.whatsAppMessage.update({
        where: { id: msg.id },
        data: {
          retryCount: { increment: 1 },
          errorMessage: message || 'Unexpected exception during dispatch',
          status: msg.retryCount >= 2 ? WhatsAppStatus.Failed : WhatsAppStatus.Pending,
        },
      })

      await db.whatsAppLog.create({
        data: {
          messageId: msg.id,
          event: 'EXCEPTION',
          detail: message || 'Unhandled error during dispatch processing',
        },
      })
    }
  }

  const remainingPending = await db.whatsAppMessage.count({
    where: { status: WhatsAppStatus.Pending },
  })

  return {
    processed,
    sent,
    dry,
    failed,
    remainingPending,
    rateLimited,
    provider: provider.name,
    isDryRun: provider.isDryRun,
  }
}
