import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { computeFeeValues } from '@/lib/fees'

// POST /api/fees/payments/[id]/reverse — Reverse a payment
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()

    if (user.role !== 'admin' && user.role !== 'accountant') {
      return NextResponse.json(
        { error: 'Forbidden: Only Administrators and Accountants can reverse payments.' },
        { status: 403 }
      )
    }

    const { id } = await params
    const paymentId = parseInt(id)

    if (isNaN(paymentId)) {
      return NextResponse.json({ error: 'Invalid payment ID' }, { status: 400 })
    }

    const body = await req.json()
    const { reversalReason } = body

    if (!reversalReason || !reversalReason.trim()) {
      return NextResponse.json(
        { error: 'reversalReason is mandatory when executing a payment reversal' },
        { status: 400 }
      )
    }

    const payment = await db.payment.findUnique({
      where: { id: paymentId },
      include: {
        paymentAllocations: true,
      },
    })

    if (!payment) {
      return NextResponse.json({ error: 'Payment record not found' }, { status: 404 })
    }

    if (payment.reversedAt) {
      return NextResponse.json(
        { error: `Payment was already reversed on ${payment.reversedAt.toISOString()}` },
        { status: 400 }
      )
    }

    const userIdInt = parseInt(user.id, 10) || 1

    // Reverse payment in a transaction
    await db.$transaction(async (tx) => {
      // 1. Mark Payment as reversed
      await tx.payment.update({
        where: { id: paymentId },
        data: {
          reversedBy: userIdInt,
          reversedAt: new Date(),
          reversalReason: reversalReason.trim(),
        },
      })

      // 2. Decrement paid amount on each allocated fee record and recompute status
      for (const alloc of payment.paymentAllocations) {
        const feeRecord = await tx.studentFeeRecord.findUnique({
          where: { id: alloc.studentFeeRecordId },
        })

        if (feeRecord) {
          const newPaid = Math.max(0, Number(feeRecord.paid) - Number(alloc.amount))
          const { status } = computeFeeValues({
            monthlyFee: Number(feeRecord.monthlyFee),
            fine: Number(feeRecord.fine),
            discount: Number(feeRecord.discount),
            previousDues: Number(feeRecord.previousDues),
            paid: newPaid,
            month: feeRecord.month,
            academicYear: feeRecord.academicYear,
          })

          await tx.studentFeeRecord.update({
            where: { id: alloc.studentFeeRecordId },
            data: {
              paid: newPaid,
              status,
            },
          })
        }
      }
    })

    await writeAuditLog({
      userId: user.id,
      action: 'REVERSE_PAYMENT',
      entityType: 'Payment',
      entityId: paymentId,
      oldValue: {
        receiptNumber: payment.receiptNumber,
        amount: Number(payment.amount),
        status: 'Active',
      },
      newValue: {
        receiptNumber: payment.receiptNumber,
        reversedBy: userIdInt,
        reversalReason: reversalReason.trim(),
      },
    })

    return NextResponse.json({
      success: true,
      message: `Payment ${payment.receiptNumber} successfully reversed. Outstanding balances updated.`,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error reversing payment:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
