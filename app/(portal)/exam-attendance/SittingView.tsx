import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { CalendarDays, ChevronDown, MapPin, Printer, Search, UserRound } from 'lucide-react'
import { Badge, Button, Card, Input, Select } from '@/components/ui'
import {
  type Candidate, type Invigilator, type Sitting, type SittingDetails,
  errorMessage, ExamRequestError, examRequest, paperDate, scanTime,
} from './exam'
import InvigilatorSelect from './InvigilatorSelect'
import SlipScanner from './SlipScanner'
import EditPaper from './EditPaper'

function PrintControls({ sitting, canManage, scanBlocked }: { sitting: Sitting; canManage: boolean; scanBlocked: boolean }) {
  const [fromSeat, setFromSeat] = useState(1)
  const pdf = '/api/exam-attendance/' + sitting.id + '/pdf?kind='
  const batches = Math.ceil(sitting.total / 200)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canManage && batches > 1 && (
        <div>
          <Select aria-label="Slip batch" value={fromSeat} onChange={event => setFromSeat(Number(event.target.value))}>
            {Array.from({ length: batches }, (_, i) => (
              <option key={i} value={i * 200 + 1}>Seats {i * 200 + 1}–{Math.min((i + 1) * 200, sitting.total)}</option>
            ))}
          </Select>
        </div>
      )}
      {canManage && (
        <Button asChild>
          <a href={pdf + 'slips' + (batches > 1 ? '&fromSeat=' + fromSeat : '')} target="_blank" rel="noopener noreferrer">
            <Printer className="h-4 w-4" /> {batches > 1 ? 'Print slips' : 'Print all slips'}
          </a>
        </Button>
      )}
      {scanBlocked ? (
        <Button disabled variant="outline"><Printer className="h-4 w-4" /> Awaiting scan confirmation</Button>
      ) : <Button asChild variant="outline">
        <a href={pdf + 'sheet'} target="_blank" rel="noopener noreferrer">
          <Printer className="h-4 w-4" /> Attendance sheet
        </a>
      </Button>}
    </div>
  )
}

