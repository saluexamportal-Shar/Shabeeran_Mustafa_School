import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { LayoutShell } from '@/components/layout/LayoutShell'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user) redirect('/login')
  if (session.user.mustChangePassword) redirect('/change-password')

  return <LayoutShell user={session.user}>{children}</LayoutShell>
}

