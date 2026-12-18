'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import {
  FileSpreadsheet,
  Download,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react'
import { ImportRowPreview } from '@/app/api/students/import/route'
import { Button, Card } from '@/components/ui'

export default function StudentImportWizard() {
  const { data: session } = useSession()
  const role = session?.user.role
  const [file, setFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [committing, setCommitting] = useState(false)
  const [previewData, setPreviewData] = useState<{
    totalRows: number
    validCount: number
    invalidCount: number
    rows: ImportRowPreview[]
  } | null>(null)
  const [filterErrorsOnly, setFilterErrorsOnly] = useState(false)
  const [importResult, setImportResult] = useState<{
    importedCount: number
    skippedCount: number
  } | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) {
      setFile(f)
      setPreviewData(null)
      setImportResult(null)
      setErrorMsg(null)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    const f = e.dataTransfer.files?.[0]
    if (f) {
      setFile(f)
      setPreviewData(null)
      setImportResult(null)
      setErrorMsg(null)
    }
  }

  // Step 2: Send to /api/students/import with mode=validate
  const handleValidate = async () => {
    if (!file) return
    try {
      setAnalyzing(true)
      setErrorMsg(null)

      const formData = new FormData()
      formData.append('file', file)
      formData.append('mode', 'validate')

      const res = await fetch('/api/students/import', {
        method: 'POST',
        body: formData,
      })

      if (res.ok) {
        const data = await res.json()
        setPreviewData(data)
      } else {
        const err = await res.json()
        setErrorMsg(err.error || 'Failed to parse Excel file')
      }
    } catch (err) {
      console.error(err)
      setErrorMsg('Failed to process file')
    } finally {
      setAnalyzing(false)
    }
  }

  // Step 4: Commit valid rows
  const handleCommit = async () => {
    if (!previewData || previewData.validCount === 0) return
    try {
      setCommitting(true)
      setErrorMsg(null)

      const validRows = previewData.rows.filter((r) => r.isValid)

      const res = await fetch('/api/students/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'commit',
          rows: validRows,
        }),
      })

      if (res.ok) {
        const result = await res.json()
        setImportResult(result)
      } else {
        const err = await res.json()
        setErrorMsg(err.error || 'Failed to commit import')
      }
    } catch (err) {
      console.error(err)
      setErrorMsg('Import commit failed')
    } finally {
      setCommitting(false)
    }
  }

  const displayedRows = previewData
    ? filterErrorsOnly
      ? previewData.rows.filter((r) => !r.isValid)
      : previewData.rows
    : []

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/students"
            className="p-2 bg-card border border-border text-secondary hover:text-foreground hover:bg-slate-100 rounded-[10px] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Student Excel Import Wizard</h1>
            <p className="text-sm text-secondary">
              Bulk import students with automated duplicate checks and sibling family grouping
            </p>
          </div>
        </div>

        {/* Download template */}
        <a
          href="/api/students/import/template"
          download="students_import_template.xlsx"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-secondary hover:text-foreground bg-card border border-border hover:bg-slate-100 rounded-[10px] shadow-xs transition-colors"
        >
          <Download className="w-4 h-4 text-muted" />
          Download Sample Template (.xlsx)
        </a>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-card bg-danger-tint border border-rose-200 text-danger text-sm flex items-center gap-3">
          <XCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Completion Screen */}
      {importResult ? (
        <Card className="text-center p-8 sm:p-12">
          <div className="w-16 h-16 bg-success-tint text-success rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-200">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="font-heading text-2xl font-bold text-foreground mb-2">Import Completed Successfully!</h2>
          <p className="text-secondary text-sm max-w-md mx-auto mb-6">
            All valid student records and family sibling links have been securely saved to the database. Unique QR tokens were automatically generated.
          </p>

          <div className="flex items-center justify-center gap-6 mb-8">
            <div className="bg-success-tint border border-emerald-200 p-4 rounded-card text-center min-w-[140px]">
              <div className="font-heading text-3xl font-extrabold text-success">
                {importResult.importedCount}
              </div>
              <div className="text-xs font-semibold text-emerald-800 uppercase mt-1">
                Students Imported
              </div>
            </div>

            {importResult.skippedCount > 0 && (
              <div className="bg-warning-tint border border-amber-200 p-4 rounded-card text-center min-w-[140px]">
                <div className="font-heading text-3xl font-extrabold text-amber-700">
                  {importResult.skippedCount}
                </div>
                <div className="text-xs font-semibold text-amber-800 uppercase mt-1">
                  Rows Skipped
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-center gap-3">
            <Button
              variant="primary"
              onClick={() => {
                window.location.href = '/students'
              }}
            >
              View Student Directory
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setFile(null)
                setPreviewData(null)
                setImportResult(null)
              }}
            >
              Import Another File
            </Button>
          </div>
        </Card>
      ) : !previewData ? (
        /* Step 1: Upload File */
        <Card className="p-8 sm:p-12">
          <div className="max-w-xl mx-auto text-center space-y-5">
            <div className="p-4 bg-primary-tint text-primary rounded-[12px] inline-block border border-primary/20">
              <UploadCloud className="w-12 h-12" />
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-xl font-bold text-foreground">Upload Excel Spreadsheet</h2>
              <p className="text-sm text-secondary">
                Select or drag-and-drop an <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">.xlsx</code> or <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">.csv</code> spreadsheet containing student records.
                Use the provided template for automatic column mapping.
              </p>
              {(role === 'admin' || role === 'headmaster') && (
                <Link href="/general-register" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                  Import a GR# spreadsheet in the General Register
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              )}
            </div>

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-card p-8 sm:p-10 transition-all ${
                isDragging
                  ? 'border-primary bg-primary-tint/30 scale-[1.01]'
                  : file
                  ? 'border-emerald-400 bg-emerald-50/30'
                  : 'border-border hover:border-primary/50 bg-slate-50/50'
              }`}
            >
              <input
                type="file"
                id="excel-file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <label
                htmlFor="excel-file"
                className="cursor-pointer flex flex-col items-center justify-center gap-2.5"
              >
                <div className={`p-3 rounded-full ${file ? 'bg-success-tint text-success' : 'bg-primary-tint text-primary'}`}>
                  <FileSpreadsheet className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <span className="text-sm font-semibold text-foreground block">
                    {file ? file.name : 'Click to browse or drop spreadsheet file here'}
                  </span>
                  <span className="text-xs text-secondary block">
                    {file
                      ? `${(file.size / 1024).toFixed(1)} KB — Ready to analyze`
                      : 'Excel (.xlsx, .xls) or CSV up to 10MB'}
                  </span>
                </div>
              </label>
            </div>

            <Button
              onClick={handleValidate}
              disabled={!file || analyzing}
              isLoading={analyzing}
              size="lg"
              className="w-full sm:w-auto"
            >
              Analyze & Preview Rows
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </Card>
      ) : (
        /* Step 2 & 3: Preview with Row-Level Errors */
        <div className="space-y-4">
          {/* Summary Strip */}
          <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-sm font-semibold text-foreground">
                Total Rows: <span className="font-bold font-mono">{previewData.totalRows}</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-success-tint text-success border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {previewData.validCount} Valid (Ready to Import)
              </div>
              {previewData.invalidCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-danger-tint text-danger border border-rose-200">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {previewData.invalidCount} with Errors (Will be Skipped)
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {previewData.invalidCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setFilterErrorsOnly(!filterErrorsOnly)}
                >
                  {filterErrorsOnly ? 'Show All Rows' : 'Show Errors Only'}
                </Button>
              )}

              <Button
                variant="primary"
                size="sm"
                onClick={handleCommit}
                disabled={committing || previewData.validCount === 0}
                isLoading={committing}
              >
                Confirm & Import {previewData.validCount} Students
                <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </Card>

          {/* Validation Table */}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-border text-secondary font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Row #</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Father Name</th>
                    <th className="py-3 px-4">Class - Sec</th>
                    <th className="py-3 px-4">Roll No</th>
                    <th className="py-3 px-4">Date of Birth</th>
                    <th className="py-3 px-4">Parent / WhatsApp</th>
                    <th className="py-3 px-4">Validation Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {displayedRows.map((r) => (
                    <tr
                      key={r.rowNumber}
                      className={r.isValid ? 'hover:bg-slate-50/60' : 'bg-rose-50/30 hover:bg-rose-50/60'}
                    >
                      <td className="py-3 px-4 font-mono text-secondary font-medium">#{r.rowNumber}</td>
                      <td className="py-3 px-4">
                        {r.isValid ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-tint text-success border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-tint text-danger border border-rose-200">
                            <XCircle className="w-3 h-3" />
                            Invalid
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">{r.name}</td>
                      <td className="py-3 px-4 text-secondary">{r.fatherName}</td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-foreground">
                          {r.className} - {r.sectionName}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-foreground">{r.rollNumber}</td>
                      <td className="py-3 px-4 text-secondary">{r.dateOfBirth}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-foreground">{r.parentName}</div>
                        <div className="text-xs text-success font-mono">{r.whatsAppNumber}</div>
                      </td>
                      <td className="py-3 px-4">
                        {r.errors.length > 0 ? (
                          <ul className="list-disc list-inside text-xs text-danger space-y-0.5">
                            {r.errors.map((err, idx) => (
                              <li key={idx}>{err}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-success text-xs font-medium">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
