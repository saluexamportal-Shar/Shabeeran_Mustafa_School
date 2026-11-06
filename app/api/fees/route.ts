import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { computeFeeValues, generateMonthlyFeeRecords } from '@/lib/fees'
import type { FeePaymentStatus, Prisma } from '@prisma/client'

// GET /api/fees
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'accountant' &&
      user.role !== 'parent' &&
      user.role !== 'student'
    ) {
      return NextResponse.json(
        { error: 'You do not have permission to access fee records.' },
        { status: 403 }
      )
    }

    const familyIdParam = searchParams.get('familyId')
    const studentIdParam = searchParams.get('studentId')
    const classIdParam = searchParams.get('classId')
    const monthParam = searchParams.get('month')
    const statusParam = searchParams.get('status') as FeePaymentStatus | null
    const searchParam = searchParams.get('search')
    let academicYear = searchParams.get('academicYear')

    if (!academicYear) {
      const settings = await db.schoolSettings.findFirst({ select: { academicYear: true } })
      academicYear = settings?.academicYear || '2026-27'
    }

    // Role-based scoping
    let targetFamilyId: number | undefined
    let targetStudentId: number | undefined

    if (user.role === 'parent') {
      if (!user.familyId) {
        return NextResponse.json({ error: 'No family record linked to parent account' }, { status: 404 })
      }
      targetFamilyId = user.familyId
    } else if (user.role === 'student') {
      if (!user.studentId) {
        return NextResponse.json({ error: 'No student record linked to student account' }, { status: 404 })
      }
      targetStudentId = user.studentId
    } else {
      // Admin, Accountant, Headmaster
      if (familyIdParam) targetFamilyId = parseInt(familyIdParam, 10)
      if (studentIdParam) targetStudentId = parseInt(studentIdParam, 10)
    }

    const where: Prisma.StudentFeeRecordWhereInput = {
      academicYear,
    }

    if (targetFamilyId) where.familyId = targetFamilyId
    if (targetStudentId) where.studentId = targetStudentId
    if (classIdParam && !targetStudentId) where.classId = parseInt(classIdParam, 10)
    if (monthParam) where.month = parseInt(monthParam, 10)
    if (statusParam && ['Paid', 'Partial', 'Unpaid', 'Overdue'].includes(statusParam)) {
      where.status = statusParam
    }

    if (searchParam && searchParam.trim()) {
      const s = searchParam.trim()
      where.OR = [
        { student: { name: { contains: s, mode: 'insensitive' } } },
        { student: { studentCode: { contains: s, mode: 'insensitive' } } },
        { student: { rollNumber: { contains: s, mode: 'insensitive' } } },
        { family: { parentName: { contains: s, mode: 'insensitive' } } },
        { family: { familyCode: { contains: s, mode: 'insensitive' } } },
      ]
    }

    const records = await db.studentFeeRecord.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            name: true,
            rollNumber: true,
            studentCode: true,
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
          },
        },
        family: {
          select: {
            id: true,
            familyCode: true,
            parentName: true,
            whatsAppNumber: true,
          },
        },
      },
      orderBy: [
        { familyId: 'asc' },
        { student: { rollNumber: 'asc' } },
      ],
    })

    // Compute server-side monetary values for every row
    let totalBilled = 0
    let totalCollected = 0
    let totalOutstanding = 0
    let defaultersCount = 0

    const enrichedRecords = records.map((r) => {
      const { totalDue, balance, status } = computeFeeValues({
        monthlyFee: r.monthlyFee,
        fine: r.fine,
        discount: r.discount,
        previousDues: r.previousDues,
        paid: r.paid,
        month: r.month,
        academicYear: r.academicYear,
      })

      totalBilled += totalDue
      totalCollected += Number(r.paid)
      totalOutstanding += balance

      if (balance > 0 && (status === 'Unpaid' || status === 'Overdue')) {
        defaultersCount++
      }

      return {
        id: r.id,
        studentId: r.studentId,
        familyId: r.familyId,
        classId: r.classId,
        academicYear: r.academicYear,
        month: r.month,
        monthlyFee: Number(r.monthlyFee),
        fine: Number(r.fine),
        discount: Number(r.discount),
        previousDues: Number(r.previousDues),
        paid: Number(r.paid),
        totalDue,
        balance,
        status,
        adjustmentReason: r.adjustmentReason,
        adjustedBy: r.adjustedBy,
        adjustedAt: r.adjustedAt,
        student: r.student,
        family: r.family,
      }
    })

    // Monthly Trend Analysis for Admin / Headmaster / Accountant
    let monthlyTrend: { month: string; monthNum: number; Billed: number; Collected: number; Outstanding: number }[] = []
    if (user.role === 'admin' || user.role === 'headmaster' || user.role === 'accountant') {
      const allYearRecords = await db.studentFeeRecord.findMany({
        where: { academicYear },
        select: {
          month: true,
          monthlyFee: true,
          fine: true,
          discount: true,
          previousDues: true,
          paid: true,
        },
      })

      const monthMap = new Map<number, { Billed: number; Collected: number; Outstanding: number }>()
      for (let m = 1; m <= 12; m++) {
        monthMap.set(m, { Billed: 0, Collected: 0, Outstanding: 0 })
      }

      for (const rec of allYearRecords) {
        const { totalDue, balance } = computeFeeValues(rec)
        const cur = monthMap.get(rec.month) || { Billed: 0, Collected: 0, Outstanding: 0 }
        cur.Billed += totalDue
        cur.Collected += Number(rec.paid)
        cur.Outstanding += balance
        monthMap.set(rec.month, cur)
      }

      const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      monthlyTrend = Array.from(monthMap.entries()).map(([mNum, stats]) => ({
        month: MONTH_SHORT[mNum - 1],
        monthNum: mNum,
        Billed: Math.round(stats.Billed),
        Collected: Math.round(stats.Collected),
        Outstanding: Math.round(stats.Outstanding),
      }))
    }

    return NextResponse.json({
      academicYear,
      records: enrichedRecords,
      totalCount: enrichedRecords.length,
      summary: {
        totalBilled,
        totalCollected,
        totalOutstanding,
        defaultersCount,
        collectionRate: totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0,
      },
      monthlyTrend,
    })
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error fetching fee records:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/fees — Batch Roster & Fee Adjustments
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const { action } = body

    // 1. Bulk Generate Fee Records for a Month (Accountant, Headmaster, or Admin)
    if (action === 'generate') {
      if (user.role !== 'admin' && user.role !== 'headmaster' && user.role !== 'accountant') {
        return NextResponse.json(
          { error: 'Forbidden: Insufficient privileges to generate monthly fee roster.' },
          { status: 403 }
        )
      }

      const { month, academicYear: customYear } = body
      if (!month || month < 1 || month > 12) {
        return NextResponse.json({ error: 'Valid month (1-12) is required' }, { status: 400 })
      }

      let academicYear = customYear
      if (!academicYear) {
        const settings = await db.schoolSettings.findFirst({ select: { academicYear: true } })
        academicYear = settings?.academicYear || '2026-27'
      }

      const result = await generateMonthlyFeeRecords(Number(month), academicYear)

      await writeAuditLog({
        userId: parseInt(user.id, 10),
        action: 'CREATE',
        entityType: 'FeeRoster',
        entityId: `${academicYear}-${month}`,
        newValue: result,
      })

      return NextResponse.json({
        success: true,
        message: `Generated monthly fee records for Month ${month} (${academicYear})`,
        ...result,
      })
    }

    // 2. Official Fee Adjustment & Concession (HEADMASTER OR SYSTEM ADMIN ONLY!)
    if (action === 'adjust_fee' || action === 'update_cell') {
      // STRICT REQUIREMENT: No casual row editing! Only Headmaster or System Administrator can modify fee figures!
      if (user.role !== 'admin' && user.role !== 'headmaster') {
        return NextResponse.json(
          { error: 'Forbidden: Fee adjustments, fine waivers, and concession edits can ONLY be authorized by Headmaster (HM) or System Administrator.' },
          { status: 403 }
        )
      }

      const { id, monthlyFee, discount, fine, reason = 'Administrative Adjustment', field, value } = body
      const recordId = parseInt(String(id), 10)

      if (isNaN(recordId)) {
        return NextResponse.json({ error: 'Valid fee record ID is required' }, { status: 400 })
      }

      const existing = await db.studentFeeRecord.findUnique({
        where: { id: recordId },
        include: {
          student: true,
          family: true,
        },
      })

      if (!existing) {
        return NextResponse.json({ error: 'Fee record not found' }, { status: 404 })
      }

      let newMonthlyFee = Number(existing.monthlyFee)
      let newDiscount = Number(existing.discount)
      let newFine = Number(existing.fine)

      if (action === 'update_cell') {
        const numVal = parseFloat(String(value))
        if (isNaN(numVal) || numVal < 0) {
          return NextResponse.json({ error: 'Value must be a non-negative number' }, { status: 400 })
        }
        if (field === 'monthlyFee') newMonthlyFee = numVal
        if (field === 'discount') newDiscount = numVal
        if (field === 'fine') newFine = numVal
      } else {
        if (monthlyFee !== undefined) newMonthlyFee = Math.max(0, parseFloat(String(monthlyFee)))
        if (discount !== undefined) newDiscount = Math.max(0, parseFloat(String(discount)))
        if (fine !== undefined) newFine = Math.max(0, parseFloat(String(fine)))
      }

      // Recompute server-side totals
      const newRecordData = {
        monthlyFee: newMonthlyFee,
        fine: newFine,
        discount: newDiscount,
        previousDues: Number(existing.previousDues),
        paid: Number(existing.paid),
        month: existing.month,
        academicYear: existing.academicYear,
      }

      const { totalDue, balance, status } = computeFeeValues(newRecordData)

      const updated = await db.studentFeeRecord.update({
        where: { id: recordId },
        data: {
          monthlyFee: newMonthlyFee,
          discount: newDiscount,
          fine: newFine,
          status,
          adjustmentReason: reason?.trim() || 'HM Authorized Adjustment',
          adjustedBy: parseInt(user.id, 10),
          adjustedAt: new Date(),
        },
        include: {
          student: {
            select: {
              id: true,
              name: true,
              rollNumber: true,
              studentCode: true,
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
          family: {
            select: {
              id: true,
              familyCode: true,
              parentName: true,
              whatsAppNumber: true,
            },
          },
        },
      })

      await writeAuditLog({
        userId: parseInt(user.id, 10),
        action: 'UPDATE',
        entityType: 'StudentFeeRecord',
        entityId: String(recordId),
        oldValue: {
          monthlyFee: Number(existing.monthlyFee),
          discount: Number(existing.discount),
          fine: Number(existing.fine),
          balance: computeFeeValues(existing).balance,
        },
        newValue: {
          monthlyFee: newMonthlyFee,
          discount: newDiscount,
          fine: newFine,
          totalDue,
          balance,
          reason,
          authorizedBy: user.username,
        },
      })

      return NextResponse.json({
        success: true,
        message: 'Fee record successfully adjusted by Headmaster/Admin.',
        record: {
          ...updated,
          monthlyFee: Number(updated.monthlyFee),
          fine: Number(updated.fine),
          discount: Number(updated.discount),
          previousDues: Number(updated.previousDues),
          paid: Number(updated.paid),
          totalDue,
          balance,
          status,
        },
      })
    }

    return NextResponse.json(
      { error: 'Invalid action. Supported actions: generate, adjust_fee' },
      { status: 400 }
    )
  } catch (err) {
    if (err instanceof Response) return err
    console.error('Error modifying fee records:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
