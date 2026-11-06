export const LEAVE_TYPES = ['Casual', 'Medical', 'Emergency', 'Other'] as const
export type LeaveType = (typeof LEAVE_TYPES)[number]

/**
 * Calculates working days between two dates, excluding Sundays and vacation months.
 * Pure function with zero external or Node.js dependencies.
 */
export function calculateWorkingDays(
  startDate: Date,
  endDate: Date,
  vacationMonths: string[] = ['June', 'July']
): { days: number; dates: Date[] } {
  const dates: Date[] = []
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ]

  const current = new Date(startDate)
  current.setUTCHours(0, 0, 0, 0)

  const end = new Date(endDate)
  end.setUTCHours(0, 0, 0, 0)

  while (current <= end) {
    const dayOfWeek = current.getUTCDay() // 0 = Sunday
    const monthName = monthNames[current.getUTCMonth()]

    // Skip Sundays and school vacation months
    if (dayOfWeek !== 0 && !vacationMonths.includes(monthName)) {
      dates.push(new Date(current))
    }

    current.setUTCDate(current.getUTCDate() + 1)
  }

  return { days: dates.length, dates }
}

