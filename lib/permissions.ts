import type { Role } from '@prisma/client'
import { auth } from './auth'
import { NextResponse } from 'next/server'
import { isStaffRole } from './staff-roles'

// ─── Types ────────────────────────────────────────────────────────────────────

export type SessionUser = {
  id: string
  username: string
  role: Role
  mustChangePassword: boolean
  staffId: number | null
  studentId: number | null
  familyId: number | null
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export async function requireStaffSession(): Promise<SessionUser> {
  const session = await auth()
  if (!session?.user || !isStaffRole(session.user.role)) {
    throw NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return session.user
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await requireStaffSession()
  if (user.mustChangePassword) {
    throw NextResponse.json({ error: 'Change your password first.' }, { status: 403 })
  }
  return user
}

/** Require auth + one of the allowed roles. Throws 403 if the role doesn't match. */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireAuth()
  if (!roles.includes(user.role)) {
    throw NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return user
}

// ─── Role checks (synchronous, for use with an already-fetched session) ───────

export function can(user: SessionUser, ...roles: Role[]) {
  return roles.includes(user.role)
}

export function isAdmin(user: SessionUser) {
  return user.role === 'admin'
}

export function isAdminOrHeadmaster(user: SessionUser) {
  return user.role === 'admin' || user.role === 'headmaster'
}

export function isAccountant(user: SessionUser) {
  return user.role === 'accountant'
}

export function isTeacher(user: SessionUser) {
  return user.role === 'teacher'
}

export function isParent(user: SessionUser) {
  return user.role === 'parent'
}

export function isStudent(user: SessionUser) {
  return user.role === 'student'
}

export function canEditFees(user: SessionUser) {
  return user.role === 'admin' || user.role === 'accountant'
}

export function canViewAllStudents(user: SessionUser) {
  return user.role === 'admin' || user.role === 'headmaster' || user.role === 'accountant'
}

export function canManageAcademic(user: SessionUser) {
  return user.role === 'admin' || user.role === 'headmaster'
}

export function canManageStudents(user: SessionUser) {
  return user.role === 'admin' || user.role === 'headmaster'
}

export function canMarkAttendance(user: SessionUser) {
  return (
    user.role === 'admin' ||
    user.role === 'headmaster' ||
    user.role === 'teacher' ||
    user.role === 'attendanceMarker'
  )
}

export function canApproveAttendanceEdit(user: SessionUser) {
  return user.role === 'admin' || user.role === 'headmaster'
}

// ─── Wrapper for route handlers ──────────────────────────────────────────────

type RouteHandler = (
  req: Request,
  context: { params: Record<string, string> }
) => Promise<Response>

/**
 * Wraps a route handler so that any NextResponse thrown by requireAuth / requireRole
 * is returned directly (not re-thrown as an unhandled error).
 */
export function withAuth(handler: RouteHandler): RouteHandler {
  return async (req, context) => {
    try {
      return await handler(req, context)
    } catch (e) {
      if (e instanceof Response) return e
      throw e
    }
  }
}

