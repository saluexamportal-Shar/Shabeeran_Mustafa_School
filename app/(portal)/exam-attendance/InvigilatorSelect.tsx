import { Label, Select } from '@/components/ui'
import type { Invigilator } from './exam'

export default function InvigilatorSelect({ staff, currentId }: {
  staff: Invigilator[]
  currentId?: number | null
}) {
  return (
    <>
      <Label htmlFor="invigilator">Invigilator</Label>
      <Select id="invigilator" name="invigilatorId" defaultValue={currentId ?? ''}>
        <option value="">Unassigned</option>
        {staff.map(person => (
          <option key={person.id} value={person.id}>
            {person.name ? person.name + ' (' + person.username + ')' : person.username}
            {person.role === 'teacher' ? ' · Teacher' : ' · Attendance marker'}
          </option>
        ))}
      </Select>
    </>
  )
}
