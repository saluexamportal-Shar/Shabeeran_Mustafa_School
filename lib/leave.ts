import { db } from './db'
export * from './leave-utils'

/**
 * Computes leave quota balances for a staff member.
 */
export async function getStaffLeaveBalance(
  staffId: number,
  targetDate: Date = new Date()
) {
  const settings = await db.schoolSettings.findFirst({
    select: {
      monthlyLeaveQuota: true,
      yearlyLeaveQuota: true,
      vacationMonths: true,
      academicYear: true,
    },
  })

  const monthlyQuota = settings?.monthlyLeaveQuota ?? 2
  const yearlyQuota = settings?.yearlyLeaveQuota ?? 20

  const year = targetDate.getUTCFullYear()
  const month = targetDate.getUTCMonth()

  // First and last day of target month
  const monthStart = new Date(Date.UTC(year, month, 1))
  const monthEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59))

  // Academic year start
  const yearStart = new Date(Date.UTC(year, 0, 1))
  const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59))

  // Query approved and pending leaves for this staff member
  const staffLeaves = await db.leaveRequest.findMany({
    where: {
      staffId,
      status: { in: ['Approved', 'Pending'] },
      startDate: { gte: yearStart, lte: yearEnd },
    },
    select: {
      id: true,
      days: true,
      startDate: true,
      endDate: true,
      status: true,
      type: true,
    },
  })

  let usedThisYear = 0
  let usedThisMonth = 0

  for (const leave of staffLeaves) {
    usedThisYear += leave.days

    // Check if overlap with target month
    const lStart = new Date(leave.startDate)
    const lEnd = new Date(leave.endDate)

    if (lStart <= monthEnd && lEnd >= monthStart) {
      usedThisMonth += leave.days
    }
  }

  const remainingThisMonth = Math.max(0, monthlyQuota - usedThisMonth)
  const remainingThisYear = Math.max(0, yearlyQuota - usedThisYear)

  return {
    monthlyQuota,
    yearlyQuota,
    usedThisMonth,
    usedThisYear,
    remainingThisMonth,
    remainingThisYear,
    vacationMonths: settings?.vacationMonths ?? ['June', 'July'],
  }
}
