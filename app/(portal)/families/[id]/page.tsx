'use client'

import { privatePhotoUrl } from '@/lib/photo-url'
import React, { useState, useEffect, use } from 'react'
import Link from 'next/link'
import {
  Users,
  ArrowLeft,
  Phone,
  MapPin,
  GraduationCap,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  CreditCard,
} from 'lucide-react'
import { KpiCard, Card, Badge, Button, EmptyState } from '@/components/ui'

type ChildInfo = {
  id: number
  studentCode: string
  name: string
  fatherName: string | null
  rollNumber: string
  dateOfBirth: string
  status: string
  photoUrl: string | null
  class: { id: number; name: string }
  section: { id: number; name: string }
}

type FeeRecord = {
  id: number
  month: number
  year: number
  monthlyFee: number
  fine: number
  discount: number
  previousDues: number
  totalDue: number
  paidAmount: number
  balance: number
  status: string
}

type FamilyDetail = {
  id: number
  familyCode: string
  parentName: string
  whatsAppNumber: string | null
  cnic: string | null
  address: string
  email: string | null
  students: ChildInfo[]
  studentFeeRecords: FeeRecord[]
}

export default function FamilyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const [data, setData] = useState<{
    family: FamilyDetail
    feeSummary: {
      totalDue: number
      totalPaid: number
      totalBalance: number
    }
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchFamily() {
      try {
        setLoading(true)
        const res = await fetch(`/api/families/${id}`)
        if (res.ok) {
          const json = await res.json()
          setData(json)
        } else {
          const err = await res.json()
          setError(err.error || 'Family not found')
        }
      } catch (e) {
        console.error(e)
        setError('Failed to load family information')
      } finally {
        setLoading(false)
      }
    }
    fetchFamily()
  }, [id])

  if (loading) {
    return (
      <Card className="p-12 text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-3 border-primary border-t-transparent"></div>
        <p className="mt-2 text-xs text-secondary font-medium">Loading family profile...</p>
      </Card>
    )
  }

  if (error || !data) {
    return (
      <Card className="p-12 text-center">
        <AlertCircle className="w-12 h-12 text-danger mx-auto mb-3" />
        <h2 className="font-heading text-xl font-bold text-foreground mb-1">Family Not Found</h2>
        <p className="text-xs text-secondary mb-6">{error || 'Unable to retrieve this family profile'}</p>
        <Button variant="primary" asChild>
          <Link href="/families">Back to Families</Link>
        </Button>
      </Card>
    )
  }

  const { family, feeSummary } = data

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/families"
            className="p-2 bg-card border border-border text-secondary hover:text-foreground hover:bg-slate-100 rounded-[10px] transition-colors shadow-xs"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-2xl font-bold text-foreground">{family.parentName}</h1>
              <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-secondary border border-border">
                {family.familyCode}
              </span>
            </div>
            <p className="text-xs text-secondary mt-0.5">
              Household Profile & Sibling Combined Accounts Overview
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {family.whatsAppNumber && (
            <a
              href={`https://wa.me/${family.whatsAppNumber.replace(/[^0-9]/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-success bg-success-tint hover:bg-emerald-100 border border-emerald-200/80 rounded-[10px] transition-colors shadow-xs"
            >
              <Phone className="w-4 h-4 text-success" />
              WhatsApp Message
            </a>
          )}
        </div>
      </div>

      {/* Summary Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Enrolled Children"
          value={family.students.length}
          icon={Users}
          accent="indigo"
          subtitle="Siblings grouped together"
        />

        <KpiCard
          title="Total Charges"
          value={feeSummary.totalDue.toLocaleString()}
          prefix="PKR"
          icon={DollarSign}
          accent="neutral"
          subtitle="Computed charges"
        />

        <KpiCard
          title="Total Paid"
          value={feeSummary.totalPaid.toLocaleString()}
          prefix="PKR"
          icon={CheckCircle2}
          accent="emerald"
          subtitle="Verified receipts"
        />

        <KpiCard
          title="Remaining Dues"
          value={feeSummary.totalBalance.toLocaleString()}
          prefix="PKR"
          icon={CreditCard}
          accent={feeSummary.totalBalance > 0 ? 'rose' : 'emerald'}
          subtitle={feeSummary.totalBalance > 0 ? 'Payment pending' : 'All accounts cleared'}
        />
      </div>

      {/* Household & Contact Information Card */}
      <Card className="p-5">
        <h2 className="font-heading text-base font-bold text-foreground mb-4 pb-2 border-b border-border flex items-center gap-2">
          <MapPin className="w-4 h-4 text-muted" />
          Household Contact Information
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="block text-xs font-medium text-muted">Guardian Name</span>
            <span className="font-semibold text-foreground text-sm">{family.parentName}</span>
          </div>
          <div>
            <span className="block text-xs font-medium text-muted">WhatsApp / Phone</span>
            <span className="font-mono text-foreground">{family.whatsAppNumber || 'Not provided'}</span>
          </div>
          <div>
            <span className="block text-xs font-medium text-muted">National ID (CNIC)</span>
            <span className="font-mono text-foreground">{family.cnic || 'Not provided'}</span>
          </div>
          <div className="sm:col-span-2">
            <span className="block text-xs font-medium text-muted">Home Address</span>
            <span className="text-secondary">{family.address}</span>
          </div>
          <div>
            <span className="block text-xs font-medium text-muted">Email</span>
            <span className="text-secondary">{family.email || 'Not provided'}</span>
          </div>
        </div>
      </Card>

      {/* Enrolled Siblings List */}
      <Card className="p-5">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
          <div>
            <h2 className="font-heading text-base font-bold text-foreground flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-primary" />
              Enrolled Children ({family.students.length} Siblings)
            </h2>
            <p className="text-xs text-secondary mt-0.5">
              Students sharing this family profile automatically receive sibling discount rules
            </p>
          </div>
        </div>

        {family.students.length === 0 ? (
          <EmptyState
            title="No children linked"
            description="No student records are currently linked to this family account."
            className="border-none bg-transparent"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {family.students.map((child, index) => (
              <div
                key={child.id}
                className="p-4 rounded-card border border-border bg-slate-50 hover:border-primary/40 transition-colors space-y-3"
              >
                <div className="flex items-center gap-3">
                  {child.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={privatePhotoUrl(child.photoUrl)}
                      alt={child.name}
                      className="w-12 h-12 rounded-full object-cover border border-border"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-primary-tint text-primary font-bold flex items-center justify-center text-base border border-primary/20">
                      {child.name.charAt(0)}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-foreground text-sm truncate">{child.name}</span>
                      {index === 0 ? (
                        <Badge variant="default" className="text-xs px-1.5 py-0">
                          1st Child
                        </Badge>
                      ) : index === 1 ? (
                        <Badge variant="success" className="text-xs px-1.5 py-0">
                          2nd (Discount)
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="text-xs px-1.5 py-0">
                          3rd+ (Discount)
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs font-mono text-muted mt-0.5">{child.studentCode}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-border">
                  <div>
                    <span className="text-muted block text-xs">Class & Section</span>
                    <span className="font-semibold text-secondary">
                      {child.class.name} - {child.section.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted block text-xs">Roll Number</span>
                    <span className="font-mono font-bold text-foreground">{child.rollNumber}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
