'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  DollarSign,
  Calendar,
  CreditCard,
  FileText,
  Printer,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  X,
  TrendingUp,
  BarChart2,
  Users,
  ShieldCheck,
  ShieldAlert,
  Sliders,
  Layers,
  Building2,
  BookOpen,
  Info,
  Check,
  Lock,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import {
  PageHeader,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Select,
  Badge,
  Skeleton,
  EmptyState,
  KpiCard,
  Input,
  Textarea,
} from '@/components/ui'

type Role = 'admin' | 'headmaster' | 'accountant' | 'teacher' | 'parent' | 'student' | 'attendanceMarker'

interface SessionUser {
  id: string
  name?: string
  username?: string
  role: Role
  staffId?: number | null
  familyId?: number | null
  studentId?: number | null
}

interface FeeRecordItem {
  id: number
  studentId: number
  familyId: number
  classId: number
  academicYear: string
  month: number
  monthlyFee: number
  fine: number
  discount: number
  previousDues: number
  paid: number
  totalDue: number
  balance: number
  status: 'Paid' | 'Partial' | 'Unpaid' | 'Overdue'
  adjustmentReason?: string | null
  adjustedBy?: number | null
  adjustedAt?: string | null
  student: {
    id: number
    name: string
    rollNumber: string
    studentCode: string
    class: { name: string }
    section: { name: string }
  }
  family: {
    id: number
    familyCode: string
    parentName: string
    whatsAppNumber?: string | null
  }
}

interface FeeStructureItem {
  classId: number
  className: string
  classGroup: string
  monthlyFee: number
  admissionFee: number
  examFee: number
  labFee: number
  sportsFee: number
  lateFine: number
  totalCompositeMonthly: number
  feeStructureId: number | null
  academicYear: string
}

interface FeeSummary {
  totalBilled: number
  totalCollected: number
  totalOutstanding: number
  defaultersCount: number
  collectionRate: number
}

interface MonthlyTrendItem {
  month: string
  monthNum: number
  Billed: number
  Collected: number
  Outstanding: number
}

