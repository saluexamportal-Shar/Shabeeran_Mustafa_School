import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff, CheckCircle2, CircleAlert, ScanLine } from 'lucide-react'
import { Button, Card, Input, Label } from '@/components/ui'
import { type Candidate, ExamRequestError, errorMessage, examRequest, scanTime } from './exam'

type ScanResult = { candidate: Candidate; alreadyMarked: boolean }
type Feedback = { kind: 'success' | 'warning' | 'error'; message: string }

function CameraReader({ onScan }: { onScan: (token: string) => boolean }) {
  const id = useId()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    let scanner: Html5Qrcode | undefined
    let lastCode = ''
    let lastSeen = 0

    async function start() {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode')
      if (!active) return
      const camera = new Html5Qrcode(id, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      })
      await camera.start({ facingMode: 'environment' }, { fps: 10 }, token => {
        if (!active) return
        const now = Date.now()
        // A code held in front of the camera should produce one scan.
        const duplicate = token === lastCode && now - lastSeen < 1800
        if (!duplicate && !onScan(token)) return
        lastSeen = now
        lastCode = token
      }, undefined)
      if (!active) await camera.stop()
      else scanner = camera
    }

    start().catch(() => {
      if (active) setFailed(true)
    })
    return () => {
      active = false
      if (scanner?.isScanning) void scanner.stop().catch(() => {})
    }
  }, [id, onScan])

  return (
    <div className="mt-3">
      <div id={id} className="overflow-hidden rounded-xl bg-slate-900 [&_video]:w-full" />
      {failed
        ? <p className="text-sm text-danger" role="alert">Camera unavailable. Allow camera access on a secure connection, or use a USB scanner.</p>
        : <p className="mt-2 text-xs text-secondary">Hold one exam QR code in view until the student’s name appears.</p>}
    </div>
  )
}

export default function SlipScanner({ sittingId, paper, scheduleVersion, onSaved, onScanBlockedChange }: {
  sittingId: number
  paper: string
  scheduleVersion: number
  onSaved: (candidate: Candidate) => void
  onScanBlockedChange?: (blocked: boolean) => void
}) {
  const [camera, setCamera] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [phase, setPhase] = useState<'ready' | 'saving' | 'retry'>('ready')
  // Keep only the current slip in memory until the server confirms or staff discard it.
  const activeToken = useRef<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => () => {
    activeToken.current = null
    onScanBlockedChange?.(false)
  }, [onScanBlockedChange])

  const release = useCallback(() => {
    activeToken.current = null
    setPhase('ready')
    onScanBlockedChange?.(false)
  }, [onScanBlockedChange])

  const save = useCallback(async (token: string) => {
    setFeedback(null)
    setPhase('saving')
    onScanBlockedChange?.(true)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)
    try {
      const { candidate, alreadyMarked } = await examRequest<ScanResult>('/' + sittingId + '/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, scheduleVersion }),
        signal: controller.signal,
      })
      if (activeToken.current !== token) return
      if (!candidate?.attendedAt || !Number.isFinite(Date.parse(candidate.attendedAt))) {
        throw new ExamRequestError('Missing attendance timestamp.', 200)
      }
      onSaved(candidate)
      const status = alreadyMarked ? 'Already present' : 'Attendance saved online · Present'
      const time = ' · ' + scanTime.format(new Date(candidate.attendedAt)) + ' PKT'
      setFeedback({
        kind: alreadyMarked ? 'warning' : 'success',
        message: status + ' · ' + candidate.studentName + ' · Seat ' + candidate.seatNumber + ' · ' + paper + time,
      })
    } catch (e) {
      if (activeToken.current !== token) return
      const unconfirmed = e instanceof ExamRequestError && (e.status === 200 || e.status >= 500)
      if (controller.signal.aborted || e instanceof TypeError || unconfirmed) {
        // A lost reply can follow a successful save. Retrying the same slip is idempotent.
        setPhase('retry')
        setCamera(false)
        setFeedback({ kind: 'error', message: 'Attendance unconfirmed for ' + paper + '. Check your connection and retry this scan before continuing.' })
        return
      }
      setFeedback({ kind: 'error', message: 'Scan failed. ' + errorMessage(e) })
    } finally {
      clearTimeout(timer)
    }
    release()
  }, [sittingId, paper, scheduleVersion, onSaved, onScanBlockedChange, release])

  const scan = useCallback((value: string) => {
    const token = value.trim()
    if (!token || activeToken.current) return false
    activeToken.current = token
    void save(token)
    return true
  }, [save])

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-heading font-semibold">
        <ScanLine className="h-5 w-5 text-primary" /> Scan exam slips
      </h2>
      <p className="mt-1 break-words text-sm text-secondary">Each valid scan marks the student present online for <strong>{paper}</strong> only.</p>
      <Button className="mt-4 w-full" variant={camera ? 'outline' : 'primary'} disabled={phase === 'retry'} onClick={() => setCamera(!camera)}>
        {camera ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
        {camera ? 'Stop camera' : 'Start camera'}
      </Button>
      {camera && <CameraReader onScan={scan} />}
      <form className="mt-4" onSubmit={event => {
        event.preventDefault()
        if (!input.current) return
        scan(input.current.value)
        input.current.value = ''
        input.current.focus()
      }}>
        <Label htmlFor="exam-slip-code">Exam slip code</Label>
        <div className="flex items-center gap-2">
          <Input id="exam-slip-code" type="password" placeholder="Scan with a USB reader" ref={input} autoComplete="off"
            readOnly={phase !== 'ready'} spellCheck={false} maxLength={160} required />
          <Button type="submit" variant="outline" disabled={phase !== 'ready'}>Record</Button>
        </div>
      </form>
      <div role="status" aria-live="polite" aria-atomic="true">
        {phase === 'saving' && <p className="mt-3 text-sm text-secondary">Saving scan… Wait for confirmation.</p>}
        {feedback && (
          <div className={'mt-3 flex items-start gap-2 rounded-xl p-3 text-sm font-medium ' +
            (feedback.kind === 'success' ? 'bg-emerald-50 text-emerald-800' :
              feedback.kind === 'warning' ? 'bg-amber-50 text-amber-900' : 'bg-rose-50 text-rose-800')}>
            {feedback.kind === 'success' ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <CircleAlert className="h-5 w-5 shrink-0" />}
            <span className="min-w-0 break-words">{feedback.message}</span>
          </div>
        )}
      </div>
      {phase === 'retry' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" onClick={() => {
            if (activeToken.current) void save(activeToken.current)
            input.current?.focus()
          }}>Retry scan</Button>
          <Button type="button" variant="outline" onClick={() => {
            release()
            setFeedback({ kind: 'warning', message: 'Retry discarded. Check the register or rescan this slip to verify attendance.' })
            input.current?.focus()
          }}>Discard scan</Button>
        </div>
      )}
    </Card>
  )
}
