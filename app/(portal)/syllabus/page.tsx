import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import SyllabusClientView from './SyllabusClientView'

export default async function SyllabusPage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/login')
  }

  // Permitted for Admin, Headmaster, Teacher
  if (
    session.user.role !== 'admin' &&
    session.user.role !== 'headmaster' &&
    session.user.role !== 'teacher'
  ) {
    redirect('/dashboard')
  }

  return <SyllabusClientView role={session.user.role} />
}

