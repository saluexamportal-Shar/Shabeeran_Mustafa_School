import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { computeFeeValues, generateReceiptNumber } from '@/lib/fees'
import { resolveFeeFamilyScope } from '@/lib/fee-access'
import type { PaymentMode } from '@prisma/client'

// GET /api/fees/payments — List payments
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    const familyScope = await resolveFeeFamilyScope(user)
    if (familyScope.kind === 'denied') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (familyScope.kind === 'unlinked') {
      return NextResponse.json({ error: 'No linked family or student record' }, { status: 404 })
    }

    const familyIdParam = searchParams.get('familyId')
    let targetFamilyId =
      familyScope.kind === 'family' || familyScope.kind === 'student'
        ? familyScope.familyId
        : undefined

    if (familyScope.kind === 'all' && familyIdParam) {
      targetFamilyId = parseInt(familyIdParam, 10)
      if (!Number.isInteger(targetFamilyId) || targetFamilyId < 1) {
        return NextResponse.json({ error: 'Invalid familyId' }, { status: 400 })
      }
    }

    const payments = await db.payment.findMany({
      where: familyScope.kind === 'student'
        ? {
            familyId: familyScope.familyId,
            paymentAllocations: { some: { studentId: familyScope.studentId } },
          }
        : targetFamilyId
          ? { familyId: targetFamilyId }
          : {},
      include: {
        family: {
          select: {
            id: true,
            familyCode: true,
            parentName: true,
            whatsAppNumber: true,
          },
        },
        paymentAllocations: {
          where: familyScope.kind === 'student' ? { studentId: familyScope.studentId } : undefined,
          include: {
            student: { select: { id: true, name: true, rollNumber: true } },
            studentFeeRecord: { select: { month: true, academicYear: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    const scopedPayments = familyScope.kind === 'student'
      ? payments.map((payment) => ({
          ...payment,
          amount: payment.paymentAllocations.reduce(
            (total, allocation) => total + Number(allocation.amount),
            0
          ),
        }))
      : payments

    return NextResponse.json({ payments: scopedPayments })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching payments:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/fees/payments — Record a new payment (Accountant & Admin ONLY)
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (user.role !== 'admin' && user.role !== 'headmaster' && user.role !== 'accountant') {
      return NextResponse.json(
        { error: 'Forbidden: Only Administrators, Headmasters, and Accountants can record payments.' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const { familyId, amount, paymentDate, paymentMode, notes, allocations } = body

    if (!familyId || !amount || !paymentMode) {
      return NextResponse.json(
        { error: 'Missing required payment fields: familyId, amount, paymentMode' },
        { status: 400 }
      )
    }

    const famId = parseInt(familyId)
    const payAmount = parseFloat(amount)

    if (isNaN(famId) || isNaN(payAmount) || payAmount <= 0) {
      return NextResponse.json({ error: 'Invalid familyId or payment amount' }, { status: 400 })
    }

    if (!['Cash', 'Online', 'Cheque'].includes(paymentMode)) {
      return NextResponse.json(
        { error: 'Invalid paymentMode. Must be Cash, Online, or Cheque' },
        { status: 400 }
      )
    }

    const receiptNumber = await generateReceiptNumber()
    const dateObj = paymentDate ? new Date(paymentDate) : new Date()
    const userIdInt = parseInt(user.id, 10) || 1

    // Fetch unpaid or partial fee records for this family
    const unpaidRecords = await db.studentFeeRecord.findMany({
      where: {
        familyId: famId,
        status: { not: 'Paid' },
      },
      orderBy: [{ month: 'asc' }, { studentId: 'asc' }],
    })

    // Determine allocations across children
    let remainingPayment = payAmount
    const allocationPlans: {
      studentFeeRecordId: number
      studentId: number
      amount: number
    }[] = []

    if (Array.isArray(allocations) && allocations.length > 0) {
      // Manual allocations supplied by user
      for (const a of allocations) {
        if (!a.studentFeeRecordId || !a.amount || a.amount <= 0) continue
        const rec = unpaidRecords.find((r) => r.id === parseInt(a.studentFeeRecordId))
        if (rec) {
          allocationPlans.push({
            studentFeeRecordId: rec.id,
            studentId: rec.studentId,
            amount: parseFloat(a.amount),
          })
        }
      }
    } else {
      // Auto-allocation across oldest unpaid records
      for (const rec of unpaidRecords) {
        if (remainingPayment <= 0) break
        const { balance } = computeFeeValues(rec)
        if (balance <= 0) continue

        const alloc = Math.min(remainingPayment, balance)
        allocationPlans.push({
          studentFeeRecordId: rec.id,
          studentId: rec.studentId,
          amount: alloc,
        })
        remainingPayment -= alloc
      }
    }

    // Execute in a database transaction
    const result = await db.$transaction(async (tx) => {
      // 1. Create Payment record
      const payment = await tx.payment.create({
        data: {
          familyId: famId,
          amount: payAmount,
          paymentDate: dateObj,
          paymentMode: paymentMode as PaymentMode,
          receiptNumber,
          notes: notes?.trim() || null,
          recordedBy: userIdInt,
        },
      })

      // 2. Create Payment Allocations and update fee records
      for (const plan of allocationPlans) {
        await tx.paymentAllocation.create({
          data: {
            paymentId: payment.id,
            studentFeeRecordId: plan.studentFeeRecordId,
            studentId: plan.studentId,
            amount: plan.amount,
          },
        })

        // Increment paid and update status
        const feeRecord = await tx.studentFeeRecord.findUnique({
          where: { id: plan.studentFeeRecordId },
        })

        if (feeRecord) {
          const newPaid = Number(feeRecord.paid) + plan.amount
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
            where: { id: plan.studentFeeRecordId },
            data: {
              paid: newPaid,
              status,
            },
          })
        }
      }

      return payment
    })

    await writeAuditLog({
      userId: user.id,
      action: 'CREATE',
      entityType: 'Payment',
      entityId: result.id,
      newValue: {
        receiptNumber,
        familyId: famId,
        amount: payAmount,
        paymentMode,
        allocationsCount: allocationPlans.length,
      },
    })

    return NextResponse.json({
      success: true,
      payment: result,
      receiptNumber: result.receiptNumber,
      allocationsCount: allocationPlans.length,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error recording payment:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
