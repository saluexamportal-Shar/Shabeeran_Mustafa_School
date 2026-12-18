'use client'

import { Fragment, useEffect, useState } from 'react'
import { BookOpenText, ChevronDown, ChevronUp, Search, Upload } from 'lucide-react'
import { Button, Card, EmptyState, Input, PageHeader, Select } from '@/components/ui'
import RegisterImport from './RegisterImport'

type Entry = {
  id: number
  grNumber: string
  studentName: string
  fatherName: string | null
  className: string
  sectionName: string
  dateOfBirth: string | null
  admissionDate: string | null
  gender: string | null
  religion: string | null
  motherTongue: string | null
  cnicOrBForm: string | null
  parentCnic: string | null
  contactNumber: string | null
  semisCode: string | null
  serialNumber: string | null
  sourceName: string | null
  sourceStatus: string | null
}

type RegisterPage = {
  rows: Entry[]
  total: number
  page: number
  limit: number
  classes: string[]
  sections: string[]
}

const initialFilters = { q: '', className: '', sectionName: '', page: 1 }
const dateFormatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })

function formatDate(date: string | null) {
  return date ? dateFormatter.format(new Date(date)) : '—'
}

function RecordDetails({ entry }: { entry: Entry }) {
  const fields = [
    ['Father', entry.fatherName],
    ['Admission date', formatDate(entry.admissionDate)],
    ['Date of birth', formatDate(entry.dateOfBirth)],
    ['Gender', entry.gender],
    ['Mother tongue', entry.motherTongue],
    ['Religion', entry.religion],
    ['Student CNIC or B-form', entry.cnicOrBForm],
    ['Parent CNIC', entry.parentCnic],
    ['Contact number', entry.contactNumber],
    ['SEMIS code', entry.semisCode],
    ['Serial number', entry.serialNumber],
    ['Source document', entry.sourceName],
    ['Document status', entry.sourceStatus],
  ]

  return (
    <dl className="grid gap-4 break-words bg-slate-50 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-secondary">{label}</dt>
          <dd className="mt-1 font-medium">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function GeneralRegister() {
  const [filters, setFilters] = useState(initialFilters)
  const [data, setData] = useState<RegisterPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  function update(changes: Partial<typeof initialFilters>) {
    setExpandedId(null)
    setLoading(true)
    setError(false)
    setFilters(previous => ({ ...previous, page: 1, ...changes }))
  }

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const params = new URLSearchParams({
        ...filters, q: filters.q.trim(), page: String(filters.page), limit: '25',
      })
      try {
        const response = await fetch('/api/general-register?' + params, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!response.ok) throw new Error()
        const page: RegisterPage = await response.json()
        if (!controller.signal.aborted) setData(page)
      } catch {
        if (!controller.signal.aborted) setError(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    const timer = window.setTimeout(load, filters.q ? 250 : 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [filters])

  const filtered = Boolean(filters.q || filters.className || filters.sectionName)
  const start = data ? (data.page - 1) * data.limit : 0

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="General Register"
        icon={BookOpenText}
        actions={
          <Button onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" />Import Excel
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 gap-3 border-b border-border p-4 md:grid-cols-[1fr_9rem_9rem_auto]">
          <div className="col-span-2 md:col-span-1">
            <Input type="search" leadingIcon={Search} aria-label="Search General Register"
              placeholder="Search by GR# or name" value={filters.q}
              onChange={event => update({ q: event.target.value })} />
          </div>
          <Select aria-label="Class" value={filters.className}
            onChange={event => update({ className: event.target.value, sectionName: '' })}>
            <option value="">All classes</option>
            {data?.classes.map(name => <option key={name} value={name}>{name}</option>)}
          </Select>
          <Select aria-label="Section" value={filters.sectionName}
            onChange={event => update({ sectionName: event.target.value })}>
            <option value="">All sections</option>
            {data?.sections.map(name => <option key={name} value={name}>{name}</option>)}
          </Select>
          {filtered && <Button variant="ghost" onClick={() => update(initialFilters)}>Clear filters</Button>}
        </div>

        {loading ? (
          <p role="status" className="p-10 text-center text-sm text-secondary">Loading register…</p>
        ) : error ? (
          <EmptyState title="Unable to load the register" className="border-none"
            action={<Button onClick={() => update(filters)}>Try again</Button>} />
        ) : !data?.rows.length ? (
          <EmptyState title={filtered ? 'No matching records' : 'The register is empty'} className="border-none"
            description={filtered ? 'Try another name or clear the filters.' : 'Import a GR# workbook to add records.'} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-foreground">
                <thead className="bg-slate-50 text-xs font-semibold text-secondary">
                  <tr>
                    <th scope="col" className="px-3 py-3 sm:px-5">GR#</th>
                    <th scope="col" className="py-3 pr-3">Student</th>
                    <th scope="col" className="hidden py-3 pr-3 md:table-cell">Father</th>
                    <th scope="col" className="py-3 pr-3">Class / section</th>
                    <th scope="col" className="hidden py-3 pr-3 lg:table-cell">Admission date</th>
                    <th scope="col" className="pr-3 text-right"><span className="sr-only">Record details</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.rows.map(entry => {
                    const expanded = entry.id === expandedId
                    return (
                      <Fragment key={entry.id}>
                        <tr className="hover:bg-slate-50">
                          <td className="px-3 py-3 font-mono text-xs font-semibold text-primary sm:px-5">{entry.grNumber}</td>
                          <th scope="row" className="py-3 pr-3 font-semibold">{entry.studentName}</th>
                          <td className="hidden py-3 pr-3 text-secondary md:table-cell">{entry.fatherName || '—'}</td>
                          <td className="py-3 pr-3">{entry.className} / {entry.sectionName}</td>
                          <td className="hidden py-3 pr-3 text-secondary lg:table-cell">{formatDate(entry.admissionDate)}</td>
                          <td className="pr-2 text-right">
                            <Button variant="ghost" size="sm" aria-expanded={expanded}
                              aria-label={`${expanded ? 'Hide' : 'View'} details for GR# ${entry.grNumber}`}
                              onClick={() => setExpandedId(expanded ? null : entry.id)}>
                              <span className="hidden sm:inline">{expanded ? 'Hide' : 'Details'}</span>
                              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </Button>
                          </td>
                        </tr>
                        {expanded && <tr><td colSpan={6}><RecordDetails entry={entry} /></td></tr>}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <p className="text-sm text-secondary" aria-live="polite">
                {(start + 1).toLocaleString()}–{(start + data.rows.length).toLocaleString()} of {data.total.toLocaleString()}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={data.page <= 1}
                  onClick={() => update({ page: data.page - 1 })}>Previous</Button>
                <Button size="sm" variant="outline" disabled={start + data.rows.length >= data.total}
                  onClick={() => update({ page: data.page + 1 })}>Next</Button>
              </div>
            </div>
          </>
        )}
      </Card>
      {importOpen && (
        <RegisterImport onClose={() => setImportOpen(false)} onImported={() => update(initialFilters)} />
      )}
    </div>
  )
}
