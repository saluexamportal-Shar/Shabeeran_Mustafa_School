'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Lock, AlertCircle, KeyRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { Input, Label, Button } from '@/components/ui'

export default function ChangePasswordPage() {
  const router = useRouter()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (next !== confirm) {
      setError('New passwords do not match.')
      return
    }
    if (next.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/user/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Failed to change password.')
        return
      }
      toast.success('Password changed successfully. Please sign in again.')
      // Force re-login to get fresh session token
      setTimeout(() => router.push('/login'), 1500)
    } catch {
      setError('An error occurred while changing password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-card rounded-card border border-border shadow-float p-8 animate-in fade-in duration-200">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="w-11 h-11 bg-warning-tint rounded-xl flex items-center justify-center border border-amber-200/60 shadow-xs">
            <Lock className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h1 className="font-heading text-lg font-bold text-foreground">
              Change Password
            </h1>
            <p className="text-xs text-secondary">
              Update password to continue
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 p-3 rounded-[10px] bg-danger-tint border border-rose-200 text-danger text-sm animate-in fade-in">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <p className="font-medium text-xs leading-relaxed">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="current-password" required>
              Current Password
            </Label>
            <Input
              id="current-password"
              type="password"
              leadingIcon={KeyRound}
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <div>
            <Label htmlFor="new-password" required>
              New Password
            </Label>
            <Input
              id="new-password"
              type="password"
              leadingIcon={Lock}
              required
              minLength={8}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              placeholder="Min. 8 characters"
            />
          </div>

          <div>
            <Label htmlFor="confirm-password" required>
              Confirm New Password
            </Label>
            <Input
              id="confirm-password"
              type="password"
              leadingIcon={Lock}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>

          <Button
            type="submit"
            isLoading={loading}
            className="w-full mt-2"
          >
            Update Password
          </Button>
        </form>
      </div>
    </div>
  )
}

