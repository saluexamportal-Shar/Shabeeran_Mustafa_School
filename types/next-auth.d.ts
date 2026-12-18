import type { Role } from '@prisma/client'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      username: string
      email?: string | null
      role: Role
      mustChangePassword: boolean
      staffId: number | null
      studentId: number | null
      familyId: number | null
    }
  }

  interface User {
    staffKey: string
    id: string
    username: string
    role: Role
    mustChangePassword: boolean
    staffId: number | null
    studentId: number | null
    familyId: number | null
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    staffKey: string
    id: string
    username: string
    role: Role
    mustChangePassword: boolean
    staffId: number | null
    studentId: number | null
    familyId: number | null
  }
}
