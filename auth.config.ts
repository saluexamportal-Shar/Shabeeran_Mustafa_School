import type { NextAuthConfig } from 'next-auth'
import type { Role } from '@prisma/client'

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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const u = user as any
        token.id = u.id
        token.username = u.username
        token.role = u.role
        token.mustChangePassword = u.mustChangePassword
        token.staffId = u.staffId
        token.studentId = u.studentId
        token.familyId = u.familyId
      }
      return token
    },
    session({ session, token }) {
      session.user.id = token.id as string
      session.user.username = token.username as string
      session.user.role = token.role as Role
      session.user.mustChangePassword = token.mustChangePassword as boolean
      session.user.staffId = token.staffId as number | null
      session.user.studentId = token.studentId as number | null
      session.user.familyId = token.familyId as number | null
      return session
    },
  },
  providers: [],
} satisfies NextAuthConfig

