import NextAuth from 'next-auth'
import { createHash } from 'node:crypto'
import CredentialsProvider from 'next-auth/providers/credentials'
import { db } from '@/lib/db'
import { writeLoginLog } from '@/lib/audit'
import bcrypt from 'bcryptjs'
import { authConfig } from '@/auth.config'
import { isStaffRole } from './staff-roles'

const MAX_FAILED_ATTEMPTS = 5
const LOCK_DURATION_MS = 15 * 60 * 1000 // 15 minutes

// Keep a password version only inside the encrypted JWT. Resets invalidate prior sessions.
function staffKey(passwordHash: string) {
  return createHash('sha256').update(passwordHash).digest('base64url')
}

const staffAccount = {
  id: true,
  username: true,
  role: true,
  passwordHash: true,
  mustChangePassword: true,
  isLocked: true,
  lockedUntil: true,
  deletedAt: true,
  staffId: true,
  staff: { select: { status: true, deletedAt: true } },
} as const

function eligibleStaff(user: {
  role: string
  deletedAt: Date | null
  staff: { status: string; deletedAt: Date | null } | null
}) {
  return isStaffRole(user.role) && !user.deletedAt &&
    (!user.staff || (user.staff.status === 'active' && !user.staff.deletedAt))
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params)
      if (!token || params.user) return token

      // Server requests must also reflect changes made after sign-in.
      const id = Number(token.id)
      if (!Number.isSafeInteger(id) || id < 1) return null
      const current = await db.user.findUnique({ where: { id }, select: staffAccount })
      if (!current || !eligibleStaff(current) || current.isLocked ||
          current.role !== token.role || current.staffId !== token.staffId ||
          current.mustChangePassword !== token.mustChangePassword ||
          staffKey(current.passwordHash) !== token.staffKey) return null
      token.username = current.username
      return token
    },
  },
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const username = typeof credentials?.username === 'string' ? credentials.username.trim() : ''
        const password = credentials?.password

        if (!username || username.length > 60 || typeof password !== 'string' || !password) return null

        const user = await db.user.findUnique({
          where: { username },
          select: { ...staffAccount, failedLoginCount: true },
        })

        if (!user || !eligibleStaff(user)) {
          await writeLoginLog({ username, success: false, failReason: 'No active staff account' })
          return null
        }

        if (user.isLocked && (!user.lockedUntil || new Date() < user.lockedUntil)) {
          await writeLoginLog({ userId: user.id, username, success: false, failReason: 'Account locked' })
          return null
        }

        const isValid = await bcrypt.compare(password, user.passwordHash)
        const unchanged = {
          id: user.id,
          isLocked: user.isLocked,
          lockedUntil: user.lockedUntil,
          passwordHash: user.passwordHash,
          role: user.role,
          deletedAt: null,
        }

        if (!isValid) {
          await db.$transaction(async tx => {
            const result = await tx.user.updateMany({
              where: unchanged,
              data: {
                failedLoginCount: user.isLocked ? 1 : { increment: 1 },
                isLocked: false,
                lockedUntil: null,
              },
            })
            if (!result.count) return
            await tx.user.updateMany({
              where: { id: user.id, failedLoginCount: { gte: MAX_FAILED_ATTEMPTS } },
              data: { isLocked: true, lockedUntil: new Date(Date.now() + LOCK_DURATION_MS) },
            })
          })
          await writeLoginLog({ userId: user.id, username, success: false, failReason: 'Wrong password' })
          return null
        }

        const result = await db.user.updateMany({
          where: unchanged,
          data: { failedLoginCount: 0, isLocked: false, lockedUntil: null },
        })
        if (!result.count) return null

        await writeLoginLog({ userId: user.id, username, success: true })

        return {
          id: String(user.id),
          username: user.username,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
          staffId: user.staffId,
          studentId: null,
          familyId: null,
          staffKey: staffKey(user.passwordHash),
        }
      },
    }),
  ],
  secret: process.env.AUTH_SECRET,
})
