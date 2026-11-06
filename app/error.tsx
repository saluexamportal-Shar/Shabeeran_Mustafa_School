'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertCircle, RotateCcw, LayoutDashboard } from 'lucide-react'
import { Button, Card } from '@/components/ui'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Unhandled runtime error:', error)
  }, [error])

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8 text-center space-y-5 shadow-float">
        <div className="w-16 h-16 bg-danger-tint text-danger rounded-full flex items-center justify-center mx-auto border border-rose-200">
          <AlertCircle className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold text-foreground">Something went wrong</h1>
          <p className="text-xs text-secondary leading-relaxed max-w-xs mx-auto">
            An unexpected error occurred while loading this section. You can try refreshing or returning to the dashboard.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button variant="primary" onClick={() => reset()}>
            <RotateCcw className="w-4 h-4 mr-1.5" />
            Try Again
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/dashboard">
              <LayoutDashboard className="w-4 h-4 mr-1.5" />
              Dashboard
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}

