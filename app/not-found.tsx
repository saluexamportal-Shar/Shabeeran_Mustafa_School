import Link from 'next/link'
import { FileQuestion, ArrowLeft, LayoutDashboard } from 'lucide-react'
import { Button, Card } from '@/components/ui'

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8 text-center space-y-5 shadow-float">
        <div className="w-16 h-16 bg-primary-tint text-primary rounded-full flex items-center justify-center mx-auto border border-primary/20">
          <FileQuestion className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold text-foreground">Page Not Found</h1>
          <p className="text-xs text-secondary leading-relaxed max-w-xs mx-auto">
            The page or record you requested does not exist, was removed, or you may not have authorization to view it.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button variant="primary" asChild>
            <Link href="/dashboard">
              <LayoutDashboard className="w-4 h-4 mr-1.5" />
              Return to Dashboard
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}

