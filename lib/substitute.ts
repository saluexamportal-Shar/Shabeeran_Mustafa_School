import { db } from './db'
import { calculateWorkingDays } from './leave'

export interface ImpactedSlot {
  date: string // YYYY-MM-DD
  dayOfWeek: number
  slotId: number
  period: number
  startTime: string
  endTime: string
  className: string
  sectionName: string
  subjectName: string
  availableSubstitutes: {
    id: number
    name: string
    staffCode: string
    designation: string | null
  }[]
}

/**
 * Finds all timetable slots impacted by a staff member's leave and suggests free substitutes for each slot.
 */
export async function getImpactedSlotsWithSubstitutes(
  staffId: number,
  startDate: Date,
  endDate: Date
): Promise<ImpactedSlot[]> {
  const settings = await db.schoolSettings.findFirst({
    select: {
      vacationMonths: true,
      academicYear: true,
    },
  })

  const academicYear = settings?.academicYear || '2026-27'
  const { dates } = calculateWorkingDays(startDate, endDate, settings?.vacationMonths ?? ['June', 'July'])

  // Fetch all timetable slots assigned to the applicant teacher
  const teacherSlots = await db.timetableSlot.findMany({
    where: {
      staffId,
      academicYear,
    },
    include: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      subject: { select: { name: true } },
    },
  })

  if (teacherSlots.length === 0 || dates.length === 0) {
    return []
  }

  // Fetch all active staff members except applicant
  const otherStaff = await db.staff.findMany({
    where: {
      id: { not: staffId },
      status: 'active',
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      staffCode: true,
      designation: true,
    },
  })

  // Fetch all other timetable slots for conflict detection
  const allOtherSlots = await db.timetableSlot.findMany({
    where: {
      academicYear,
      staffId: { not: staffId },
    },
    select: {
      staffId: true,
      dayOfWeek: true,
      period: true,
    },
  })

  // Set of busy teachers: key = `${staffId}-${dayOfWeek}-${period}`
  const busySlotSet = new Set<string>()
  allOtherSlots.forEach((s) => {
    busySlotSet.add(`${s.staffId}-${s.dayOfWeek}-${s.period}`)
  })

  // Fetch approved leaves during the range for other staff
  const otherLeaves = await db.leaveRequest.findMany({
    where: {
      staffId: { not: staffId },
      status: 'Approved',
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
    select: {
      staffId: true,
      startDate: true,
      endDate: true,
    },
  })

  const result: ImpactedSlot[] = []

  for (const dateObj of dates) {
    const dow = dateObj.getUTCDay() // 1 = Mon ... 6 = Sat
    if (dow < 1 || dow > 6) continue

    const dateStr = dateObj.toISOString().split('T')[0]

    // Find slots on this day of week
    const daySlots = teacherSlots.filter((s) => s.dayOfWeek === dow)

    for (const slot of daySlots) {
      // Find candidate substitutes for this specific slot and date
      const candidates = otherStaff.filter((staff) => {
        // 1. Must not have a class at this period on this day
        if (busySlotSet.has(`${staff.id}-${dow}-${slot.period}`)) {
          return false
        }

        // 2. Must not be on approved leave on this date
        const isOnLeave = otherLeaves.some((l) => {
          if (l.staffId !== staff.id) return false
          const lStart = new Date(l.startDate)
          const lEnd = new Date(l.endDate)
          return dateObj >= lStart && dateObj <= lEnd
        })

        if (isOnLeave) return false

        return true
      })

      result.push({
        date: dateStr,
        dayOfWeek: dow,
        slotId: slot.id,
        period: slot.period,
        startTime: slot.startTime,
        endTime: slot.endTime,
        className: slot.class.name,
        sectionName: slot.section.name,
        subjectName: slot.subject.name,
        availableSubstitutes: candidates,
      })
    }
  }

  // Sort by date then period
  result.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    return a.period - b.period
  })

  return result
}

