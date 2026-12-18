'use client'

import { useEffect, useRef, useState } from 'react'
import { FileSpreadsheet, X } from 'lucide-react'
import { Button } from '@/components/ui'

type ImportSummary = {
  totalRows: number
  ready: number
  duplicates: number
  invalid: number
  issues: { row: number; reason: string }[]
  imported: number
}

type ImportProps = {
  onClose: () => void
  onImported: () => void
}

export default function RegisterImport({ onClose, onImported }: ImportProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [complete, setComplete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function submit() {
    if (!file || busy || complete) return
    setBusy(true)
    setError('')
    const body = new FormData()
    body.append('file', file)
    body.append('mode', summary ? 'import' : 'preview')
    try {
      const response = await fetch('/api/general-register', { method: 'POST', body })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error || 'Unable to process this workbook.')
        return
      }
      setSummary(result)
      if (summary) {
        setComplete(true)
        onImported()
      }
    } catch {
      setError('Unable to reach the register. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="register-import-title"
      onCancel={event => { if (busy) event.preventDefault() }}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-card bg-card p-6 text-foreground shadow-float backdrop:bg-slate-950/45"
    >
      <div className="mb-5 flex items-center gap-3">
        <FileSpreadsheet className="h-6 w-6 text-primary" />
        <h2 id="register-import-title" className="flex-1 font-heading text-lg font-bold">
          {complete ? 'Import complete' : 'Import General Register'}
        </h2>
        <Button aria-label="Close" size="icon-sm" variant="ghost" disabled={busy} onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      {!complete && (
        <label className="block text-sm font-medium">
          Excel workbook with a GR# column (.xlsx)
          <input
            type="file"
            accept=".xlsx"
            disabled={busy}
            className="mt-2 block w-full rounded-[10px] border border-input p-2 text-sm file:mr-3 file:cursor-pointer file:rounded-md file:bg-primary-tint file:px-3 file:py-2 file:font-semibold file:text-primary"
            onChange={event => {
              setFile(event.target.files?.[0] ?? null)
              setSummary(null)
              setError('')
            }}
          />
        </label>
      )}

      {summary && (
        <section className="mt-5 space-y-3 text-sm" aria-live="polite">
          <p className="font-semibold">
            {(complete ? summary.imported : summary.ready).toLocaleString()} of {summary.totalRows.toLocaleString()} rows {complete ? 'imported' : 'ready to import'}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-[10px] bg-slate-50 p-3 text-secondary">
            <span>{summary.duplicates.toLocaleString()} duplicate</span>
            <span>{summary.invalid.toLocaleString()} invalid</span>
            <span className="font-semibold">{(summary.duplicates + summary.invalid).toLocaleString()} skipped</span>
          </div>
          {summary.issues.length > 0 && (
            <details open>
              <summary className="cursor-pointer font-medium">Row issues ({summary.issues.length} shown)</summary>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-secondary">
                {summary.issues.map(issue => (
                  <li key={issue.row}>Row {issue.row} — {issue.reason}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}

      <div className="mt-6 flex justify-end gap-3">
        {complete ? (
          <Button onClick={onClose}>View register</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button onClick={submit} isLoading={busy} disabled={!file || summary?.ready === 0}>
              {summary ? 'Confirm import' : 'Preview import'}
            </Button>
          </>
        )}
      </div>
    </dialog>
  )
}
