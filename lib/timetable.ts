export interface PeriodTime {
  period: number
  label: string
  startTime: string
  endTime: string
  isBreak?: boolean
}

export const DEFAULT_PERIODS: PeriodTime[] = [
  { period: 1, label: 'Period 1', startTime: '08:00', endTime: '08:45' },
  { period: 2, label: 'Period 2', startTime: '08:45', endTime: '09:30' },
  { period: 3, label: 'Period 3', startTime: '09:30', endTime: '10:15' },
  { period: 4, label: 'Period 4', startTime: '10:15', endTime: '11:00' },
  // Recess between period 4 and 5 (11:00 - 11:30)
  { period: 5, label: 'Period 5', startTime: '11:30', endTime: '12:10' },
  { period: 6, label: 'Period 6', startTime: '12:10', endTime: '12:50' },
  { period: 7, label: 'Period 7', startTime: '12:50', endTime: '13:30' },
  { period: 8, label: 'Period 8', startTime: '13:30', endTime: '14:10' },
]

export const DAYS_OF_WEEK = [
  { day: 1, name: 'Monday', short: 'Mon' },
  { day: 2, name: 'Tuesday', short: 'Tue' },
  { day: 3, name: 'Wednesday', short: 'Wed' },
  { day: 4, name: 'Thursday', short: 'Thu' },
  { day: 5, name: 'Friday', short: 'Fri' },
  { day: 6, name: 'Saturday', short: 'Sat' },
] as const

export function getDayName(dayOfWeek: number): string {
  const found = DAYS_OF_WEEK.find((d) => d.day === dayOfWeek)
  return found ? found.name : `Day ${dayOfWeek}`
}

export function getPeriodConfig(periodNumber: number): PeriodTime | undefined {
  return DEFAULT_PERIODS.find((p) => p.period === periodNumber)
}

