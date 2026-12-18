'use client'

import { SCHOOL_NAME } from '@/lib/school'
import { Suspense, useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { GraduationCap, Lock, User, AlertCircle, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'

function loginDestination(callbackUrl: string | null) {
  if (!callbackUrl || !/^\/[a-z0-9]/i.test(callbackUrl)) return '/dashboard'

  const target = new URL(callbackUrl, window.location.origin)
  if (target.origin !== window.location.origin || target.pathname.startsWith('//')) return '/dashboard'
  return target.pathname + target.search + target.hash
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) return
    setLoading(true)
    setError('')

    try {
      const result = await signIn('credentials', {
        username: username.trim(),
        password,
        redirect: false,
      })

      if (result?.error === 'ACCOUNT_LOCKED') {
        setError('Account is locked due to too many failed attempts. Try again in 15 minutes.')
      } else if (result?.error) {
        setError('Invalid username or password.')
      } else {
        router.replace(loginDestination(searchParams.get('callbackUrl')))
        router.refresh()
      }
    } catch {
      setError('An error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="bg-card rounded-card shadow-float overflow-hidden border border-border">
          {/* Header band */}
          <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 px-8 py-7 text-white text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-white/20 rounded-full mb-3 shadow-xs">
              <GraduationCap className="w-8 h-8 text-white" />
            </div>
            <h1 className="font-heading text-xl font-bold leading-tight">{SCHOOL_NAME}</h1>
            <p className="text-indigo-200 text-xs mt-1">Staff Portal</p>
          </div>

          <div className="px-8 py-7">
            <h2 className="font-heading text-lg font-bold text-foreground mb-5">Staff sign-in</h2>

            {error && (
              <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="login-username" required>
                  Username
                </Label>
                <Input
                  id="login-username"
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  leadingIcon={User}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                />
              </div>

              <div>
                <Label htmlFor="login-password" required>
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    leadingIcon={Lock}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="default"
                  className="w-full"
                  isLoading={loading}
                >
                  Sign In
                </Button>
              </div>
            </form>

            <p className="mt-5 text-center text-xs text-muted">
              Access is limited to authorized school staff. Contact the school administrator for an account.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
