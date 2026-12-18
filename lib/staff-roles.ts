import type { Role } from '@prisma/client'

export const STAFF_ROLES = [
  'admin',
  'headmaster',
  'accountant',
  'teacher',
  'attendanceMarker',
] as const satisfies readonly Role[]

export type StaffRole = (typeof STAFF_ROLES)[number]

export function isStaffRole(role: unknown): role is StaffRole {
  return STAFF_ROLES.some(allowed => allowed === role)
}
