import { db } from './db'
import type { FeePaymentStatus } from '@prisma/client'

export interface EnrichedFeeRecord {
  id: number
  studentId: number
  familyId: number
  classId: number
  academicYear: string
  month: number
  monthlyFee: number
  fine: number
  discount: number
  previousDues: number
  paid: number
  totalDue: number
  balance: number
  status: FeePaymentStatus
  createdAt: Date
  updatedAt: Date
  student: {
    id: number
    name: string
    rollNumber: string
    studentCode: string
    class: { name: string }
    section: { name: string }
  }
  family: {
    id: number
    familyCode: string
    parentName: string
    whatsAppNumber?: string | null
  }
}

/**
 * Computes monetary values and payment status server-side.
 */
export function computeFeeValues(r: {
  monthlyFee: number | string | { toNumber?: () => number }
  fine: number | string | { toNumber?: () => number }
  discount: number | string | { toNumber?: () => number }
  previousDues: number | string | { toNumber?: () => number }
  paid: number | string | { toNumber?: () => number }
  month?: number
  academicYear?: string
}): {
  totalDue: number
  balance: number
  status: FeePaymentStatus
} {
  const toNum = (val: unknown): number => {
    if (val === null || val === undefined) return 0
    if (typeof val === 'number') return val
    if (typeof val === 'object' && val && 'toNumber' in val && typeof (val as { toNumber: () => number }).toNumber === 'function') {
      return (val as { toNumber: () => number }).toNumber()
    }
    const n = parseFloat(String(val))
    return isNaN(n) ? 0 : n
  }

  const monthlyFee = toNum(r.monthlyFee)
  const fine = toNum(r.fine)
  const discount = toNum(r.discount)
  const previousDues = toNum(r.previousDues)
  const paid = toNum(r.paid)

  // totalDue = monthlyFee + fine + previousDues - discount
  const totalDue = Math.max(0, monthlyFee + fine + previousDues - discount)
  // balance = totalDue - paid
  const balance = Math.max(0, totalDue - paid)

  let status: FeePaymentStatus = 'Unpaid'
  if (balance <= 0 && totalDue > 0) {
    status = 'Paid'
  } else if (paid > 0 && balance > 0) {
    status = 'Partial'
  } else if (balance > 0) {
    // Check if month has passed in current academic session
    const now = new Date()
    const currentMonth = now.getUTCMonth() + 1
    if (r.month && r.month < currentMonth) {
      status = 'Overdue'
    } else {
      status = 'Unpaid'
    }
  } else if (totalDue === 0) {
    status = 'Paid'
  }

  return { totalDue, balance, status }
}

/**
 * Generates bulk fee records for a month and academic year.
 * Applies fee structure, sibling discounts, and rolls forward previous dues.
 */
export async function generateMonthlyFeeRecords(
  month: number,
  academicYear: string
): Promise<{ createdCount: number; updatedCount: number; totalProcessed: number }> {
  const settings = await db.schoolSettings.findFirst({
    select: {
      siblingDiscount2nd: true,
      siblingDiscount3rd: true,
    },
  })

  const discount2ndPct = Number(settings?.siblingDiscount2nd ?? 10)
  const discount3rdPct = Number(settings?.siblingDiscount3rd ?? 15)

  // 1. Fetch fee structures for this academic year
  const feeStructures = await db.feeStructure.findMany({
    where: { academicYear },
  })
  const classFeeMap = new Map<number, number>()
  feeStructures.forEach((fs) => {
    classFeeMap.set(
      fs.classId,
      Number(fs.monthlyFee) + Number(fs.labFee) + Number(fs.sportsFee)
    )
  })

  // 2. Fetch all active families with active students
  const families = await db.family.findMany({
    include: {
      students: {
        where: { deletedAt: null, status: 'active' },
        orderBy: [{ admissionDate: 'asc' }, { id: 'asc' }],
        include: { class: true },
      },
    },
  })

  let createdCount = 0
  let updatedCount = 0
  let totalProcessed = 0

  // Previous month index for dues carryover
  const prevMonth = month === 1 ? 12 : month - 1
  const prevAcademicYear = academicYear

  for (const family of families) {
    if (family.students.length === 0) continue

    // Children ordered by seniority (1st child, 2nd child, 3rd+ child)
    for (let i = 0; i < family.students.length; i++) {
      const student = family.students[i]
      totalProcessed++

      // Default base fee from class fee structure (or fallback 1500)
      const baseFee = classFeeMap.get(student.classId) ?? 1500

      // Calculate sibling discount
      let discountPct = 0
      if (i === 1) {
        discountPct = discount2ndPct
      } else if (i >= 2) {
        discountPct = discount3rdPct
      }
      const discountAmount = Math.round((baseFee * discountPct) / 100)

      // Query previous month balance to roll forward as previousDues
      let carriedPreviousDues = 0
      const prevRecord = await db.studentFeeRecord.findUnique({
        where: {
          studentId_academicYear_month: {
            studentId: student.id,
            academicYear: prevAcademicYear,
            month: prevMonth,
          },
        },
      })

      if (prevRecord) {
        const { balance } = computeFeeValues(prevRecord)
        carriedPreviousDues = balance
      }

      // Check if fee record already exists for this month
      const existing = await db.studentFeeRecord.findUnique({
        where: {
          studentId_academicYear_month: {
            studentId: student.id,
            academicYear,
            month,
          },
        },
      })

      const values = computeFeeValues({
        monthlyFee: baseFee,
        fine: existing ? Number(existing.fine) : 0,
        discount: discountAmount,
        previousDues: carriedPreviousDues,
        paid: existing ? Number(existing.paid) : 0,
        month,
        academicYear,
      })

      if (existing) {
        // If not already paid, update base rates and previous dues
        if (Number(existing.paid) === 0) {
          await db.studentFeeRecord.update({
            where: { id: existing.id },
            data: {
              monthlyFee: baseFee,
              discount: discountAmount,
              previousDues: carriedPreviousDues,
              status: values.status,
            },
          })
          updatedCount++
        }
      } else {
        await db.studentFeeRecord.create({
          data: {
            studentId: student.id,
            familyId: family.id,
            classId: student.classId,
            academicYear,
            month,
            monthlyFee: baseFee,
            fine: 0,
            discount: discountAmount,
            previousDues: carriedPreviousDues,
            paid: 0,
            status: values.status,
          },
        })
        createdCount++
      }
    }
  }

  return { createdCount, updatedCount, totalProcessed }
}

/**
 * Generates sequential receipt numbers in format: RCP-YYYYMM-XXXX
 */
export async function generateReceiptNumber(): Promise<string> {
  const now = new Date()
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const prefix = `RCP-${yearMonth}-`

  const latestPayment = await db.payment.findFirst({
    where: {
      receiptNumber: { startsWith: prefix },
    },
    orderBy: { id: 'desc' },
    select: { receiptNumber: true },
  })

  let seq = 1
  if (latestPayment?.receiptNumber) {
    const parts = latestPayment.receiptNumber.split('-')
    const lastSeq = parseInt(parts[2], 10)
    if (!isNaN(lastSeq)) seq = lastSeq + 1
  }

  return `${prefix}${String(seq).padStart(4, '0')}`
}
