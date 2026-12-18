export type Roster = {
  source: 'register' | 'students'
  className: string
  sectionName: string
  sectionId: number | null
  count: number
}

export type Invigilator = {
  id: number
  username: string
  name: string | null
  role: string
}

export type Sitting = {
  id: number
  scheduleVersion: number
  examName: string
  paper: string
  date: string
  startTime: string
  venue: string
  className: string
  sectionName: string
  source: Roster['source']
  invigilatorId: number | null
  invigilatorName: string | null
  total: number
  present: number
}

export type Candidate = {
  id: number
  seatNumber: number
  studentName: string
  fatherName: string | null
  studentCode: string
  rollNumber: string | null
  attendedAt: string | null
}

export type Catalog = {
  today: string
  sittings: Sitting[]
  rosters: Roster[]
  invigilators: Invigilator[]
}

export type SittingDetails = {
  today: string
  sitting: Sitting
  candidates: Candidate[]
  timetable: Pick<Sitting, 'id' | 'paper' | 'date' | 'startTime' | 'venue'>[]
}

export const paperDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
export const scanTime = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'Asia/Karachi' })

export class ExamRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function examRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/exam-attendance' + path, {
    cache: 'no-store',
    ...options,
  })
  if (response.status === 401) {
    window.location.assign('/login?callbackUrl=/exam-attendance')
    throw new Error('Please sign in again.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new ExamRequestError(result?.error || 'The portal did not confirm the request.', response.status)
  }
  return result
}

export function errorMessage(error: unknown) {
  if (error instanceof TypeError) return 'Check your connection and try again.'
  return error instanceof Error ? error.message : 'Please try again.'
}
