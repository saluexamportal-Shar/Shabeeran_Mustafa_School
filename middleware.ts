import NextAuth from 'next-auth'
import { authConfig } from '@/auth.config'
import { NextResponse } from 'next/server'

const { auth } = NextAuth(authConfig)

export default auth((req) => {
  const { pathname } = req.nextUrl
  const isLoggedIn = !!req.auth?.user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mustChangePassword = (req.auth?.user as any)?.mustChangePassword

  // Allow static files, Next.js internals, and public paths
  const isPublic =
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/robots') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth')

  if (isPublic) {
    return NextResponse.next()
  }

  // Not logged in → return 401 for API, redirect to /login for pages
  if (!isLoggedIn) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Logged in but must change password → redirect to /change-password
  if (
    mustChangePassword &&
    pathname !== '/change-password' &&
    !pathname.startsWith('/api/auth') &&
    !pathname.startsWith('/api/user/change-password')
  ) {
    return NextResponse.redirect(new URL('/change-password', req.url))
  }

  return NextResponse.next()
})

export const config = {
  // Run on all routes except static files
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
