import { db } from './db'
import { headers } from 'next/headers'
import type { Prisma } from '@prisma/client'

export async function writeAuditLog({
  userId,
  action,
  entityType,
  entityId,
  oldValue,
  newValue,
}: {
  userId?: number | string
  action: string
  entityType: string
  entityId: string | number
  oldValue?: unknown
  newValue?: unknown
}) {
  try {
    const headersList = await headers()
    const ip =
      headersList.get('x-forwarded-for')?.split(',')[0].trim() ??
      headersList.get('x-real-ip') ??
      'unknown'

    const parsedUserId = userId ? parseInt(String(userId), 10) || 1 : 1

    await db.auditLog.create({
      data: {
        userId: parsedUserId,
        action,
        entityType,
        entityId: String(entityId),
        oldValue: (oldValue as Prisma.InputJsonValue) ?? undefined,
        newValue: (newValue as Prisma.InputJsonValue) ?? undefined,
        ip,
      },
    })
  } catch (err) {
    // Audit log failures must never break the main operation
    console.error('[AuditLog] Failed to write:', err)
  }
}

export async function writeLoginLog({
  userId,
  username,
  success,
  failReason,
}: {
  userId?: number
  username: string
  success: boolean
  failReason?: string
}) {
  try {
    const headersList = await headers()
    const ip =
      headersList.get('x-forwarded-for')?.split(',')[0].trim() ??
      headersList.get('x-real-ip') ??
      'unknown'
    const userAgent = headersList.get('user-agent') ?? undefined

    await db.loginLog.create({
      data: {
        userId,
        username,
        ip,
        userAgent,
        success,
        failReason,
      },
    })
  } catch (err) {
    console.error('[LoginLog] Failed to write:', err)
  }
}

