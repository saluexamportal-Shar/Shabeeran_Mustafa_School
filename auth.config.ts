import type { NextAuthConfig } from 'next-auth'
import { isStaffRole } from '@/lib/staff-roles'

export const authConfig = {
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60, // 8 hours
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.username = user.username
        token.role = user.role
        token.mustChangePassword = user.mustChangePassword
        token.staffId = user.staffId
        token.staffKey = user.staffKey
      }
      if (!isStaffRole(token.role) || !token.staffKey) return null
      return token
    },
    session({ session, token }) {
      session.user.id = token.id as string
      session.user.username = token.username as string
      if (!isStaffRole(token.role)) throw new Error('Staff session required')
      session.user.role = token.role
      session.user.mustChangePassword = token.mustChangePassword as boolean
      session.user.staffId = token.staffId as number | null
      session.user.studentId = null
      session.user.familyId = null
      return session
    },
  },
  providers: [],
} satisfies NextAuthConfig

