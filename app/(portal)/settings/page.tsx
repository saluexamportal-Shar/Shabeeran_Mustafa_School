'use client'

import { SCHOOL_NAME } from '@/lib/school'
import { useState, useEffect } from 'react'
import { School, Clock, Calendar, Mail } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  PageHeader,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  Label,
  Textarea,
  PhoneField,
  StickyFormActions,
  Skeleton,
  Button,
} from '@/components/ui'
import { DEFAULT_PERIODS } from '@/lib/timetable'

type Settings = {
  id: number
  name: string
  address: string | null
  phone: string | null
  email: string | null
  academicYear: string
  attendanceCutoffTime: string
  monthlyLeaveQuota: number
  yearlyLeaveQuota: number
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [initialSettings, setInitialSettings] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        setSettings(d)
        setInitialSettings(d)
        setLoading(false)
      })
      .catch((err) => {
        console.error(err)
        toast.error('Failed to load settings')
        setLoading(false)
      })
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? 'Failed to save')
        return
      }
      setSettings(data)
      setInitialSettings(data)
      toast.success('School settings updated successfully')
    } catch {
      toast.error('Error saving settings')
    } finally {
      setSaving(false)
    }
  }

  const hasChanges =
    JSON.stringify(settings) !== JSON.stringify(initialSettings)

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    )
  }

  if (!settings) return null

  return (
    <div className="space-y-6">
      {/* Modern Page Header */}
      <PageHeader
        title="School Settings"
        description="Configure institution identity, academic sessions, and operational policies"
        icon={School}
      />

      <form onSubmit={save} className="space-y-6">
        {/* Full-width 2-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: School Identity & Contacts */}
          <Card>
            <CardHeader>
              <CardTitle>School Information</CardTitle>
              <CardDescription>
                Public institutional identity shown on reports and ID cards
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="school-name" required>
                  School Name
                </Label>
                <Input
                  id="school-name"
                  value={settings.name}
                  onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                  placeholder={SCHOOL_NAME}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="school-phone">Official Phone</Label>
                  <PhoneField
                    id="school-phone"
                    value={settings.phone ?? ''}
                    onChange={(val) => setSettings({ ...settings, phone: val })}
                  />
                </div>
                <div>
                  <Label htmlFor="school-email">Email Address</Label>
                  <Input
                    id="school-email"
                    type="email"
                    leadingIcon={Mail}
                    value={settings.email ?? ''}
                    onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                    placeholder="contact@school.edu.pk"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="school-address">Physical Campus Address</Label>
                <Textarea
                  id="school-address"
                  rows={3}
                  value={settings.address ?? ''}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                  placeholder="Enter full campus street address..."
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Academic & Attendance Policies */}
          <Card>
            <CardHeader>
              <CardTitle>Academic & Attendance Defaults</CardTitle>
              <CardDescription>
                Session year, daily attendance cutoffs, and faculty leave quotas
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="academic-year" required>
                    Active Academic Year
                  </Label>
                  <Input
                    id="academic-year"
                    leadingIcon={Calendar}
                    value={settings.academicYear}
                    onChange={(e) => setSettings({ ...settings, academicYear: e.target.value })}
                    placeholder="e.g. 2026-27"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="cutoff-time" required>
                    Attendance Cutoff Time
                  </Label>
                  <Input
                    id="cutoff-time"
                    type="time"
                    leadingIcon={Clock}
                    value={settings.attendanceCutoffTime}
                    onChange={(e) =>
                      setSettings({ ...settings, attendanceCutoffTime: e.target.value })
                    }
                    required
                  />
                  <p className="text-xs text-muted mt-1">
                    Scans after this hour are automatically flagged as Late.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <Label htmlFor="monthly-quota" required>
                    Monthly Leave Quota (Days)
                  </Label>
                  <Input
                    id="monthly-quota"
                    type="number"
                    min={0}
                    max={30}
                    value={settings.monthlyLeaveQuota}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        monthlyLeaveQuota: parseInt(e.target.value) || 0,
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="yearly-quota" required>
                    Yearly Leave Quota (Days)
                  </Label>
                  <Input
                    id="yearly-quota"
                    type="number"
                    min={0}
                    max={365}
                    value={settings.yearlyLeaveQuota}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        yearlyLeaveQuota: parseInt(e.target.value) || 0,
                      })
                    }
                    required
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Card 3: Default Period Timings */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Default Period Timings</CardTitle>
                <CardDescription>
                  Defaults used for new timetable slots. Individual slots can use custom times in the timetable.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <a href="/timetable">Manage Timetable Matrix</a>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-3 text-center">
              {DEFAULT_PERIODS.slice(0, 4).map((period) => (
                <div key={period.period} className="p-3 rounded-lg border border-border bg-slate-50/50">
                  <div className="text-xs font-bold text-foreground">{period.label}</div>
                  <div className="text-[11px] text-secondary mt-1">
                    {period.startTime} – {period.endTime}
                  </div>
                </div>
              ))}
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/60">
                <div className="text-xs font-bold text-amber-800">Recess</div>
                <div className="text-[11px] text-amber-700 mt-1">
                  {DEFAULT_PERIODS[3]?.endTime} – {DEFAULT_PERIODS[4]?.startTime}
                </div>
              </div>
              {DEFAULT_PERIODS.slice(4).map((period) => (
                <div key={period.period} className="p-3 rounded-lg border border-border bg-slate-50/50">
                  <div className="text-xs font-bold text-foreground">{period.label}</div>
                  <div className="text-[11px] text-secondary mt-1">
                    {period.startTime} – {period.endTime}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Sticky Form Actions */}
        <StickyFormActions
          isSubmitting={saving}
          saveLabel="Save School Settings"
          hasChanges={hasChanges}
        />
      </form>
    </div>
  )
}
