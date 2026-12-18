import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import GeneralRegister from './GeneralRegister'

export default async function GeneralRegisterPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  if (session.user.mustChangePassword) redirect('/change-password')
  if (session.user.role !== 'admin' && session.user.role !== 'headmaster') redirect('/dashboard')

  return <GeneralRegister />
}
