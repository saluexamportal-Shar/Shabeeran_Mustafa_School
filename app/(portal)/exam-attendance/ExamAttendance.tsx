'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CalendarPlus, Plus, RefreshCw, ScanLine, Trash2 } from 'lucide-react'
import { Button, Card, EmptyState, Input, Label, PageHeader, Select } from '@/components/ui'
import { MAX_EXAM_PAPERS } from '@/lib/exam-classes'
import { type Catalog, errorMessage, examRequest, paperDate } from './exam'
import InvigilatorSelect from './InvigilatorSelect'
import SittingView from './SittingView'

function NewTimetable({ catalog, onClose }: { catalog: Catalog; onClose: (id?: number) => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { rosters, invigilators, today } = catalog
  const [rows, setRows] = useState([{ id: 1, date: today, startTime: '', venue: '' }])
  const nextId = useRef(2)

  function addPaper(form: HTMLFormElement) {
    const fields = new FormData(form)
    const startTime = String(fields.getAll('startTime').at(-1) ?? '')
    const venue = String(fields.getAll('venue').at(-1) ?? '')
    setRows([...rows, { id: nextId.current++, date: '', startTime, venue }])
    setError('')
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const roster = rosters[Number(form.get('roster'))]
    const papers = rows.map((_, i) => ({
      paper: String(form.getAll('paper')[i]).trim(),
      date: String(form.getAll('date')[i]),
      startTime: String(form.getAll('startTime')[i]),
      venue: String(form.getAll('venue')[i]).trim(),
    }))
    const slots = new Map<string, number>()
    for (const [index, entry] of papers.entries()) {
      const key = entry.date + 'T' + entry.startTime
      const previous = slots.get(key)
      if (previous !== undefined) {
        setError('Papers ' + (previous + 1) + ' and ' + (index + 1) + ' have the same date and start time. Choose another slot.')
        return
      }
      slots.set(key, index)
    }
    setSaving(true)
    setError('')
    try {
      const { id } = await examRequest<{ id: number }>('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examName: form.get('examName'),
          papers,
          source: roster.source,
          className: roster.className,
          sectionName: roster.sectionName,
          sectionId: roster.sectionId,
          invigilatorId: Number(form.get('invigilatorId')) || null,
        }),
      })
      onClose(id)
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  if (!rosters.length) {
    return (
      <EmptyState title="No students in Classes VI–VIII" icon={CalendarPlus}
        description="Import the General Register or add students in Class VI, VII or VIII to create a timetable."
        action={<div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onClose()}>Back</Button>
          <Button asChild><Link href="/general-register">General Register</Link></Button>
          <Button asChild variant="secondary"><Link href="/students">Students</Link></Button>
        </div>} />
    )
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-heading text-lg font-semibold">New timetable · Classes VI–VIII</h2>
      <p className="mt-1 text-sm text-secondary">Each student gets one slip with the full timetable. Scan the same QR code for each paper to record attendance separately.</p>
      <form className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3" onSubmit={create}>
        <div className="sm:col-span-2 xl:col-span-1">
          <Label htmlFor="exam-name" required>Exam name</Label>
          <Input id="exam-name" name="examName" maxLength={120} required pattern=".*\S.*" placeholder="Annual examination" />
        </div>
        <div className="min-w-0">
          <Label htmlFor="roster" required>Class and section</Label>
          <Select id="roster" name="roster" defaultValue="" required>
            <option value="" disabled>Choose a student list</option>
            {(['register', 'students'] as const).map(source =>
              rosters.some(roster => roster.source === source) && (
                <optgroup key={source} label={source === 'register' ? 'General Register' : 'Students Registry'}>
                  {rosters.map((roster, index) => roster.source === source && (
                    <option value={index} key={index}>
                      {roster.className} / {roster.sectionName} · {roster.count} {roster.count === 1 ? 'student' : 'students'}
                    </option>
                  ))}
                </optgroup>
              ))}
          </Select>
          <p className="mt-1.5 text-xs text-secondary">The student list is fixed when you create the timetable.</p>
        </div>
        <div className="min-w-0">
          <InvigilatorSelect staff={invigilators} />
          <p className="mt-1.5 text-xs text-secondary">Applies to all papers. You can change each assignment later.</p>
        </div>
        <section className="col-span-full space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-heading font-semibold">Exam papers</h3>
            <span className="text-xs text-secondary" aria-live="polite">{rows.length} of {MAX_EXAM_PAPERS} papers</span>
          </div>
          {rows.map((row, i) => {
            const suffix = i ? '-' + (i + 1) : ''
            return (
              <fieldset key={row.id} disabled={saving} aria-label={'Paper ' + (i + 1)}
                className="grid min-w-0 items-end gap-3 rounded-xl border border-border bg-slate-50/60 p-3 sm:grid-cols-2 xl:grid-cols-[1fr_10.5rem_9rem_1fr_auto]">
                <div className="min-w-0">
                  <Label htmlFor={'paper' + suffix} required>Paper {i + 1}</Label>
                  <Input id={'paper' + suffix} name="paper" maxLength={120} required pattern=".*\S.*" placeholder="Mathematics" />
                </div>
                <div className="min-w-0">
                  <Label htmlFor={'exam-date' + suffix} required>Date</Label>
                  <Input id={'exam-date' + suffix} name="date" type="date" defaultValue={row.date} required />
                </div>
                <div className="min-w-0">
                  <Label htmlFor={'start-time' + suffix} required>Start time (PKT)</Label>
                  <Input id={'start-time' + suffix} name="startTime" type="time" defaultValue={row.startTime} required />
                </div>
                <div className="min-w-0">
                  <Label htmlFor={'venue' + suffix} required>Venue</Label>
                  <Input id={'venue' + suffix} name="venue" maxLength={120} required pattern=".*\S.*" defaultValue={row.venue} placeholder="Main hall" />
                </div>
                {rows.length > 1 && (
                  <Button type="button" variant="ghost" className="justify-self-end px-3 text-danger sm:col-span-2 xl:col-span-1"
                    aria-label={'Remove paper ' + (i + 1)} onClick={() => {
                      setRows(rows.filter(item => item.id !== row.id))
                      setError('')
                    }}>
                    <Trash2 className="h-4 w-4" /><span className="xl:hidden">Remove</span>
                  </Button>
                )}
              </fieldset>
            )
          })}
          <Button type="button" variant="outline" disabled={rows.length >= MAX_EXAM_PAPERS || saving}
            onClick={event => addPaper(event.currentTarget.form!)}>
            <Plus className="h-4 w-4" /> Add paper
          </Button>
        </section>
        {error && <p role="alert" className="col-span-full text-sm text-danger">{error}</p>}
        <div className="col-span-full flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" disabled={saving} onClick={() => onClose()}>Cancel</Button>
          <Button type="submit" isLoading={saving}>Create timetable</Button>
        </div>
      </form>
    </Card>
  )
}

