import { db } from '@/lib/db'
import type { SessionUser } from '@/lib/permissions'

export type FeeFamilyScope =
  | { kind: 'all' }
  | { kind: 'family'; familyId: number }
  | { kind: 'student'; familyId: number; studentId: number }
  | { kind: 'unlinked' }
  | { kind: 'denied' }

export async function resolveFeeFamilyScope(user: SessionUser): Promise<FeeFamilyScope> {
  if (user.role === 'admin' || user.role === 'headmaster' || user.role === 'accountant') {
    return { kind: 'all' }
  }

  if (user.role === 'parent') {
    return user.familyId ? { kind: 'family', familyId: user.familyId } : { kind: 'unlinked' }
  }

  if (user.role === 'student') {
    if (!user.studentId) return { kind: 'unlinked' }

    const student = await db.student.findUnique({
      where: { id: user.studentId },
      select: { familyId: true },
    })

    return student
      ? { kind: 'student', familyId: student.familyId, studentId: user.studentId }
      : { kind: 'unlinked' }
  }

  return { kind: 'denied' }
}