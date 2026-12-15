import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import ResultsClientView from './ResultsClientView'

export default async function ResultsPage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/login')
  }

  return <ResultsClientView role={session.user.role} />
}

