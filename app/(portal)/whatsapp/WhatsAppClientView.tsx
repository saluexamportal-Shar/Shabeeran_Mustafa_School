'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  MessageSquare,
  Send,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  RotateCcw,
  Trash2,
  Sparkles,
  Info,
} from 'lucide-react'
import {
  PageHeader,
  Card,
  KpiCard,
  Button,
  Badge,
  Input,
  Select,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from '@/components/ui'
import { renderTemplate, TemplateLanguage } from '@/lib/whatsapp/templates'

interface WhatsAppItem {
  id: number
  familyId: number
  templateKey: string
  payload: {
    language?: TemplateLanguage
    whatsAppNumber?: string
    amount?: string | number
    childrenNames?: string
  } | null
  status: 'Pending' | 'Sent' | 'Failed' | 'Dry'
  provider: string
  sentAt: string | null
  errorMessage: string | null
  retryCount: number
  scheduledAt: string | null
  createdAt: string
  family: {
    id: number
    familyCode: string
    parentName: string
    whatsAppNumber: string | null
  }
}

interface WhatsAppStats {
  total: number
  pending: number
  dry: number
  sent: number
  failed: number
  provider: string
  isDryRun: boolean
}

interface MessageLog {
  id: number
  messageId: number
  event: string
  detail: string | null
  createdAt: string
}

export default function WhatsAppClientView() {
  const [items, setItems] = useState<WhatsAppItem[]>([])
  const [stats, setStats] = useState<WhatsAppStats>({
    total: 0,
    pending: 0,
    dry: 0,
    sent: 0,
    failed: 0,
    provider: 'dry-run',
    isDryRun: true,
  })
  const [loading, setLoading] = useState(true)
  const [dispatching, setDispatching] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  // Batch Fee Reminders Modal State
  const [batchModalOpen, setBatchModalOpen] = useState(false)
  const [batchYear, setBatchYear] = useState('2026-27')
  const [batchMonth, setBatchMonth] = useState('11')
  const [batchLang, setBatchLang] = useState<TemplateLanguage>('EN')
  const [batchDueDate, setBatchDueDate] = useState('10th of this month')
  const [batchSubmitting, setBatchSubmitting] = useState(false)
  const [batchResult, setBatchResult] = useState<string | null>(null)

  // Message Detail Preview Modal State
  const [previewItem, setPreviewItem] = useState<WhatsAppItem | null>(null)

  // Message Logs Modal State
  const [logsItem, setLogsItem] = useState<WhatsAppItem | null>(null)
  const [logsList, setLogsList] = useState<MessageLog[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)

  // Confirm delete or retry dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean
    title: string
    message: string
    action: () => Promise<void>
  }>({
    open: false,
    title: '',
    message: '',
    action: async () => {},
  })

  const fetchQueue = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: '20',
        status: statusFilter,
      })
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim())
      }

      const res = await fetch(`/api/whatsapp/queue?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to load queue')
      const data = await res.json()
      setItems(data.items || [])
      if (data.stats) setStats(data.stats)
      setTotalPages(data.totalPages || 1)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, searchQuery])

  useEffect(() => {
    fetchQueue()
  }, [fetchQueue])

  const handleDispatch = async () => {
    setDispatching(true)
    try {
      const res = await fetch('/api/whatsapp/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dispatch', batchLimit: 25 }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch queue')
      await fetchQueue()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Dispatch error')
    } finally {
      setDispatching(false)
    }
  }

  const handleBatchEnqueue = async (e: React.FormEvent) => {
    e.preventDefault()
    setBatchSubmitting(true)
    setBatchResult(null)
    try {
      const res = await fetch('/api/whatsapp/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enqueue_fee_reminders',
          academicYear: batchYear,
          month: parseInt(batchMonth, 10),
          language: batchLang,
          dueDate: batchDueDate,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to enqueue reminders')
      setBatchResult(data.message)
      await fetchQueue()
      setTimeout(() => {
        setBatchModalOpen(false)
        setBatchResult(null)
      }, 1500)
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Error queuing reminders')
    } finally {
      setBatchSubmitting(false)
    }
  }

  const handleRetry = async (messageId: number) => {
    try {
      const res = await fetch('/api/whatsapp/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry', messageId }),
      })
      if (!res.ok) throw new Error('Failed to requeue message')
      await fetchQueue()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Retry error')
    }
  }

  const handleDelete = async (messageId: number) => {
    setConfirmDialog({
      open: true,
      title: 'Remove Message from Queue',
      message: 'Are you sure you want to remove this message? This action will permanently remove it from the outgoing queue.',
      action: async () => {
        try {
          const res = await fetch('/api/whatsapp/queue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete', messageId }),
          })
          if (!res.ok) throw new Error('Failed to delete message')
          await fetchQueue()
        } catch (err) {
          alert(err instanceof Error && err.message ? err.message : 'Delete error')
        }
      },
    })
  }

  const handleOpenLogs = async (item: WhatsAppItem) => {
    setLogsItem(item)
    setLoadingLogs(true)
    try {
      const res = await fetch(`/api/whatsapp/messages/${item.id}/logs`)
      if (!res.ok) throw new Error('Failed to fetch logs')
      const data = await res.json()
      setLogsList(data.message?.logs || [])
    } catch (err) {
      console.error(err)
      setLogsList([])
    } finally {
      setLoadingLogs(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="WhatsApp Gateway & Queue"
        description="Audited notification dispatch, bilingual fee reminders and dry-run delivery engine"
        breadcrumbs="Dashboard / Operations / WhatsApp Gateway"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchQueue}
              isLoading={loading}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBatchModalOpen(true)}
              className="gap-2 border-primary/20 text-primary hover:bg-primary/5"
            >
              <Send className="h-4 w-4" />
              Batch Fee Reminders
            </Button>
            <Button
              size="sm"
              onClick={handleDispatch}
              isLoading={dispatching}
              disabled={stats.pending === 0}
              className="gap-2 bg-primary text-white hover:bg-primary-hover shadow-sm"
            >
              <Sparkles className="h-4 w-4" />
              Dispatch Queue ({stats.pending})
            </Button>
          </div>
        }
      />

      {/* Dry Run Notice Banner */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-sky-100 p-2 text-sky-700">
            <Info className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-semibold text-sky-900">
                Mode: Dry-Run Active (Simulated Delivery)
              </h4>
              <span className="inline-flex items-center rounded-full bg-sky-200 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                SAFE
              </span>
            </div>
            <p className="mt-1 text-xs text-sky-700 leading-relaxed">
              All WhatsApp fee reminders and parent notifications are rendered, recorded in the database,
              and fully audited without debiting external credits or sending real messages. Set{' '}
              <code className="rounded bg-sky-100 px-1 py-0.5 text-sky-900">WHATSAPP_PROVIDER=meta</code> in environment variables when ready for official production broadcast.
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          title="Total Audited Messages"
          value={stats.total.toLocaleString()}
          icon={MessageSquare}
          accent="indigo"
          subtitle="Lifetime queue entries"
        />
        <KpiCard
          title="Pending Queue"
          value={stats.pending.toLocaleString()}
          icon={Clock}
          accent="amber"
          subtitle="Awaiting dispatch"
        />
        <KpiCard
          title="Simulated (Dry-Run)"
          value={stats.dry.toLocaleString()}
          icon={CheckCircle2}
          accent="sky"
          subtitle="Safely logged deliveries"
        />
        <KpiCard
          title="Live Dispatched"
          value={stats.sent.toLocaleString()}
          icon={Send}
          accent="emerald"
          subtitle={`${stats.failed} failed deliveries`}
        />
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search by family, parent name or phone..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="pl-9 h-10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Pending', 'Dry', 'Sent', 'Failed'] as const).map((st) => (
              <button
                key={st}
                onClick={() => {
                  setStatusFilter(st)
                  setPage(1)
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  statusFilter === st
                    ? 'bg-primary text-white shadow-sm'
                    : 'bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {st === 'all' ? 'All Records' : st}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Queue Table */}
      <Card className="overflow-hidden border-border/80 shadow-sm">
        <div className="border-b border-border/70 bg-muted/20 px-6 py-3">
          <h3 className="text-sm font-semibold text-foreground">
            Message Queue Ledger ({stats.total} total)
          </h3>
        </div>

        {loading ? (
          <div className="p-8 space-y-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No WhatsApp messages found"
            description={
              searchQuery
                ? 'No messages matched your search query.'
                : 'The outgoing WhatsApp queue is currently empty. Use "Batch Fee Reminders" above to queue notifications.'
            }
            action={
              !searchQuery ? (
                <Button onClick={() => setBatchModalOpen(true)} size="sm">
                  Batch Fee Reminders
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                  <th className="px-6 py-3">Family / Recipient</th>
                  <th className="px-6 py-3">Phone Number</th>
                  <th className="px-6 py-3">Template</th>
                  <th className="px-6 py-3">Payload Summary</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Created / Sent</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item) => {
                  const p = item.payload ?? {}
                  const lang = p.language || 'EN'
                  const isUrdu = lang === 'UR'

                  let statusBadge = (
                    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                      Pending
                    </Badge>
                  )
                  if (item.status === 'Dry') {
                    statusBadge = (
                      <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-800">
                        Dry-Run
                      </Badge>
                    )
                  } else if (item.status === 'Sent') {
                    statusBadge = (
                      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800">
                        Delivered
                      </Badge>
                    )
                  } else if (item.status === 'Failed') {
                    statusBadge = (
                      <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-800">
                        Failed ({item.retryCount})
                      </Badge>
                    )
                  }

                  return (
                    <tr key={item.id} className="hover:bg-muted/10 transition-colors">
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-foreground">{item.family.parentName}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {item.family.familyCode}
                        </div>
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-foreground">
                        {p.whatsAppNumber || item.family.whatsAppNumber || '—'}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-xs text-foreground">
                            {item.templateKey}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              isUrdu ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {lang}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        {p.amount ? (
                          <div>
                            <span className="font-semibold text-foreground tabular-nums">
                              PKR {p.amount}
                            </span>
                            {p.childrenNames && (
                              <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                                {p.childrenNames}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Standard notification</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5">{statusBadge}</td>
                      <td className="px-6 py-3.5 text-xs text-muted-foreground">
                        <div>{new Date(item.createdAt).toLocaleDateString()}</div>
                        <div className="text-[11px]">
                          {item.sentAt ? new Date(item.sentAt).toLocaleTimeString() : 'Queued'}
                        </div>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Preview Message"
                            onClick={() => setPreviewItem(item)}
                            className="h-8 w-8 p-0"
                          >
                            <Eye className="h-4 w-4 text-foreground/70" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Audit Logs"
                            onClick={() => handleOpenLogs(item)}
                            className="h-8 w-8 p-0"
                          >
                            <FileText className="h-4 w-4 text-primary" />
                          </Button>
                          {item.status === 'Failed' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Retry Dispatch"
                              onClick={() => handleRetry(item.id)}
                              className="h-8 w-8 p-0 text-amber-600 hover:text-amber-700"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          )}
                          {item.status === 'Pending' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Delete from Queue"
                              onClick={() => handleDelete(item.id)}
                              className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-6 py-3">
            <span className="text-xs text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Batch Fee Reminders Modal */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Enqueue Batch Fee Reminders
                </h3>
                <p className="text-xs text-muted-foreground">
                  Consolidated WhatsApp alert sent to families with outstanding fee balances (one message per family)
                </p>
              </div>
              <button
                onClick={() => setBatchModalOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleBatchEnqueue} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Academic Year
                  </label>
                  <Input
                    value={batchYear}
                    onChange={(e) => setBatchYear(e.target.value)}
                    placeholder="2026-27"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Fee Month
                  </label>
                  <Select
                    value={batchMonth}
                    onChange={(e) => setBatchMonth(e.target.value)}
                    required
                  >
                    {[
                      { val: '1', label: '1 - January' },
                      { val: '2', label: '2 - February' },
                      { val: '3', label: '3 - March' },
                      { val: '4', label: '4 - April' },
                      { val: '5', label: '5 - May' },
                      { val: '6', label: '6 - June' },
                      { val: '7', label: '7 - July' },
                      { val: '8', label: '8 - August' },
                      { val: '9', label: '9 - September' },
                      { val: '10', label: '10 - October' },
                      { val: '11', label: '11 - November' },
                      { val: '12', label: '12 - December' },
                    ].map((m) => (
                      <option key={m.val} value={m.val}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Language
                  </label>
                  <Select
                    value={batchLang}
                    onChange={(e) => setBatchLang(e.target.value as TemplateLanguage)}
                  >
                    <option value="EN">English</option>
                    <option value="UR">اردو (Urdu Nastaliq)</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Due Date Mentioned
                  </label>
                  <Input
                    value={batchDueDate}
                    onChange={(e) => setBatchDueDate(e.target.value)}
                    placeholder="10th of this month"
                    required
                  />
                </div>
              </div>

              {/* Real-time Template Preview */}
              <div className="rounded-lg border border-border/80 bg-muted/30 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span>Template Preview</span>
                  <Badge variant="outline">{batchLang === 'UR' ? 'Nastaliq' : 'English'}</Badge>
                </div>
                <div
                  className={`text-xs text-foreground p-3 rounded bg-card border border-border/60 ${
                    batchLang === 'UR' ? 'font-urdu text-right leading-relaxed text-sm' : ''
                  }`}
                  dir={batchLang === 'UR' ? 'rtl' : 'ltr'}
                >
                  {renderTemplate('FEE_REMINDER', batchLang, {
                    parentName: 'Muhammad Hashim',
                    amount: '4,500',
                    childrenNames: 'Bilal Hashim, Ayesha Hashim',
                    monthName: 'November',
                    academicYear: batchYear,
                    dueDate: batchDueDate,
                  })}
                </div>
              </div>

              {batchResult && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium">
                  {batchResult}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBatchModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={batchSubmitting}
                  className="bg-primary text-white"
                >
                  Enqueue Reminders
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Message Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-lg p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  WhatsApp Message #{previewItem.id}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Recipient: {previewItem.family.parentName} ({previewItem.family.whatsAppNumber})
                </p>
              </div>
              <button
                onClick={() => setPreviewItem(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Template Key:</span>
                <span className="font-mono font-semibold">{previewItem.templateKey}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Status / Provider:</span>
                <span className="font-mono">
                  {previewItem.status} ({previewItem.provider})
                </span>
              </div>

              <div className="rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-muted-foreground">
                  Rendered Delivery Text:
                </div>
                <div
                  className={`text-sm text-foreground p-3 rounded-lg bg-card border border-border shadow-2xs leading-relaxed ${
                    previewItem.payload?.language === 'UR'
                      ? 'font-urdu text-right text-base leading-loose'
                      : ''
                  }`}
                  dir={previewItem.payload?.language === 'UR' ? 'rtl' : 'ltr'}
                >
                  {renderTemplate(
                    previewItem.templateKey,
                    previewItem.payload?.language || 'EN',
                    previewItem.payload || {}
                  )}
                </div>
              </div>

              {previewItem.errorMessage && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                  <span className="font-bold">Error:</span> {previewItem.errorMessage}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-border">
              <Button onClick={() => setPreviewItem(null)} variant="outline">
                Close
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Message Audit Logs Modal */}
      {logsItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-lg p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Audit History for #{logsItem.id}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Chronological event trail for this message
                </p>
              </div>
              <button
                onClick={() => setLogsItem(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {loadingLogs ? (
              <div className="p-6 space-y-3">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : logsList.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No event logs recorded for this message yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                {logsList.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-border/80 bg-muted/20 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground font-mono">
                        {log.event}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {log.detail && (
                      <p className="text-muted-foreground leading-relaxed">{log.detail}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-border">
              <Button onClick={() => setLogsItem(null)} variant="outline">
                Close
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.message}
        onConfirm={async () => {
          await confirmDialog.action()
          setConfirmDialog((prev) => ({ ...prev, open: false }))
        }}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  )
}

