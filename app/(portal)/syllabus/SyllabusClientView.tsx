'use client'

import React, { useState, useEffect, useCallback } from 'react'
import type { Role } from '@prisma/client'
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Layers,
  TrendingUp,
  BarChart3,
  Trash2,
} from 'lucide-react'
import {
  PageHeader,
  Card,
  KpiCard,
  Button,
  Input,
  Select,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from '@/components/ui'

interface SyllabusTopicItem {
  id: number
  classId: number
  sectionId: number
  subjectId: number
  staffId: number
  academicYear: string
  topicName: string
  status: 'NotStarted' | 'InProgress' | 'Completed'
  completedAt: string | null
  createdAt: string
  class: { id: number; name: string }
  section: { id: number; name: string }
  subject: { id: number; name: string }
}

interface SyllabusOverviewItem {
  id: number
  classId: number
  className: string
  sectionId: number
  sectionName: string
  subjectId: number
  subjectName: string
  teacherName: string
  staffId: number
  totalTopics: number
  completedTopics: number
  inProgressTopics: number
  coveragePercent: number
}

interface ClassOption {
  id: number
  name: string
  sections: { id: number; name: string }[]
  subjects: { id: number; name: string }[]
}

export default function SyllabusClientView({ role }: { role: Role }) {
  const isAdminOrHeadmaster = role === 'admin' || role === 'headmaster'

  const [activeTab, setActiveTab] = useState<'overview' | 'topics'>(
    isAdminOrHeadmaster ? 'overview' : 'topics'
  )

  // Classes & Structure
  const [classes, setClasses] = useState<ClassOption[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>('')
  const [selectedSectionId, setSelectedSectionId] = useState<string>('')
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('')

  // Overview Data
  const [overviewList, setOverviewList] = useState<SyllabusOverviewItem[]>([])
  const [overviewStats, setOverviewStats] = useState({
    totalCourses: 0,
    totalTopics: 0,
    completedTopics: 0,
    overallPercent: 0,
  })
  const [loadingOverview, setLoadingOverview] = useState(false)

  // Topics Data
  const [topics, setTopics] = useState<SyllabusTopicItem[]>([])
  const [topicStats, setTopicStats] = useState({
    total: 0,
    completed: 0,
    inProgress: 0,
    notStarted: 0,
    coveragePercent: 0,
  })
  const [loadingTopics, setLoadingTopics] = useState(false)

  // Add Topic Modal State
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [newTopicName, setNewTopicName] = useState('')
  const [modalClassId, setModalClassId] = useState('')
  const [modalSectionId, setModalSectionId] = useState('')
  const [modalSubjectId, setModalSubjectId] = useState('')
  const [submittingTopic, setSubmittingTopic] = useState(false)

  // Confirm delete dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean
    title: string
    description: string
    action: () => Promise<void>
  }>({
    open: false,
    title: '',
    description: '',
    action: async () => {},
  })

  // Fetch classes
  useEffect(() => {
    fetch('/api/classes')
      .then((r) => r.json())
      .then((d) => {
        const cls = d.classes || []
        setClasses(cls)
        if (cls.length > 0) {
          setSelectedClassId(String(cls[0].id))
          setModalClassId(String(cls[0].id))
          if (cls[0].sections?.length > 0) {
            setSelectedSectionId(String(cls[0].sections[0].id))
            setModalSectionId(String(cls[0].sections[0].id))
          }
          if (cls[0].subjects?.length > 0) {
            setSelectedSubjectId(String(cls[0].subjects[0].id))
            setModalSubjectId(String(cls[0].subjects[0].id))
          }
        }
      })
      .catch(console.error)
  }, [])

  // Fetch Overview
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true)
    try {
      const res = await fetch('/api/syllabus/overview')
      const data = await res.json()
      setOverviewList(data.overview || [])
      if (data.stats) setOverviewStats(data.stats)
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingOverview(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'overview') {
      fetchOverview()
    }
  }, [fetchOverview, activeTab])

  // Fetch Topics
  const fetchTopics = useCallback(async () => {
    setLoadingTopics(true)
    try {
      const params = new URLSearchParams()
      if (selectedClassId) params.set('classId', selectedClassId)
      if (selectedSectionId) params.set('sectionId', selectedSectionId)
      if (selectedSubjectId) params.set('subjectId', selectedSubjectId)

      const res = await fetch(`/api/syllabus?${params.toString()}`)
      const data = await res.json()
      setTopics(data.topics || [])
      if (data.stats) setTopicStats(data.stats)
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingTopics(false)
    }
  }, [selectedClassId, selectedSectionId, selectedSubjectId])

  useEffect(() => {
    if (activeTab === 'topics') {
      fetchTopics()
    }
  }, [fetchTopics, activeTab])

  // Update Status of a Topic
  const handleUpdateStatus = async (
    topicId: number,
    newStatus: 'NotStarted' | 'InProgress' | 'Completed'
  ) => {
    try {
      const res = await fetch(`/api/syllabus/${topicId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) throw new Error('Failed to update status')
      await fetchTopics()
      if (activeTab === 'overview') await fetchOverview()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Error updating status')
    }
  }

  // Create New Topic
  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTopicName.trim()) return
    setSubmittingTopic(true)
    try {
      const res = await fetch('/api/syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: parseInt(modalClassId || selectedClassId, 10),
          sectionId: parseInt(modalSectionId || selectedSectionId, 10),
          subjectId: parseInt(modalSubjectId || selectedSubjectId, 10),
          topicName: newTopicName,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create topic')
      setAddModalOpen(false)
      setNewTopicName('')
      await fetchTopics()
      if (activeTab === 'overview') await fetchOverview()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : 'Error adding topic')
    } finally {
      setSubmittingTopic(false)
    }
  }

  // Delete Topic
  const handleDeleteTopic = (topicId: number, name: string) => {
    setConfirmDialog({
      open: true,
      title: 'Delete Syllabus Topic',
      description: `Are you sure you want to delete topic "${name}"? This action cannot be undone.`,
      action: async () => {
        try {
          const res = await fetch(`/api/syllabus/${topicId}`, {
            method: 'DELETE',
          })
          if (!res.ok) throw new Error('Failed to delete topic')
          await fetchTopics()
        } catch (err) {
          alert(err instanceof Error && err.message ? err.message : 'Error deleting topic')
        }
      },
    })
  }

  const currentClassObj = classes.find((c) => c.id === parseInt(selectedClassId, 10))

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Syllabus & Curriculum Coverage"
        description="Course learning plans, chapter completion tracking, and teacher pacing metrics"
        breadcrumbs="Dashboard / Academics / Syllabus Coverage"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (activeTab === 'overview') fetchOverview()
                else fetchTopics()
              }}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => setAddModalOpen(true)}
              className="gap-2 bg-primary text-white"
            >
              <Plus className="h-4 w-4" />
              Add Curriculum Chapter
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex border-b border-border/80 gap-6">
        {isAdminOrHeadmaster && (
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'overview'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Curriculum Matrix Overview
          </button>
        )}
        <button
          onClick={() => setActiveTab('topics')}
          className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
            activeTab === 'topics'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Chapter Tracker & Pacing
        </button>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          TAB 1: CURRICULUM MATRIX OVERVIEW
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              title="Assigned Courses"
              value={overviewStats.totalCourses.toLocaleString()}
              icon={BookOpen}
              accent="indigo"
              subtitle="Class & subject sections"
            />
            <KpiCard
              title="Total Topics"
              value={overviewStats.totalTopics.toLocaleString()}
              icon={Layers}
              accent="sky"
              subtitle="Defined learning chapters"
            />
            <KpiCard
              title="Completed Topics"
              value={overviewStats.completedTopics.toLocaleString()}
              icon={CheckCircle2}
              accent="emerald"
              subtitle="Taught & verified"
            />
            <KpiCard
              title="Overall Coverage"
              value={`${overviewStats.overallPercent}%`}
              icon={TrendingUp}
              accent="amber"
              subtitle="Institution average pacing"
            />
          </div>

          {/* Overview Matrix Table */}
          <Card className="overflow-hidden border-border/80 shadow-sm">
            <div className="border-b border-border/70 bg-muted/20 px-6 py-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Class-wise Course Coverage Matrix
              </h3>
              <span className="text-xs text-muted-foreground">
                Academic Session 2026-27
              </span>
            </div>

            {loadingOverview ? (
              <div className="p-8 space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : overviewList.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No course assignments found"
                description="Assign teachers to subjects and define class chapters to see the curriculum coverage progress."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                      <th className="px-6 py-3">Class & Section</th>
                      <th className="px-6 py-3">Subject</th>
                      <th className="px-6 py-3">Assigned Faculty</th>
                      <th className="px-6 py-3 text-center">Chapters Status</th>
                      <th className="px-6 py-3 text-center w-48">Coverage Progress</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {overviewList.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/10 transition-colors">
                        <td className="px-6 py-3.5 font-medium text-foreground">
                          Class {item.className} - {item.sectionName}
                        </td>
                        <td className="px-6 py-3.5 font-semibold text-primary">
                          {item.subjectName}
                        </td>
                        <td className="px-6 py-3.5 text-muted-foreground">
                          {item.teacherName}
                        </td>
                        <td className="px-6 py-3.5 text-center text-xs tabular-nums text-foreground">
                          <span className="text-emerald-700 font-bold">{item.completedTopics}</span>
                          {' / '}
                          <span>{item.totalTopics}</span>
                          {item.inProgressTopics > 0 && (
                            <span className="text-amber-600 text-[11px] ml-1.5">
                              ({item.inProgressTopics} in progress)
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3.5">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                              <span>{item.coveragePercent}%</span>
                              <span className="text-muted-foreground font-normal text-[11px]">
                                {item.coveragePercent >= 100
                                  ? 'Completed'
                                  : item.coveragePercent >= 50
                                  ? 'On Track'
                                  : 'In Progress'}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className={`h-full transition-all duration-500 rounded-full ${
                                  item.coveragePercent >= 80
                                    ? 'bg-emerald-600'
                                    : item.coveragePercent >= 50
                                    ? 'bg-sky-600'
                                    : 'bg-amber-500'
                                }`}
                                style={{ width: `${Math.min(100, item.coveragePercent)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-primary"
                            onClick={() => {
                              setSelectedClassId(String(item.classId))
                              setSelectedSectionId(String(item.sectionId))
                              setSelectedSubjectId(String(item.subjectId))
                              setActiveTab('topics')
                            }}
                          >
                            View Chapters
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 2: CHAPTER TRACKER & PACING
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'topics' && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <Card className="p-4 bg-card/60 backdrop-blur-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Class
                </label>
                <Select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="h-9"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Class {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Section
                </label>
                <Select
                  value={selectedSectionId}
                  onChange={(e) => setSelectedSectionId(e.target.value)}
                  className="h-9"
                >
                  {currentClassObj?.sections?.map((s) => (
                    <option key={s.id} value={s.id}>
                      Section {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Subject
                </label>
                <Select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="h-9"
                >
                  <option value="">All Subjects</option>
                  {currentClassObj?.subjects?.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </Card>

          {/* Course Summary Card */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              title="Course Topics"
              value={topicStats.total.toLocaleString()}
              icon={BookOpen}
              accent="indigo"
              subtitle="Chapters in curriculum"
            />
            <KpiCard
              title="Completed"
              value={topicStats.completed.toLocaleString()}
              icon={CheckCircle2}
              accent="emerald"
              subtitle="Taught to students"
            />
            <KpiCard
              title="In Progress"
              value={topicStats.inProgress.toLocaleString()}
              icon={Clock}
              accent="amber"
              subtitle="Currently teaching"
            />
            <KpiCard
              title="Coverage"
              value={`${topicStats.coveragePercent}%`}
              icon={TrendingUp}
              accent="sky"
              subtitle="Syllabus completed"
            />
          </div>

          {/* Topics List Card */}
          <Card className="overflow-hidden border-border/80 shadow-sm">
            <div className="border-b border-border/70 bg-muted/20 px-6 py-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Curriculum Chapter Pacing Roster
                </h3>
                <p className="text-xs text-muted-foreground">
                  Click on status pills to update learning progress
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setAddModalOpen(true)}
                className="gap-1.5 bg-primary text-white text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Chapter
              </Button>
            </div>

            {loadingTopics ? (
              <div className="p-8 space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : topics.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No chapters listed for this course"
                description="Add learning topics and chapters using the button above to begin tracking syllabus coverage."
                action={
                  <Button onClick={() => setAddModalOpen(true)} size="sm">
                    Add First Chapter
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                      <th className="px-6 py-3 w-12">#</th>
                      <th className="px-6 py-3">Chapter / Topic Title</th>
                      <th className="px-6 py-3">Course</th>
                      <th className="px-6 py-3 text-center">Status Toggle</th>
                      <th className="px-6 py-3 text-center">Completion Date</th>
                      {isAdminOrHeadmaster && (
                        <th className="px-6 py-3 text-right w-16">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {topics.map((t, idx) => (
                      <tr key={t.id} className="hover:bg-muted/10 transition-colors">
                        <td className="px-6 py-3.5 font-mono text-muted-foreground text-xs">
                          {idx + 1}
                        </td>
                        <td className="px-6 py-3.5 font-medium text-foreground">
                          {t.topicName}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-muted-foreground">
                          Class {t.class.name}-{t.section.name} ·{' '}
                          <span className="font-semibold text-foreground">{t.subject.name}</span>
                        </td>
                        <td className="px-6 py-3.5 text-center">
                          <div className="inline-flex rounded-lg border border-border/80 p-0.5 bg-muted/40 text-xs">
                            <button
                              onClick={() => handleUpdateStatus(t.id, 'NotStarted')}
                              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                                t.status === 'NotStarted'
                                  ? 'bg-card text-foreground shadow-2xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              Pending
                            </button>
                            <button
                              onClick={() => handleUpdateStatus(t.id, 'InProgress')}
                              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                                t.status === 'InProgress'
                                  ? 'bg-amber-100 text-amber-900 shadow-2xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              In Progress
                            </button>
                            <button
                              onClick={() => handleUpdateStatus(t.id, 'Completed')}
                              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                                t.status === 'Completed'
                                  ? 'bg-emerald-100 text-emerald-900 shadow-2xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              Completed
                            </button>
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-center text-xs text-muted-foreground">
                          {t.completedAt ? (
                            <span className="text-emerald-700 font-medium">
                              {new Date(t.completedAt).toLocaleDateString()}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        {isAdminOrHeadmaster && (
                          <td className="px-6 py-3.5 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700"
                              onClick={() => handleDeleteTopic(t.id, t.topicName)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Add Topic Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Add Curriculum Chapter
                </h3>
                <p className="text-xs text-muted-foreground">
                  Define chapter title for syllabus tracking
                </p>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTopic} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Chapter / Topic Name
                </label>
                <Input
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder="e.g. Chapter 4: Linear Equations"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Class
                  </label>
                  <Select
                    value={modalClassId}
                    onChange={(e) => {
                      setModalClassId(e.target.value)
                      const c = classes.find((cl) => cl.id === parseInt(e.target.value, 10))
                      if (c?.sections?.length) setModalSectionId(String(c.sections[0].id))
                      if (c?.subjects?.length) setModalSubjectId(String(c.subjects[0].id))
                    }}
                    required
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Section
                  </label>
                  <Select
                    value={modalSectionId}
                    onChange={(e) => setModalSectionId(e.target.value)}
                    required
                  >
                    {classes
                      .find((c) => c.id === parseInt(modalClassId, 10))
                      ?.sections?.map((s) => (
                        <option key={s.id} value={s.id}>
                          Section {s.name}
                        </option>
                      ))}
                  </Select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Subject
                </label>
                <Select
                  value={modalSubjectId}
                  onChange={(e) => setModalSubjectId(e.target.value)}
                  required
                >
                  {classes
                    .find((c) => c.id === parseInt(modalClassId, 10))
                    ?.subjects?.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                </Select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={submittingTopic}
                  className="bg-primary text-white"
                >
                  Save Chapter
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        onConfirm={async () => {
          await confirmDialog.action()
          setConfirmDialog((prev) => ({ ...prev, open: false }))
        }}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  )
}