function PaperTimetable({ timetable, canManage, selected, onSelect, scanBlocked }: {
  timetable: SittingDetails['timetable']
  canManage: boolean
  selected: number
  scanBlocked: boolean
  onSelect: (id: number) => void
}) {
  return (
    <details className="group border-t border-border pt-3" open={timetable.length > 1 && timetable.length <= 4}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
        <CalendarDays className="h-4 w-4 text-primary" />
        {canManage ? 'Exam timetable' : 'Assigned papers'} ({timetable.length})
        <ChevronDown className="h-4 w-4 text-secondary transition-transform group-open:rotate-180" />
        <span className="ml-auto text-xs font-normal text-secondary">
          {canManage ? 'Print one slip per student for all papers.' : 'Use the same student slip for each paper.'}
        </span>
      </summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {timetable.map(entry => (
          <button type="button" key={entry.id} aria-pressed={entry.id === selected} disabled={scanBlocked}
            onClick={() => onSelect(entry.id)}
            className={'min-w-0 cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors ' +
              (entry.id === selected ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-slate-50')}>
            <span className="flex items-start justify-between gap-2 text-sm font-semibold">
              <span className="min-w-0 break-words">{entry.paper}</span>
              {entry.id === selected && <span className="text-xs font-medium text-primary">Selected</span>}
            </span>
            <span className="mt-0.5 block break-words text-xs text-secondary">
              {paperDate.format(new Date(entry.date))} · {entry.startTime} PKT · {entry.venue}
            </span>
          </button>
        ))}
      </div>
    </details>
  )
}

function RosterTable({ sitting, candidates, canManage }: SittingDetails & { canManage: boolean }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const term = query.trim().toLowerCase()
  const visible = candidates.filter(candidate => {
    if (status === 'present' && !candidate.attendedAt) return false
    if (status === 'unmarked' && candidate.attendedAt) return false
    return [candidate.studentName, String(candidate.seatNumber), candidate.studentCode, candidate.rollNumber]
      .some(value => value?.toLowerCase().includes(term))
  })
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold">Attendance register</h2>
          <span className="text-sm text-secondary" aria-live="polite">
            <strong className="text-emerald-700">{sitting.present} of {sitting.total} present</strong>
            {' · '}{sitting.total - sitting.present} unmarked
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: (100 * sitting.present / (sitting.total || 1)) + '%' }} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input leadingIcon={Search} type="search" aria-label="Search candidates" placeholder="Name, seat or student code"
            value={query} onChange={event => setQuery(event.target.value)} />
          <div className="shrink-0">
            <Select aria-label="Attendance status" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="all">All students</option>
              <option value="present">Present</option>
              <option value="unmarked">Unmarked</option>
            </Select>
          </div>
        </div>
      </div>
      <div className="max-h-[65vh] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-slate-50 text-xs font-medium text-secondary">
            <tr>
              <th scope="col" className="px-3 py-3 sm:px-5">Seat</th>
              <th scope="col" className="pr-2">Student</th>
              <th scope="col" className="pr-2">Attendance</th>
              {canManage && <th scope="col" className="pr-3 text-right">Slip</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map(candidate => (
              <tr key={candidate.id} className="hover:bg-slate-50">
                <td className="px-3 py-3 font-mono text-sm font-medium sm:px-5">{candidate.seatNumber}</td>
                <th scope="row" className="break-words py-3 pr-2 font-semibold">
                  {candidate.studentName}
                  <span className="mt-0.5 block text-xs font-normal text-secondary">
                    {sitting.source === 'register' ? 'GR# ' : ''}{candidate.studentCode}
                    {candidate.rollNumber && ' · Roll ' + candidate.rollNumber}
                  </span>
                </th>
                <td className="py-3 pr-2">
                  {candidate.attendedAt ? (
                    <>
                      <Badge variant="success">Present</Badge>
                      <time className="mt-1 block text-xs tabular-nums text-secondary" dateTime={candidate.attendedAt}>
                        {scanTime.format(new Date(candidate.attendedAt))} PKT
                      </time>
                    </>
                  ) : <span className="text-xs text-secondary">Unmarked</span>}
                </td>
                {canManage && (
                  <td className="pr-2 text-right">
                    <Button asChild size="icon-sm" variant="ghost">
                      <a href={'/api/exam-attendance/' + sitting.id + '/pdf?kind=slips&candidateId=' + candidate.id}
                        target="_blank" rel="noopener noreferrer" aria-label={'Print slip for seat ' + candidate.seatNumber}>
                        <Printer className="h-4 w-4" />
                      </a>
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p className="p-6 text-center text-sm text-secondary">No students match these filters.</p>}
      </div>
    </Card>
  )
}

export default function SittingView({ sittingId, canManage, invigilators, onSelectPaper, onUpdated, scanBlocked, onScanBlockedChange }: {
  sittingId: number
  canManage: boolean
  invigilators: Invigilator[]
  onSelectPaper: (id: number) => void
  onUpdated: () => void
  scanBlocked: boolean
  onScanBlockedChange: (blocked: boolean) => void
}) {
  const [details, setDetails] = useState<SittingDetails | null>(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [assignmentError, setAssignmentError] = useState('')
  const revision = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      const version = revision.current
      try {
        const result = await examRequest<SittingDetails>('/' + sittingId, { signal: controller.signal })
        if (controller.signal.aborted || version !== revision.current) return
        setDetails(result)
        setError('')
      } catch (e) {
        if (!controller.signal.aborted && version === revision.current) {
          setError(errorMessage(e))
          // A temporary connection issue must not dismiss an unconfirmed scan.
          // Clear private data immediately if the server denies access.
          if (e instanceof ExamRequestError && e.status >= 400 && e.status < 500) setDetails(null)
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 15000)
      }
    }
    void load()
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [sittingId, refresh])

  const applyScan = useCallback((candidate: Candidate) => {
    // Discard any polling response started before this scan was saved.
    revision.current++
    setDetails(current => {
      if (!current) return null
      const candidates = current.candidates.map(row => row.id === candidate.id ? candidate : row)
      const present = candidates.filter(row => row.attendedAt).length
      return { ...current, candidates, sitting: { ...current.sitting, present } }
    })
  }, [])

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invigilatorId = Number(new FormData(event.currentTarget).get('invigilatorId')) || null
    setSaving(true)
    setAssignmentError('')
    try {
      await examRequest('/' + sittingId, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invigilatorId }),
      })
      setEditing(false)
      setRefresh(value => value + 1)
    } catch (e) {
      setAssignmentError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  if (!details && error) return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-sm text-danger">{error}</p>
      <Button variant="outline" size="sm" onClick={() => setRefresh(value => value + 1)}>Retry</Button>
    </div>
  )
  if (!details) return <p role="status" className="text-sm text-secondary">Loading attendance…</p>
  const { sitting, today, timetable } = details
  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          The register could not refresh. Showing the last saved list. {error}
        </p>
      )}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-primary">{sitting.examName}</p>
            <h2 className="break-words font-heading text-xl font-semibold">{sitting.paper} · {sitting.className} / {sitting.sectionName}</h2>
          </div>
          <PrintControls sitting={sitting} canManage={canManage} scanBlocked={scanBlocked} />
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" />
            {paperDate.format(new Date(sitting.date))} · {sitting.startTime} PKT
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" /> <span className="min-w-0 break-words">{sitting.venue}</span></span>
          <span className="inline-flex items-center gap-1.5">
            <UserRound className="h-4 w-4" /> {sitting.invigilatorName || 'No invigilator assigned'}
          </span>
          {canManage && !editing && (
            <Button size="sm" variant="outline" onClick={() => { setEditing(true); setAssignmentError('') }}>
              {sitting.invigilatorId ? 'Change invigilator' : 'Assign invigilator'}
            </Button>
          )}
        </div>
        {canManage && editing && (
          <form onSubmit={assign} className="flex flex-wrap items-end gap-2 border-t border-border pt-4">
            <p className="w-full text-sm text-secondary">This assignment applies to {sitting.paper} only.</p>
            <div className="min-w-0 flex-1 basis-64">
              <InvigilatorSelect staff={invigilators} currentId={sitting.invigilatorId} />
            </div>
            <Button type="submit" isLoading={saving}>Save assignment</Button>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
            {assignmentError && <p className="w-full text-sm text-danger" role="alert">{assignmentError}</p>}
          </form>
        )}
        {canManage && !scanBlocked && !editing && sitting.present === 0 && (
          <EditPaper sitting={sitting} onUpdated={onUpdated} />
        )}
        <PaperTimetable timetable={timetable} selected={sitting.id} canManage={canManage} onSelect={onSelectPaper} scanBlocked={scanBlocked} />
      </Card>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        {sitting.date === today ? (
          <SlipScanner key={sitting.scheduleVersion} sittingId={sittingId} scheduleVersion={sitting.scheduleVersion}
            paper={sitting.paper} onSaved={applyScan} onScanBlockedChange={onScanBlockedChange} />
        ) : (
          <Card className="p-5 text-sm text-secondary">
            <h2 className="mb-1 font-heading text-base font-semibold text-foreground">
              {sitting.date < today ? 'Scanning closed' : 'Scheduled exam'}
            </h2>
            Scanning is available only on {paperDate.format(new Date(sitting.date))} in Pakistan.
          </Card>
        )}
        <RosterTable {...details} canManage={canManage} />
      </div>
    </>
  )
}
