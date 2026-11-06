import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import WhatsAppClientView from './WhatsAppClientView'

export default async function WhatsAppPage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/login')
  }

  if (session.user.role !== 'admin' && session.user.role !== 'accountant') {
    redirect('/dashboard')
  }

  return <WhatsAppClientView user={session.user} />
}
