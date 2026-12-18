import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import ExamAttendance from './ExamAttendance'

export default async function ExamAttendancePage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  if (session.user.mustChangePassword) redirect('/change-password')
  const { role } = session.user
  const canManage = role === 'admin' || role === 'headmaster'
  if (!canManage && role !== 'teacher' && role !== 'attendanceMarker') redirect('/dashboard')

  return <ExamAttendance canManage={canManage} />
}