export default function ExamAttendance({ canManage }: { canManage: boolean }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [scanBlocked, setScanBlocked] = useState(false)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')

  function reload() {
    setCatalog(null)
    setError('')
    setRevision(value => value + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    examRequest<Catalog>('', { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setCatalog(data)
      })
      .catch(e => {
        if (!controller.signal.aborted) setError(errorMessage(e))
      })
    return () => controller.abort()
  }, [revision])

  const sittings = catalog?.sittings ?? []
  const today = sittings.filter(s => s.date === catalog?.today)
  // One QR works for multiple papers. Avoid choosing the wrong one for the invigilator.
  const current = sittings.find(s => s.id === selected)
    ?? (today.length > 1 ? undefined : today[0] ?? sittings[0])

  return (
    <div className="space-y-5">
      <PageHeader title="Exam attendance" icon={ScanLine}
        actions={!creating && <>
          <Button variant="outline" disabled={scanBlocked} onClick={reload} aria-label="Refresh papers" title="Refresh papers">
            <RefreshCw className="h-4 w-4" />
          </Button>
          {canManage && <Button onClick={() => setCreating(true)} disabled={!catalog || scanBlocked}>
            <Plus className="h-4 w-4" /> New timetable
          </Button>}
        </>} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!catalog && !error && <p role="status" className="text-sm text-secondary">Loading exam papers…</p>}
      {catalog && creating && <NewTimetable catalog={catalog} onClose={id => {
        setCreating(false)
        if (id) {
          setSelected(id)
          reload()
        }
      }} />}
      {catalog && !creating && !sittings.length && (
        <EmptyState icon={CalendarPlus} title={canManage ? 'No exam timetables yet' : 'No papers assigned'}
          description={canManage
            ? 'Create a timetable for Classes VI–VIII to print QR slips and record attendance online for each paper.'
            : 'Ask the school administrator or headmaster to assign you as an invigilator, then refresh.'} />
      )}
      {catalog && !creating && sittings.length > 0 && (
        <>
          <div>
            <Label htmlFor="selected-sitting">Select paper for attendance</Label>
            <Select id="selected-sitting" disabled={scanBlocked} value={current?.id ?? ''} onChange={e => setSelected(Number(e.target.value))}>
              {!current && <option value="" disabled>Choose a paper before scanning</option>}
              {sittings.map(s => (
                <option key={s.id} value={s.id}>
                  {paperDate.format(new Date(s.date))} · {s.startTime} · {s.examName} · {s.paper} · {s.className} / {s.sectionName} · {s.venue}
                </option>
              ))}
            </Select>
            {!current && <p className="mt-2 text-sm text-secondary">You have multiple papers today. Check the class and start time before choosing one.</p>}
          </div>
          {current && <SittingView key={current.id} sittingId={current.id} canManage={canManage} invigilators={catalog.invigilators}
            scanBlocked={scanBlocked} onScanBlockedChange={setScanBlocked}
            onUpdated={() => {
              setSelected(current.id)
              reload()
            }}
            onSelectPaper={id => {
              setSelected(id)
              if (!sittings.some(s => s.id === id)) reload()
            }} />}
        </>
      )}
    </div>
  )
}