interface PaymentItem {
  id: number
  familyId: number
  amount: number
  paymentDate: string
  paymentMode: string
  receiptNumber: string
  notes?: string | null
  reversedAt?: string | null
  reversalReason?: string | null
  createdAt: string
  family: {
    id: number
    familyCode: string
    parentName: string
    whatsAppNumber?: string | null
  }
  paymentAllocations: {
    id: number
    amount: number
    student: { name: string; rollNumber: string }
    studentFeeRecord: { month: number; academicYear: string }
  }[]
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const CLASS_GROUP_PRESETS = [
  'Primary Wing (Prep - 5th)',
  'Middle Wing (6th - 8th)',
  'Secondary Matric (Science)',
  'Secondary Matric (General / Arts)',
  'General Academic',
]

const QUICK_REASONS = [
  'HM Discretionary Merit Scholarship',
  'Orphan / Need-based Full Concession',
  'Late Fine Waived (Medical / Emergency)',
  'Staff Child Sibling Benefit',
  'Family Hardship 50% Concession',
  'Administrative Correction',
]

export default function FeesManagementPage() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loadingUser, setLoadingUser] = useState(true)

  // Navigation Tab
  const [activeTab, setActiveTab] = useState<'ledger' | 'structure' | 'payments' | 'analytics'>('ledger')

  // Filters
  const currentMonthIdx = new Date().getMonth() + 1
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthIdx)
  const [selectedYear, setSelectedYear] = useState<string>('2026-27')
  const [selectedClassId, setSelectedClassId] = useState<string>('all')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // Data
  const [records, setRecords] = useState<FeeRecordItem[]>([])
  const [summary, setSummary] = useState<FeeSummary | null>(null)
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyTrendItem[]>([])
  const [loading, setLoading] = useState(true)

  // Fee Structures Data
  const [feeStructures, setFeeStructures] = useState<FeeStructureItem[]>([])
  const [loadingStructures, setLoadingStructures] = useState(false)

  // Payments List
  const [payments, setPayments] = useState<PaymentItem[]>([])
  const [loadingPayments, setLoadingPayments] = useState(false)

  // Classes list for dropdown
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([])

  // Modal 1: HM/Admin Fee Adjustment (NO INLINE EDITING)
  const [adjustModalOpen, setAdjustModalOpen] = useState(false)
  const [recordToAdjust, setRecordToAdjust] = useState<FeeRecordItem | null>(null)
  const [adjMonthlyFee, setAdjMonthlyFee] = useState<string>('')
  const [adjDiscount, setAdjDiscount] = useState<string>('')
  const [adjFine, setAdjFine] = useState<string>('')
  const [adjReason, setAdjReason] = useState<string>('')
  const [submittingAdjustment, setSubmittingAdjustment] = useState(false)

  // Modal 2: Receive Payment (Accountant, HM, Admin)
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [payFamilyId, setPayFamilyId] = useState<number | ''>('')
  const [payAmount, setPayAmount] = useState<string>('')
  const [payMode, setPayMode] = useState<string>('Cash')
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [payNotes, setPayNotes] = useState<string>('')
  const [submittingPayment, setSubmittingPayment] = useState(false)

  // Modal 3: Generate Monthly Fee Roster
  const [genModalOpen, setGenModalOpen] = useState(false)
  const [genMonth, setGenMonth] = useState<number>(currentMonthIdx)
  const [generatingRoster, setGeneratingRoster] = useState(false)

  // Modal 4: Configure Class Fee Structure & Heads (HM & Admin ONLY)
  const [structureModalOpen, setStructureModalOpen] = useState(false)
  const [structClassId, setStructClassId] = useState<number | ''>('')
  const [structClassGroup, setStructClassGroup] = useState<string>(CLASS_GROUP_PRESETS[0])
  const [structMonthlyFee, setStructMonthlyFee] = useState<string>('1500')
  const [structAdmissionFee, setStructAdmissionFee] = useState<string>('0')
  const [structExamFee, setStructExamFee] = useState<string>('0')
  const [structLabFee, setStructLabFee] = useState<string>('0')
  const [structSportsFee, setStructSportsFee] = useState<string>('0')
  const [structLateFine, setStructLateFine] = useState<string>('100')
  const [applyToGroup, setApplyToGroup] = useState<boolean>(false)
  const [submittingStructure, setSubmittingStructure] = useState(false)

  // Modal 5: Reverse Payment
  const [reverseModalOpen, setReverseModalOpen] = useState(false)
  const [paymentToReverse, setPaymentToReverse] = useState<PaymentItem | null>(null)
  const [reversalReason, setReversalReason] = useState<string>('')
  const [submittingReversal, setSubmittingReversal] = useState(false)

  // Permissions
  const canAdjustFees = user?.role === 'admin' || user?.role === 'headmaster'
  const canConfigureStructure = user?.role === 'admin' || user?.role === 'headmaster'
  const canGenerateRoster = user?.role === 'admin' || user?.role === 'headmaster' || user?.role === 'accountant'
  const canReceivePayments = user?.role === 'admin' || user?.role === 'accountant'
  const canReversePayments = canReceivePayments
  const isAccountant = user?.role === 'accountant'

  // 1. Load User Session and active school year
  useEffect(() => {
    Promise.all([
      fetch('/api/auth/session').then((r) => r.json()),
      fetch('/api/settings')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([session, settings]) => {
        if (session?.user) setUser(session.user)
        if (settings?.academicYear) setSelectedYear(settings.academicYear)
      })
      .catch((err) => {
        console.error(err)
      })
      .finally(() => {
        setLoadingUser(false)
      })
  }, [])

  // 2. Load Classes
  useEffect(() => {
    fetch('/api/classes')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) setClasses(d)
        else if (Array.isArray(d?.classes)) setClasses(d.classes)
      })
      .catch(console.error)
  }, [])

  // 3. Fetch Fee Ledger Records
  const fetchFeeData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `/api/fees?month=${selectedMonth}&academicYear=${selectedYear}&`
      if (selectedClassId !== 'all') url += `classId=${selectedClassId}&`
      if (selectedStatus !== 'all') url += `status=${selectedStatus}&`
      if (searchQuery.trim()) url += `search=${encodeURIComponent(searchQuery.trim())}&`

      const res = await fetch(url)
      const data = await res.json()
      if (res.ok) {
        setRecords(data.records || [])
        setSummary(data.summary || null)
        setMonthlyTrend(data.monthlyTrend || [])
      } else {
        toast.error(data.error || 'Failed to load fee records')
      }
    } catch {
      toast.error('Network error loading fees')
    } finally {
      setLoading(false)
    }
  }, [selectedMonth, selectedYear, selectedClassId, selectedStatus, searchQuery])

  useEffect(() => {
    if (!loadingUser) {
      fetchFeeData()
    }
  }, [loadingUser, fetchFeeData])

  // 4. Fetch Fee Structures
  const fetchStructures = useCallback(async () => {
    setLoadingStructures(true)
    try {
      const res = await fetch(`/api/fees/structure?academicYear=${selectedYear}`)
      const data = await res.json()
      if (res.ok) {
        setFeeStructures(data.feeStructures || [])
      } else {
        toast.error(data.error || 'Failed to load fee structures')
      }
    } catch {
      toast.error('Network error loading fee structures')
    } finally {
      setLoadingStructures(false)
    }
  }, [selectedYear])

  useEffect(() => {
    if (activeTab === 'structure') {
      fetchStructures()
    }
  }, [activeTab, fetchStructures])

  // 5. Fetch Payments
  const fetchPayments = useCallback(async () => {
    setLoadingPayments(true)
    try {
      const res = await fetch('/api/fees/payments')
      const data = await res.json()
      if (res.ok) {
        setPayments(data.payments || [])
      } else {
        toast.error(data.error || 'Failed to load payments')
      }
    } catch {
      toast.error('Network error loading payments')
    } finally {
      setLoadingPayments(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'payments') {
      fetchPayments()
    }
  }, [activeTab, fetchPayments])

  // Open Fee Adjustment Modal (Headmaster / Admin)
  const openAdjustModal = (record: FeeRecordItem) => {
    if (!canAdjustFees) {
      toast.error('Access restricted. Fee adjustments require Headmaster or System Administrator approval.')
      return
    }
    setRecordToAdjust(record)
    setAdjMonthlyFee(String(record.monthlyFee))
    setAdjDiscount(String(record.discount))
    setAdjFine(String(record.fine))
    setAdjReason(record.adjustmentReason || '')
    setAdjustModalOpen(true)
  }

  // Handle Fee Adjustment Submit
  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!recordToAdjust) return

    if (!adjReason.trim()) {
      toast.error('Mandatory justification / reason is required for Headmaster fee adjustment.')
      return
    }

    const mFee = parseFloat(adjMonthlyFee)
    const disc = parseFloat(adjDiscount || '0')
    const fine = parseFloat(adjFine || '0')

    if (isNaN(mFee) || mFee < 0 || isNaN(disc) || disc < 0 || isNaN(fine) || fine < 0) {
      toast.error('Please enter valid non-negative figures.')
      return
    }

    setSubmittingAdjustment(true)
    try {
      const res = await fetch('/api/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'adjust_fee',
          id: recordToAdjust.id,
          monthlyFee: mFee,
          discount: disc,
          fine: fine,
          reason: adjReason.trim(),
        }),
      })

      const data = await res.json()
      if (res.ok && data.record) {
        toast.success('Fee record authorized & adjusted successfully!')
        setRecords((prev) =>
          prev.map((r) => (r.id === recordToAdjust.id ? { ...r, ...data.record } : r))
        )
        setAdjustModalOpen(false)
        setRecordToAdjust(null)
        fetchFeeData()
      } else {
        toast.error(data.error || 'Failed to adjust fee record')
      }
    } catch {
      toast.error('Network error saving fee adjustment')
    } finally {
      setSubmittingAdjustment(false)
    }
  }

  // Open Configure Structure Modal
  const openConfigureStructureModal = (fs?: FeeStructureItem) => {
    if (!canConfigureStructure) {
      toast.error('Only Headmaster or System Administrator can modify fee structures.')
      return
    }
    if (fs) {
      setStructClassId(fs.classId)
      setStructClassGroup(fs.classGroup || CLASS_GROUP_PRESETS[0])
      setStructMonthlyFee(String(fs.monthlyFee))
      setStructAdmissionFee(String(fs.admissionFee))
      setStructExamFee(String(fs.examFee))
      setStructLabFee(String(fs.labFee))
      setStructSportsFee(String(fs.sportsFee))
      setStructLateFine(String(fs.lateFine))
    } else {
      if (classes.length > 0) setStructClassId(classes[0].id)
      setStructClassGroup(CLASS_GROUP_PRESETS[0])
      setStructMonthlyFee('1500')
      setStructAdmissionFee('0')
      setStructExamFee('0')
      setStructLabFee('0')
      setStructSportsFee('0')
      setStructLateFine('100')
    }
    setApplyToGroup(false)
    setStructureModalOpen(true)
  }

  // Handle Save Fee Structure
  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!structClassId) {
      toast.error('Please select an academic class')
      return
    }

    const mFee = parseFloat(structMonthlyFee)
    const adm = parseFloat(structAdmissionFee || '0')
    const exm = parseFloat(structExamFee || '0')
    const lab = parseFloat(structLabFee || '0')
    const sports = parseFloat(structSportsFee || '0')
    const fine = parseFloat(structLateFine || '100')

    if (isNaN(mFee) || mFee < 0) {
      toast.error('Base monthly tuition fee must be a valid number')
      return
    }

    let targetIds: number[] = [Number(structClassId)]
    if (applyToGroup) {
      // Find all classes in this group
      const groupClasses = feeStructures.filter((s) => s.classGroup === structClassGroup).map((s) => s.classId)
      if (groupClasses.length > 0) {
        targetIds = groupClasses
      }
    }

    setSubmittingStructure(true)
    try {
      const res = await fetch('/api/fees/structure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classIds: targetIds,
          classGroup: structClassGroup,
          monthlyFee: mFee,
          admissionFee: adm,
          examFee: exm,
          labFee: lab,
          sportsFee: sports,
          lateFine: fine,
          academicYear: selectedYear,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(data.message || 'Fee structure updated successfully!')
        setStructureModalOpen(false)
        fetchStructures()
      } else {
        toast.error(data.error || 'Failed to save fee structure')
      }
    } catch {
      toast.error('Network error saving fee structure')
    } finally {
      setSubmittingStructure(false)
    }
  }

  // Handle Generate Roster
  const handleGenerateRoster = async () => {
    setGeneratingRoster(true)
    try {
      const res = await fetch('/api/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          month: genMonth,
          academicYear: selectedYear,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(data.message || 'Monthly fee roster generated!')
        setGenModalOpen(false)
        setSelectedMonth(genMonth)
        fetchFeeData()
      } else {
        toast.error(data.error || 'Failed to generate roster')
      }
    } catch {
      toast.error('Network error generating fee roster')
    } finally {
      setGeneratingRoster(false)
    }
  }

  // Handle Receive Payment Submit
  const handleReceivePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payFamilyId || !payAmount || parseFloat(payAmount) <= 0) {
      toast.error('Please specify valid Family and Payment Amount')
      return
    }

    setSubmittingPayment(true)
    try {
      const res = await fetch('/api/fees/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId: payFamilyId,
          amount: payAmount,
          paymentMode: payMode,
          paymentDate: payDate,
          notes: payNotes,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(`Payment recorded! Official Receipt #${data.receiptNumber}`)
        setPayModalOpen(false)
        setPayAmount('')
        setPayNotes('')
        fetchFeeData()

        if (data.payment?.id) {
          window.open(`/api/fees/payments/${data.payment.id}/pdf`, '_blank')
        }
      } else {
        toast.error(data.error || 'Failed to record payment')
      }
    } catch {
      toast.error('Network error recording payment')
    } finally {
      setSubmittingPayment(false)
    }
  }

  // Handle Reverse Payment Submit
  const handleReversePayment = async () => {
    if (!paymentToReverse) return
    if (!reversalReason.trim()) {
      toast.error('Reversal reason is required')
      return
    }

    setSubmittingReversal(true)
    try {
      const res = await fetch(`/api/fees/payments/${paymentToReverse.id}/reverse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reversalReason }),
      })

      const data = await res.json()
      if (res.ok) {
        toast.success('Payment reversed successfully! Balances updated.')
        setReverseModalOpen(false)
        setPaymentToReverse(null)
        setReversalReason('')
        fetchPayments()
        fetchFeeData()
      } else {
        toast.error(data.error || 'Failed to reverse payment')
      }
    } catch {
      toast.error('Network error reversing payment')
    } finally {
      setSubmittingReversal(false)
    }
  }

  // Unique families list for payment modal
  const uniqueFamilies = useMemo(() => {
    const map = new Map<number, { id: number; name: string; code: string; unpaidTotal: number }>()
    records.forEach((r) => {
      const existing = map.get(r.family.id)
      const balance = r.balance
      if (existing) {
        existing.unpaidTotal += balance
      } else {
        map.set(r.family.id, {
          id: r.family.id,
          name: r.family.parentName,
          code: r.family.familyCode,
          unpaidTotal: balance,
        })
      }
    })
    return Array.from(map.values())
  }, [records])

  // Pinned Grid Totals
  const gridTotals = useMemo(() => {
    let fee = 0
    let disc = 0
    let fine = 0
    let dues = 0
    let totalDue = 0
    let paid = 0
    let balance = 0

    records.forEach((r) => {
      fee += r.monthlyFee
      disc += r.discount
      fine += r.fine
      dues += r.previousDues
      totalDue += r.totalDue
      paid += r.paid
      balance += r.balance
    })

    return { fee, disc, fine, dues, totalDue, paid, balance }
  }, [records])

  // Live Recomputed Preview in Adjustment Modal
  const livePreview = useMemo(() => {
    if (!recordToAdjust) return { totalDue: 0, balance: 0, status: 'Unpaid' }
    const mFee = parseFloat(adjMonthlyFee) || 0
    const disc = parseFloat(adjDiscount) || 0
    const fine = parseFloat(adjFine) || 0
    const pDues = recordToAdjust.previousDues || 0
    const paid = recordToAdjust.paid || 0

    const totalDue = Math.max(0, mFee + fine + pDues - disc)
    const balance = Math.max(0, totalDue - paid)
    let status = 'Unpaid'
    if (balance === 0 && totalDue > 0) status = 'Paid'
    else if (paid > 0 && balance > 0) status = 'Partial'
    else if (balance > 0) status = 'Unpaid'

    return { totalDue, balance, status }
  }, [recordToAdjust, adjMonthlyFee, adjDiscount, adjFine])

  // Live Composite Monthly Fee in Structure Modal
  const liveCompositeTotal = useMemo(() => {
    const tuition = parseFloat(structMonthlyFee) || 0
    const lab = parseFloat(structLabFee) || 0
    const sports = parseFloat(structSportsFee) || 0
    return tuition + lab + sports
  }, [structMonthlyFee, structLabFee, structSportsFee])

  // Grouped Structures by Wing
  const groupedStructures = useMemo(() => {
    const groups: { [key: string]: FeeStructureItem[] } = {}
    feeStructures.forEach((fs) => {
      const g = fs.classGroup || 'General Academic'
      if (!groups[g]) groups[g] = []
      groups[g].push(fs)
    })
    return groups
  }, [feeStructures])

  const getStatusChip = (status: string) => {
    if (status === 'Paid') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <Check className="w-3.5 h-3.5 text-emerald-700" />
          Paid
        </span>
      )
    }
    if (status === 'Partial') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
          Partial
        </span>
      )
    }
    if (status === 'Overdue') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
          Overdue
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">
        Unpaid
      </span>
    )
  }

  if (loadingUser) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageHeader
        title="Institutional Fee Management & Accounting"
        description="ERP-grade fee configuration by class wings, audited HM concession adjustments, receipt generation, and 3-copy bank challans"
        icon={DollarSign}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {canConfigureStructure && (
              <Button
                variant="outline"
                onClick={() => {
                  setActiveTab('structure')
                  openConfigureStructureModal()
                }}
                className="h-11 px-4 gap-2 shadow-xs font-semibold"
              >
                <Sliders className="w-4 h-4 text-primary" />
                <span>Configure Fee Heads</span>
              </Button>
            )}

            {canGenerateRoster && (
              <Button
                variant="outline"
                onClick={() => setGenModalOpen(true)}
                className="h-11 px-4 gap-2 shadow-xs font-semibold"
              >
                <RefreshCw className="w-4 h-4 text-secondary" />
                <span>Generate Monthly Roster</span>
              </Button>
            )}

            {canReceivePayments && (
              <Button
                variant="primary"
                onClick={() => {
                  if (uniqueFamilies.length > 0) setPayFamilyId(uniqueFamilies[0].id)
                  setPayModalOpen(true)
                }}
                className="h-11 px-5 gap-2 shadow-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700"
              >
                <CreditCard className="w-4 h-4" />
                <span>Receive Payment</span>
              </Button>
            )}
          </div>
        }
      />

      {/* KPI Summary Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Billed"
          value={`PKR ${(summary?.totalBilled ?? 0).toLocaleString()}`}
          subtitle={`Month ${selectedMonth} (${selectedYear})`}
          iconName="dollar"
        />
        <KpiCard
          title="Total Collected"
          value={`PKR ${(summary?.totalCollected ?? 0).toLocaleString()}`}
          subtitle={`${summary?.collectionRate ?? 0}% collection efficiency`}
          iconName="card"
        />
        <KpiCard
          title="Outstanding Balance"
          value={`PKR ${(summary?.totalOutstanding ?? 0).toLocaleString()}`}
          subtitle="Pending receivables from families"
          iconName="clock"
        />
        <KpiCard
          title="Fee Defaulters"
          value={summary?.defaultersCount ?? 0}
          subtitle="Students with overdue dues"
          iconName="absent"
        />
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-200/80 rounded-xl w-fit border border-slate-300">
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'ledger'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>Fee Register & Ledger</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('structure')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'structure'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Fee Configuration & Wings</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'payments'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Payment Receipts & Cash Log</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart2 className="w-4 h-4" />
          <span>Recovery Trends & Analytics</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: FEE REGISTER & LEDGER                              */}
      {/* ========================================================= */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          {/* Filter Bar with Bigger Fields */}
          <Card className="border border-border/80 shadow-xs">
            <CardContent className="p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {/* Billing Month */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Billing Month
                  </label>
                  <Select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="h-11 text-sm font-semibold"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        Month {idx + 1} — {m}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Academic Class */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Academic Class
                  </label>
                  <Select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="h-11 text-sm font-semibold"
                  >
                    <option value="all">All Classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Payment Status Filter */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Payment Status
                  </label>
                  <Select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="h-11 text-sm font-semibold"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Paid">Paid in Full</option>
                    <option value="Partial">Partially Paid</option>
                    <option value="Unpaid">Unpaid</option>
                    <option value="Overdue">Overdue</option>
                  </Select>
                </div>

                {/* Search Bar */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Search Student / Guardian
                  </label>
                  <Input
                    leadingIcon={Search}
                    placeholder="Search by student name, roll #, guardian, family code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-11 text-sm"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Ledger Table */}
          <Card className="overflow-hidden border border-border shadow-xs">
            <CardHeader className="border-b border-border bg-slate-50/70 py-4 px-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base font-bold text-foreground">
                      Fee Register — {MONTH_NAMES[selectedMonth - 1]} ({selectedYear})
                    </CardTitle>
                    {isAccountant && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        <Lock className="w-3 h-3" />
                        Accountant View (Read-Only Amounts)
                      </span>
                    )}
                    {canAdjustFees && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        HM Authorized Adjuster
                      </span>
                    )}
                  </div>
                  <CardDescription className="text-xs text-secondary mt-0.5">
                    Strict audit policy: Modifying tuition, concessions, and fines can only be authorized by Headmaster or System Administrator.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-700 bg-slate-200/80 px-3 py-1.5 rounded-md">
                    {records.length} Student Record{records.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="p-8 space-y-4">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : records.length === 0 ? (
                <div className="py-16">
                  <EmptyState
                    icon={DollarSign}
                    title="No Fee Records for this Month"
                    description="Generate the monthly class charge (tuition, lab and sports), apply sibling discounts, and carry forward outstanding balances."
                    action={
                      canGenerateRoster ? (
                        <Button
                          variant="primary"
                          onClick={() => setGenModalOpen(true)}
                          className="mt-4 h-11 px-5 font-bold"
                        >
                          Generate Fee Roster
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="min-w-[1100px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-border text-slate-800 uppercase tracking-wider text-[11px] font-bold">
                        <th className="p-3.5 font-extrabold">Student Info</th>
                        <th className="p-3.5 font-extrabold">Guardian & Family</th>
                        <th className="p-3.5 font-extrabold text-right">Monthly Charge</th>
                        <th className="p-3.5 font-extrabold text-right">Concession</th>
                        <th className="p-3.5 font-extrabold text-right">Fines</th>
                        <th className="p-3.5 font-extrabold text-right">Prev. Dues</th>
                        <th className="p-3.5 font-extrabold text-right bg-slate-200/60">Total Payable</th>
                        <th className="p-3.5 font-extrabold text-right">Paid</th>
                        <th className="p-3.5 font-extrabold text-right bg-slate-200/60">Balance Due</th>
                        <th className="p-3.5 font-extrabold text-center">Status</th>
                        <th className="p-3.5 font-extrabold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {records.map((r) => {
                        const hasAdjustment = !!r.adjustmentReason

                        return (
                          <tr key={r.id} className="hover:bg-indigo-50/20 transition-colors">
                            {/* Student Info */}
                            <td className="p-3.5">
                              <div className="font-bold text-sm text-foreground">{r.student.name}</div>
                              <div className="text-[11px] text-secondary mt-0.5">
                                Class {r.student.class.name}-{r.student.section.name} • Roll #{r.student.rollNumber}
                              </div>
                              {hasAdjustment && (
                                <div
                                  className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                                  title={`Adjusted: ${r.adjustmentReason}`}
                                >
                                  <ShieldCheck className="w-3 h-3 text-amber-600" />
                                  <span>HM Note: {r.adjustmentReason}</span>
                                </div>
                              )}
                            </td>

                            {/* Guardian & Family */}
                            <td className="p-3.5">
                              <div className="font-semibold text-sm text-foreground">{r.family.parentName}</div>
                              <div className="text-[11px] text-secondary mt-0.5">
                                Code: <span className="font-mono font-bold text-slate-700">{r.family.familyCode}</span>
                                {r.family.whatsAppNumber ? ` • ${r.family.whatsAppNumber}` : ''}
                              </div>
                            </td>

                            {/* Monthly Charge */}
                            <td className="p-3.5 text-right font-mono font-semibold text-sm text-slate-800">
                              PKR {r.monthlyFee.toLocaleString()}
                            </td>

                            {/* Concession / Discount */}
                            <td className="p-3.5 text-right font-mono text-sm">
                              {r.discount > 0 ? (
                                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                                  -PKR {r.discount.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            {/* Fines */}
                            <td className="p-3.5 text-right font-mono text-sm">
                              {r.fine > 0 ? (
                                <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                                  +PKR {r.fine.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            {/* Previous Dues */}
                            <td className="p-3.5 text-right font-mono text-sm">
                              {r.previousDues > 0 ? (
                                <span className="font-bold text-amber-800">
                                  PKR {r.previousDues.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>

                            {/* Total Payable */}
                            <td className="p-3.5 text-right font-mono font-extrabold text-sm text-foreground bg-slate-50">
                              PKR {r.totalDue.toLocaleString()}
                            </td>

                            {/* Paid */}
                            <td className="p-3.5 text-right font-mono font-bold text-sm text-emerald-700">
                              PKR {r.paid.toLocaleString()}
                            </td>

                            {/* Balance Due */}
                            <td
                              className={`p-3.5 text-right font-mono font-extrabold text-sm ${
                                r.balance === 0
                                  ? 'text-emerald-700 bg-emerald-50/50'
                                  : r.paid > 0
                                  ? 'text-amber-800 bg-amber-50/50'
                                  : 'text-rose-800 bg-rose-50/50'
                              }`}
                            >
                              PKR {r.balance.toLocaleString()}
                            </td>

                            {/* Status */}
                            <td className="p-3.5 text-center">{getStatusChip(r.status)}</td>

                            {/* Actions */}
                            <td className="p-3.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {/* HM / Admin Adjust Fee Button */}
                                {canAdjustFees && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openAdjustModal(r)}
                                    className="h-8 px-2.5 gap-1 text-[11px] font-bold text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                                    title="Authorize Fee Adjustment & Concession (HM/Admin Only)"
                                  >
                                    <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                                    <span>Adjust Fee</span>
                                  </Button>
                                )}

                                {/* Receive Payment Button */}
                                {canReceivePayments && r.balance > 0 && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setPayFamilyId(r.familyId)
                                      setPayAmount(String(r.balance))
                                      setPayModalOpen(true)
                                    }}
                                    className="h-8 px-2.5 gap-1 text-[11px] font-bold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                    title="Collect Payment from Family"
                                  >
                                    <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Pay</span>
                                  </Button>
                                )}

                                {/* 3-Copy Bank Challan Button */}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    window.open(
                                      `/api/fees/challan/pdf?familyId=${r.familyId}&month=${r.month}&academicYear=${r.academicYear}`,
                                      '_blank'
                                    )
                                  }
                                  className="h-8 px-2.5 gap-1 text-[11px] font-semibold text-slate-700"
                                  title="Print 3-Copy Bank Challan (Bank, School, Parent copies)"
                                >
                                  <Printer className="w-3.5 h-3.5 text-secondary" />
                                  <span>Challan</span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>

                    {/* Grand Totals */}
                    <tfoot>
                      <tr className="bg-slate-200 font-extrabold border-t-2 border-slate-300 text-slate-900 text-xs">
                        <td colSpan={2} className="p-3.5 font-bold uppercase tracking-wider">
                          GRAND SUMMARY ({records.length} Students)
                        </td>
                        <td className="p-3.5 text-right font-mono">
                          PKR {gridTotals.fee.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono text-emerald-800">
                          -PKR {gridTotals.disc.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono text-rose-800">
                          +PKR {gridTotals.fine.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono">
                          PKR {gridTotals.dues.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono bg-slate-300/70 text-black">
                          PKR {gridTotals.totalDue.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono text-emerald-900">
                          PKR {gridTotals.paid.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono bg-slate-300/70 text-rose-900">
                          PKR {gridTotals.balance.toLocaleString()}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: FEE CONFIGURATION & WINGS                          */}
      {/* ========================================================= */}
      {activeTab === 'structure' && (
        <div className="space-y-6">
          {/* Header Card */}
          <Card className="border border-indigo-200 bg-gradient-to-r from-indigo-50/50 to-white shadow-xs">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-indigo-600" />
                    <h3 className="text-lg font-bold text-slate-900">
                      Standard Fee Structures by Academic Wings & Groups
                    </h3>
                  </div>
                  <p className="text-xs text-secondary mt-1 max-w-2xl">
                    Monthly rosters bill tuition, lab and sports charges. Admission and exam fees are stored separately and are not added to monthly rosters.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  {canConfigureStructure && (
                    <Button
                      variant="primary"
                      onClick={() => openConfigureStructureModal()}
                      className="h-11 px-5 gap-2 font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Configure Class Rates</span>
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Academic Wings Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {CLASS_GROUP_PRESETS.slice(0, 4).map((groupName) => {
              const wingClasses = feeStructures.filter((s) => s.classGroup === groupName)
              const avgFee = wingClasses.length > 0
                ? Math.round(wingClasses.reduce((acc, c) => acc + c.totalCompositeMonthly, 0) / wingClasses.length)
                : 1500

              return (
                <Card key={groupName} className="border border-border/80 shadow-xs hover:border-indigo-300 transition-all">
                  <CardHeader className="pb-2 pt-4 px-5">
                    <Badge variant="outline" className="w-fit text-[11px] font-bold">
                      Academic Wing
                    </Badge>
                    <CardTitle className="text-sm font-bold text-foreground mt-1">
                      {groupName}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-5 pb-5 space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-secondary">Avg. Monthly Charge:</span>
                      <span className="text-base font-extrabold font-mono text-indigo-700">
                        PKR {avgFee.toLocaleString()}/mo
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-secondary">
                      <span>Classes Configured:</span>
                      <span className="font-bold text-foreground">{wingClasses.length} Class(es)</span>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Class-wise Fee Schedule Table */}
          <Card className="overflow-hidden border border-border shadow-xs">
            <CardHeader className="border-b border-border bg-slate-50/70 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Class Fee Schedule Master ({selectedYear})
                </CardTitle>
                <CardDescription className="text-xs text-secondary mt-0.5">
                  Itemized billing rates for monthly tuition, exam, lab, and sports funds
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchStructures}
                className="h-9 px-3 gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-secondary" />
                <span>Refresh Schedule</span>
              </Button>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {loadingStructures ? (
                <div className="p-8 space-y-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : feeStructures.length === 0 ? (
                <div className="py-12">
                  <EmptyState
                    icon={Building2}
                    title="No Fee Structures Defined Yet"
                    description="Configure standard tuition, lab fees, and late fine rules for each academic class."
                    action={
                      canConfigureStructure ? (
                        <Button
                          variant="primary"
                          onClick={() => openConfigureStructureModal()}
                          className="mt-4 h-11 px-5 font-bold"
                        >
                          Configure Fee Rates
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="min-w-[1000px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-border text-slate-800 uppercase tracking-wider text-[11px] font-bold">
                        <th className="p-3.5 font-extrabold">Academic Class</th>
                        <th className="p-3.5 font-extrabold">Wing / Group</th>
                        <th className="p-3.5 font-extrabold text-right">Tuition Fee</th>
                        <th className="p-3.5 font-extrabold text-right">Admission Fee</th>
                        <th className="p-3.5 font-extrabold text-right">Exam Fee</th>
                        <th className="p-3.5 font-extrabold text-right">Lab / Science</th>
                        <th className="p-3.5 font-extrabold text-right">Sports Fund</th>
                        <th className="p-3.5 font-extrabold text-right">Late Fine Rule</th>
                        <th className="p-3.5 font-extrabold text-right bg-slate-200/60">Monthly Charge</th>
                        <th className="p-3.5 font-extrabold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {feeStructures.map((fs) => (
                        <tr key={fs.classId} className="hover:bg-slate-50 transition-colors">
                          <td className="p-3.5 font-bold text-sm text-foreground">
                            Class {fs.className}
                          </td>
                          <td className="p-3.5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                              {fs.classGroup}
                            </span>
                          </td>
                          <td className="p-3.5 text-right font-mono font-bold text-sm text-slate-900">
                            PKR {fs.monthlyFee.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono text-sm text-slate-600">
                            PKR {fs.admissionFee.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono text-sm text-slate-600">
                            PKR {fs.examFee.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono text-sm text-slate-600">
                            PKR {fs.labFee.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono text-sm text-slate-600">
                            PKR {fs.sportsFee.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono text-sm text-rose-700 font-semibold">
                            +PKR {fs.lateFine.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono font-extrabold text-sm text-indigo-700 bg-slate-50">
                            PKR {fs.totalCompositeMonthly.toLocaleString()}/mo
                          </td>
                          <td className="p-3.5 text-right">
                            {canConfigureStructure ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openConfigureStructureModal(fs)}
                                className="h-8 px-3 text-[11px] font-bold text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                              >
                                Edit Rates
                              </Button>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-semibold">Read Only</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: PAYMENT RECEIPTS & CASH LOG                        */}
      {/* ========================================================= */}
      {activeTab === 'payments' && (
        <Card className="overflow-hidden border border-border shadow-xs">
          <CardHeader className="border-b border-border bg-slate-50/70 py-4 px-6 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold text-foreground">
                Official Payments Register & Receipts
              </CardTitle>
              <CardDescription className="text-xs text-secondary mt-0.5">
                Multi-student family allocations, printed receipts, and auditable reversals
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchPayments}
                className="h-9 px-3 gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-secondary" />
                <span>Refresh Log</span>
              </Button>
              {canReceivePayments && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (uniqueFamilies.length > 0) setPayFamilyId(uniqueFamilies[0].id)
                    setPayModalOpen(true)
                  }}
                  className="h-9 px-3.5 gap-1.5 font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Receive Payment</span>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            {loadingPayments ? (
              <div className="p-8 space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : payments.length === 0 ? (
              <div className="py-16">
                <EmptyState
                  icon={CreditCard}
                  title="No Payments Recorded Yet"
                  description="Use the 'Receive Payment' button to record fee receipts for student families."
                />
              </div>
            ) : (
              <div className="min-w-[1000px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-border text-slate-800 uppercase tracking-wider text-[11px] font-bold">
                      <th className="p-3.5 font-extrabold">Receipt #</th>
                      <th className="p-3.5 font-extrabold">Family / Guardian</th>
                      <th className="p-3.5 font-extrabold">Date & Mode</th>
                      <th className="p-3.5 font-extrabold">Student Allocations</th>
                      <th className="p-3.5 font-extrabold text-right">Amount Received</th>
                      <th className="p-3.5 font-extrabold text-center">Status</th>
                      <th className="p-3.5 font-extrabold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {payments.map((p) => {
                      const isReversed = !!p.reversedAt

                      return (
                        <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                          {/* Receipt */}
                          <td className="p-3.5">
                            <div className="font-mono font-bold text-sm text-indigo-700">{p.receiptNumber}</div>
                            <div className="text-[11px] text-secondary mt-0.5">
                              {new Date(p.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </td>

                          {/* Family */}
                          <td className="p-3.5">
                            <div className="font-bold text-sm text-foreground">{p.family.parentName}</div>
                            <div className="text-[11px] text-secondary mt-0.5 font-mono">
                              {p.family.familyCode} {p.family.whatsAppNumber ? `• ${p.family.whatsAppNumber}` : ''}
                            </div>
                          </td>

                          {/* Date & Mode */}
                          <td className="p-3.5">
                            <div className="font-semibold text-sm text-foreground">
                              {new Date(p.paymentDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </div>
                            <div className="text-[11px] text-secondary mt-0.5 font-medium">
                              Mode: <span className="font-semibold text-slate-800">{p.paymentMode}</span>
                            </div>
                          </td>

                          {/* Student Allocations */}
                          <td className="p-3.5">
                            <div className="space-y-1">
                              {p.paymentAllocations.map((a) => (
                                <div key={a.id} className="text-[11px] text-secondary">
                                  • {a.student.name}: <span className="font-mono font-bold text-slate-800">PKR {Number(a.amount).toLocaleString()}</span>
                                </div>
                              ))}
                            </div>
                          </td>

                          {/* Amount */}
                          <td className="p-3.5 text-right font-mono font-extrabold text-base text-foreground">
                            PKR {Number(p.amount).toLocaleString()}
                          </td>

                          {/* Status */}
                          <td className="p-3.5 text-center">
                            {isReversed ? (
                              <Badge variant="danger" title={p.reversalReason || 'Payment Reversed'}>
                                Reversed
                              </Badge>
                            ) : (
                              <Badge variant="success">Confirmed</Badge>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => window.open(`/api/fees/payments/${p.id}/pdf`, '_blank')}
                                className="h-8 px-2.5 gap-1 text-[11px] font-semibold text-slate-700"
                              >
                                <Printer className="w-3.5 h-3.5 text-secondary" />
                                <span>Receipt PDF</span>
                              </Button>

                              {canReversePayments && !isReversed && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setPaymentToReverse(p)
                                    setReversalReason('')
                                    setReverseModalOpen(true)
                                  }}
                                  className="h-8 px-2.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 text-[11px] font-semibold"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Reverse</span>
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
          </CardContent>
        </Card>
      )}

      {/* ========================================================= */}
      {/* TAB 4: RECOVERY TRENDS & ANALYTICS                        */}
      {/* ========================================================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <Card className="border border-border shadow-xs">
            <CardHeader className="border-b border-border bg-slate-50/70 py-4 px-6">
              <CardTitle className="text-base font-bold text-foreground">
                Institutional Fee Collection & Defaulter Trends ({selectedYear})
              </CardTitle>
              <CardDescription className="text-xs text-secondary mt-0.5">
                Comparison of Total Billed Dues vs Actual Cash Collected per academic month
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fontWeight: 600 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `PKR ${v / 1000}k`} />
                    <Tooltip
                      formatter={(val) => [`PKR ${Number(val).toLocaleString()}`, '']}
                      contentStyle={{ borderRadius: '10px', border: '1px solid #cbd5e1', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                    <Bar dataKey="Billed" fill="#6366f1" radius={[6, 6, 0, 0]} name="Total Billed (PKR)" />
                    <Bar dataKey="Collected" fill="#10b981" radius={[6, 6, 0, 0]} name="Cash Collected (PKR)" />
                    <Bar dataKey="Outstanding" fill="#f43f5e" radius={[6, 6, 0, 0]} name="Outstanding Dues (PKR)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: AUTHORIZE FEE ADJUSTMENT & CONCESSION (HM/ADMIN)  */}
      {/* ========================================================= */}
      {adjustModalOpen && recordToAdjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-card w-full max-w-xl rounded-2xl shadow-2xl border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            {/* Header */}
            <div className="bg-indigo-900 px-6 py-4.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-800 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6 text-indigo-200" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold">
                    Authorize Fee Adjustment & Concession
                  </h3>
                  <p className="text-xs text-indigo-200 mt-0.5">
                    Official Headmaster / System Administrator approval dialog
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModalOpen(false)}
                className="p-1.5 rounded-lg text-indigo-200 hover:text-white hover:bg-indigo-800 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Student Summary Banner */}
            <div className="bg-slate-100/90 px-6 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-secondary font-medium">Student:</span>{' '}
                <span className="font-bold text-foreground text-sm">{recordToAdjust.student.name}</span>{' '}
                <span className="text-secondary">({recordToAdjust.student.class.name}-{recordToAdjust.student.section.name} • Roll #{recordToAdjust.student.rollNumber})</span>
              </div>
              <div>
                <span className="text-secondary font-medium">Family:</span>{' '}
                <span className="font-bold text-foreground">{recordToAdjust.family.parentName}</span>{' '}
                <span className="font-mono text-secondary font-semibold">({recordToAdjust.family.familyCode})</span>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveAdjustment} className="p-6 space-y-5">
              {/* Monetary Input Fields with Bigger Size */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Monthly Base Tuition */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Monthly Charge (PKR) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={adjMonthlyFee}
                    onChange={(e) => setAdjMonthlyFee(e.target.value)}
                    className="h-12 text-base font-bold font-mono"
                    required
                  />
                  <span className="text-[11px] text-secondary mt-1 block">Tuition, lab and sports combined</span>
                </div>

                {/* Sibling / Need Concession */}
                <div>
                  <label className="block text-xs font-bold text-emerald-800 mb-1.5">
                    Concession / Disc. (PKR)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={adjDiscount}
                    onChange={(e) => setAdjDiscount(e.target.value)}
                    className="h-12 text-base font-bold font-mono text-emerald-700 bg-emerald-50/30"
                  />
                  <span className="text-[11px] text-secondary mt-1 block">Waiver deduction</span>
                </div>

                {/* Fines */}
                <div>
                  <label className="block text-xs font-bold text-rose-800 mb-1.5">
                    Late Fine Surcharge (PKR)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={adjFine}
                    onChange={(e) => setAdjFine(e.target.value)}
                    className="h-12 text-base font-bold font-mono text-rose-700 bg-rose-50/30"
                  />
                  <span className="text-[11px] text-secondary mt-1 block">Or enter 0 to waive</span>
                </div>
              </div>

              {/* Live Recomputed Summary Banner */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Live Impact Preview
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-white border border-border">
                    <span className="text-[11px] text-secondary block">New Total Due</span>
                    <span className="text-sm font-extrabold font-mono text-foreground">
                      PKR {livePreview.totalDue.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-border">
                    <span className="text-[11px] text-secondary block">Already Paid</span>
                    <span className="text-sm font-extrabold font-mono text-emerald-700">
                      PKR {recordToAdjust.paid.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-border">
                    <span className="text-[11px] text-secondary block">New Balance</span>
                    <span className={`text-sm font-extrabold font-mono ${livePreview.balance === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      PKR {livePreview.balance.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mandatory Reason with Presets */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    Mandatory Justification / Reason <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-secondary">Logged in permanent audit trail</span>
                </div>

                {/* Preset Chips */}
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {QUICK_REASONS.map((reasonPreset) => (
                    <button
                      key={reasonPreset}
                      type="button"
                      onClick={() => setAdjReason(reasonPreset)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200 transition-colors cursor-pointer"
                    >
                      + {reasonPreset}
                    </button>
                  ))}
                </div>

                <Input
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="State official justification for this fee adjustment..."
                  className="h-12 text-sm"
                  required
                />
              </div>

              {/* Security Audit Badge */}
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Strict Security Rule:</strong> This adjustment will be permanently logged with your credentials (<span className="font-semibold">{user?.name || user?.username}</span>) and timestamp. Casual row editing is disabled to preserve audit integrity.
                </span>
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAdjustModalOpen(false)}
                  className="h-11 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={submittingAdjustment}
                  className="h-11 px-5 gap-2 font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Authorize & Apply Adjustment</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: RECEIVE PAYMENT (ACCOUNTANT / HM / ADMIN)        */}
      {/* ========================================================= */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-card w-full max-w-lg rounded-2xl shadow-2xl border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="bg-slate-900 px-6 py-4.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center">
                  <CreditCard className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold">
                    Receive & Record Fee Payment
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Issue numbered receipt and auto-allocate across siblings
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleReceivePayment} className="p-6 space-y-4">
              {/* Family Selector with Live Balance Preview */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Family / Guardian <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={payFamilyId}
                  onChange={(e) => {
                    const val = e.target.value
                    setPayFamilyId(val ? Number(val) : '')
                    const fam = uniqueFamilies.find((f) => f.id === Number(val))
                    if (fam && fam.unpaidTotal > 0) {
                      setPayAmount(String(fam.unpaidTotal))
                    }
                  }}
                  className="h-12 text-sm font-semibold"
                >
                  <option value="">Select Family...</option>
                  {uniqueFamilies.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.code}) — Balance: PKR {f.unpaidTotal.toLocaleString()}
                    </option>
                  ))}
                </Select>
              </div>

              {/* Amount & Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Amount Received (PKR) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="e.g. 3500"
                    className="h-12 text-lg font-bold font-mono text-emerald-700"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Payment Mode <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="h-12 text-sm font-semibold"
                  >
                    <option value="Cash">Cash Counter</option>
                    <option value="Online">Online / Bank Transfer</option>
                    <option value="Cheque">Bank Cheque</option>
                    <option value="EasyPaisa/JazzCash">EasyPaisa / JazzCash</option>
                  </Select>
                </div>
              </div>

              {/* Payment Date */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Payment Date
                </label>
                <Input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="h-12 text-sm"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Payment Notes / Bank Transaction Reference
                </label>
                <Input
                  placeholder="Optional bank scroll #, cheque #, or depositor note..."
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="h-12 text-sm"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPayModalOpen(false)}
                  className="h-11 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={submittingPayment}
                  className="h-11 px-5 gap-2 font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                >
                  <Printer className="w-4 h-4" />
                  <span>Record & Print Official Receipt</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: CONFIGURE FEE STRUCTURE & HEADS (HM & ADMIN)     */}
      {/* ========================================================= */}
      {structureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-card w-full max-w-xl rounded-2xl shadow-2xl border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="bg-indigo-950 px-6 py-4.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-900 flex items-center justify-center">
                  <Sliders className="w-6 h-6 text-indigo-300" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold">
                    Configure Class Fee Structure & Heads
                  </h3>
                  <p className="text-xs text-indigo-200 mt-0.5">
                    Academic Year: {selectedYear} • Authorized Headmaster & Admin Tool
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStructureModalOpen(false)}
                className="p-1.5 rounded-lg text-indigo-300 hover:text-white hover:bg-indigo-900 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStructure} className="p-6 space-y-4">
              {/* Class & Academic Wing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Academic Class <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={structClassId}
                    onChange={(e) => setStructClassId(Number(e.target.value))}
                    className="h-12 text-sm font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Academic Wing / Group <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={structClassGroup}
                    onChange={(e) => setStructClassGroup(e.target.value)}
                    className="h-12 text-sm font-semibold"
                  >
                    {CLASS_GROUP_PRESETS.map((grp) => (
                      <option key={grp} value={grp}>
                        {grp}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Itemized Fee Heads with Bigger Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Monthly Tuition (PKR) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={structMonthlyFee}
                    onChange={(e) => setStructMonthlyFee(e.target.value)}
                    className="h-12 text-base font-bold font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Admission Fee (PKR)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={structAdmissionFee}
                    onChange={(e) => setStructAdmissionFee(e.target.value)}
                    className="h-12 text-base font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Exam Fee (PKR/term)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={structExamFee}
                    onChange={(e) => setStructExamFee(e.target.value)}
                    className="h-12 text-base font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Science / Lab Fee (PKR)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={structLabFee}
                    onChange={(e) => setStructLabFee(e.target.value)}
                    className="h-12 text-base font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Sports & Library (PKR)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={structSportsFee}
                    onChange={(e) => setStructSportsFee(e.target.value)}
                    className="h-12 text-base font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-rose-800 mb-1">
                    Late Fine Rule (PKR)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={structLateFine}
                    onChange={(e) => setStructLateFine(e.target.value)}
                    className="h-12 text-base font-semibold font-mono text-rose-700"
                  />
                </div>
              </div>

              {/* Composite Monthly Rate Preview */}
              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-indigo-900 block">
                    Composite Regular Monthly Due
                  </span>
                  <span className="text-[11px] text-indigo-700">
                    Tuition (PKR {structMonthlyFee || 0}) + Lab (PKR {structLabFee || 0}) + Sports (PKR {structSportsFee || 0})
                  </span>
                </div>
                <div className="text-lg font-extrabold font-mono text-indigo-900">
                  PKR {liveCompositeTotal.toLocaleString()}/mo
                </div>
              </div>

              {/* Batch Apply Checkbox */}
              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToGroup}
                  onChange={(e) => setApplyToGroup(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs font-medium text-slate-800">
                  Apply these rates to <strong>all classes</strong> in{' '}
                  <span className="font-bold text-indigo-700">{structClassGroup}</span>
                </span>
              </label>

              {/* Submit Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStructureModalOpen(false)}
                  className="h-11 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={submittingStructure}
                  className="h-11 px-5 font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                >
                  Save & Update Structure
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: GENERATE MONTHLY FEE ROSTER                      */}
      {/* ========================================================= */}
      {genModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-card w-full max-w-md rounded-2xl shadow-2xl border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="bg-slate-900 px-6 py-4.5 text-white flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold">
                  Generate Monthly Fee Roster
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Academic Session: {selectedYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGenModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 space-y-2 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 text-indigo-950">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>Automated Calculations Performed:</span>
                </div>
                <ul className="list-disc list-inside text-[11px] space-y-1 text-indigo-800">
                  <li>Class-wise base rates from active Fee Structures</li>
                  <li>10% sibling discount for 2nd child; 15% for 3rd+ children</li>
                  <li>Automatically rolls forward unpaid carryover balances</li>
                </ul>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Select Billing Month <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={genMonth}
                  onChange={(e) => setGenMonth(Number(e.target.value))}
                  className="h-12 text-sm font-semibold"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      Month {idx + 1} ({m})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setGenModalOpen(false)}
                  className="h-11 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleGenerateRoster}
                  isLoading={generatingRoster}
                  className="h-11 px-5 font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Run Roster Generation</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: REVERSE PAYMENT                                  */}
      {/* ========================================================= */}
      {reverseModalOpen && paymentToReverse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-card w-full max-w-md rounded-2xl shadow-2xl border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="bg-rose-900 px-6 py-4.5 text-white flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold">
                  Execute Payment Reversal
                </h3>
                <p className="text-xs text-rose-200 mt-0.5 font-mono">
                  Receipt #{paymentToReverse.receiptNumber} • PKR {Number(paymentToReverse.amount).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReverseModalOpen(false)}
                className="p-1.5 rounded-lg text-rose-200 hover:text-white hover:bg-rose-800 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 leading-relaxed">
                <span className="font-bold">Audit Policy: </span>
                Reversing this payment marks receipt <span className="font-mono font-bold">{paymentToReverse.receiptNumber}</span> as cancelled, decrements student fee allocations, and reinstates their outstanding dues.
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Reversal Reason <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="State justification (e.g. cheque dishonored, accidental duplicate entry)..."
                  rows={3}
                  className="text-sm"
                  required
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReverseModalOpen(false)}
                  className="h-11 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={handleReversePayment}
                  isLoading={submittingReversal}
                  className="h-11 px-5 font-bold gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Confirm Reversal</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
