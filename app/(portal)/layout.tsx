import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { LayoutShell } from '@/components/layout/LayoutShell'
import { isStaffRole } from '@/lib/staff-roles'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user || !isStaffRole(session.user.role)) redirect('/login')
  if (session.user.mustChangePassword) redirect('/change-password')

  const { username, role } = session.user
  return <LayoutShell user={{ username, role }}>{children}</LayoutShell>
}

