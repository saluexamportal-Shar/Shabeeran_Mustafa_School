import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { dispatchQueue } from '@/lib/whatsapp/queue'

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET

    let isAuthorized = false

    // Check CRON_SECRET bearer token if set
    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      isAuthorized = true
    } else {
      // Alternatively check session if executed manually
      const session = await auth()
      if (session?.user && (session.user.role === 'admin' || session.user.role === 'accountant')) {
        isAuthorized = true
      }
    }

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Unauthorized cron invocation' }, { status: 401 })
    }

    // Process batch of pending messages (up to 50)
    const result = await dispatchQueue(50)

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      ...result,
    })
  } catch (err) {
    console.error('Error in WhatsApp cron dispatch:', err)
    return NextResponse.json(
      { error: (err instanceof Error && err.message) || 'WhatsApp cron execution failed' },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  // Support GET invocation for standard HTTP cron providers
  return POST(req)
}

