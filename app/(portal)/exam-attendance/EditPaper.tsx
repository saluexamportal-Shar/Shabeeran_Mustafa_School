import { useState, type FormEvent } from 'react'
import { Pencil } from 'lucide-react'
import { Button, Input, Label } from '@/components/ui'
import { type Sitting, errorMessage, examRequest } from './exam'

export default function EditPaper({ sitting, onUpdated }: { sitting: Sitting; onUpdated: () => void }) {
  // Keep the version the editor actually saw, even when the register refreshes.
  const [original, setOriginal] = useState<Sitting | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const stale = original && (original.id !== sitting.id || original.scheduleVersion !== sitting.scheduleVersion)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!original || stale || saving) return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    setError('')
    try {
      await examRequest('/' + original.id + '/paper', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paper: String(form.get('paper')).trim(),
          date: form.get('date'),
          startTime: form.get('startTime'),
          venue: String(form.get('venue')).trim(),
          scheduleVersion: original.scheduleVersion,
        }),
      })
      setOriginal(null)
      onUpdated()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  if (!original) return (
    <Button type="button" size="sm" variant="outline" onClick={() => {
      setError('')
      setOriginal(sitting)
    }}>
      <Pencil className="h-4 w-4" /> Edit paper
    </Button>
  )

  return (
    <form className="space-y-3 border-t border-border pt-4" onSubmit={save}>
      <p className="text-sm text-secondary">Reprint the slips after saving. Seat numbers and QR codes stay the same.</p>
      <fieldset disabled={saving || !!stale} className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_10.5rem_9rem_1fr]">
        <div className="min-w-0">
          <Label htmlFor="edit-paper" required>Paper</Label>
          <Input id="edit-paper" name="paper" required maxLength={120} pattern=".*\S.*" defaultValue={original.paper} />
        </div>
        <div className="min-w-0">
          <Label htmlFor="edit-exam-date" required>Date</Label>
          <Input id="edit-exam-date" name="date" type="date" required defaultValue={original.date} />
        </div>
        <div className="min-w-0">
          <Label htmlFor="edit-start-time" required>Start time (PKT)</Label>
          <Input id="edit-start-time" name="startTime" type="time" required defaultValue={original.startTime} />
        </div>
        <div className="min-w-0">
          <Label htmlFor="edit-venue" required>Venue</Label>
          <Input id="edit-venue" name="venue" required maxLength={120} pattern=".*\S.*" defaultValue={original.venue} />
        </div>
      </fieldset>
      {(stale || error) && (
        <p role="alert" className="text-sm text-danger">
          {stale ? 'This paper has changed. Cancel and reopen it to review the latest details.' : error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setOriginal(null)}>Cancel</Button>
        <Button type="submit" size="sm" disabled={!!stale} isLoading={saving}>Save changes</Button>
      </div>
    </form>
  )
}
