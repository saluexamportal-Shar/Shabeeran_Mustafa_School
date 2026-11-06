import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { db } from '@/lib/db'
import { writeLoginLog } from '@/lib/audit'
import bcrypt from 'bcryptjs'
import { authConfig } from '@/auth.config'

const MAX_FAILED_ATTEMPTS = 5
const LOCK_DURATION_MS = 15 * 60 * 1000 // 15 minutes

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const username = (credentials?.username as string | undefined)?.trim()
        const password = credentials?.password as string | undefined

        if (!username || !password) return null

        const user = await db.user.findUnique({
          where: { username },
          select: {
            id: true,
            username: true,
            passwordHash: true,
            role: true,
            mustChangePassword: true,
            isLocked: true,
            lockedUntil: true,
            failedLoginCount: true,
            staffId: true,
            studentId: true,
            familyId: true,
            deletedAt: true,
          },
        })

        // User not found — log and return null (same timing as wrong password)
        if (!user || user.deletedAt) {
          await writeLoginLog({ username, success: false, failReason: 'User not found' })
          return null
        }

        // Account locked
        if (user.isLocked) {
          const now = new Date()
          if (user.lockedUntil && now < user.lockedUntil) {
            await writeLoginLog({ userId: user.id, username, success: false, failReason: 'Account locked' })
            throw new Error('ACCOUNT_LOCKED')
          }
          // Lock expired — reset
          await db.user.update({
            where: { id: user.id },
            data: { isLocked: false, failedLoginCount: 0, lockedUntil: null },
          })
        }

        const isValid = await bcrypt.compare(password, user.passwordHash)

        if (!isValid) {
          const newCount = user.failedLoginCount + 1
          const shouldLock = newCount >= MAX_FAILED_ATTEMPTS
          await db.user.update({
            where: { id: user.id },
            data: {
              failedLoginCount: newCount,
              isLocked: shouldLock,
              lockedUntil: shouldLock ? new Date(Date.now() + LOCK_DURATION_MS) : null,
            },
          })
          await writeLoginLog({ userId: user.id, username, success: false, failReason: 'Wrong password' })
          if (shouldLock) throw new Error('ACCOUNT_LOCKED')
          return null
        }

        // Success — reset failed count
        await db.user.update({
          where: { id: user.id },
          data: { failedLoginCount: 0, isLocked: false, lockedUntil: null },
        })

        await writeLoginLog({ userId: user.id, username, success: true })

        return {
          id: String(user.id),
          username: user.username,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
          staffId: user.staffId,
          studentId: user.studentId,
          familyId: user.familyId,
        }
      },
    }),
  ],
  secret: process.env.AUTH_SECRET,
})
