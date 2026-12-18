import NextAuth from 'next-auth'
import { authConfig } from '@/auth.config'
import { NextResponse } from 'next/server'
import { isStaffRole } from '@/lib/staff-roles'

const { auth } = NextAuth(authConfig)

export default auth((req) => {
  const { pathname } = req.nextUrl
  const user = req.auth?.user
  const isApi = pathname.startsWith('/api/')

  // Allow static files, Next.js internals, and public paths
  const isPublic =
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/login' ||
    pathname.startsWith('/api/auth/')

  if (isPublic) {
    return NextResponse.next()
  }

  // Not logged in → return 401 for API, redirect to /login for pages
  if (!user || !isStaffRole(user.role)) {
    if (isApi) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Logged in but must change password → redirect to /change-password
  if (
    user.mustChangePassword &&
    pathname !== '/change-password' &&
    pathname !== '/api/user/change-password'
  ) {
    if (isApi) return NextResponse.json({ error: 'Change your password first.' }, { status: 403 })
    return NextResponse.redirect(new URL('/change-password', req.url))
  }

  if (pathname.startsWith('/uploads/')) {
    const url = req.nextUrl.clone()
    url.pathname = '/api/upload/' + pathname.slice('/uploads/'.length)
    return NextResponse.rewrite(url)
  }

  const response = NextResponse.next()
  response.headers.set('Cache-Control', 'private, no-store')
  return response
})

export const config = {
  // Run on all routes except static files
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
