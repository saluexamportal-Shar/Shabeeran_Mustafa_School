import { SCHOOL_NAME } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canViewAllStudents } from '@/lib/permissions'
import { db } from '@/lib/db'
import ExcelJS from 'exceljs'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!canViewAllStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const sp = req.nextUrl.searchParams
    const format = sp.get('format') || 'xlsx'
    const search = sp.get('search')

    const where: Record<string, unknown> = { deletedAt: null }
    if (search) {
      where.OR = [
        { parentName: { contains: search, mode: 'insensitive' } },
        { familyCode: { contains: search, mode: 'insensitive' } },
        { whatsAppNumber: { contains: search, mode: 'insensitive' } },
      ]
    }

    const families = await db.family.findMany({
      where,
      include: {
        students: {
          where: { deletedAt: null },
          select: { name: true, rollNumber: true, class: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const workbook = new ExcelJS.Workbook()
    workbook.creator = SCHOOL_NAME
    workbook.created = new Date()

    const worksheet = workbook.addWorksheet('Families List')

    worksheet.columns = [
      { header: 'Family Code', key: 'familyCode', width: 16 },
      { header: 'Parent Name', key: 'parentName', width: 25 },
      { header: 'WhatsApp Number', key: 'whatsApp', width: 20 },
      { header: 'CNIC', key: 'cnic', width: 18 },
      { header: 'Home Address', key: 'address', width: 35 },
      { header: 'Children Count', key: 'childrenCount', width: 15 },
      { header: 'Enrolled Children', key: 'children', width: 40 },
    ]

    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    }
    worksheet.getRow(1).height = 24

    families.forEach((f) => {
      worksheet.addRow({
        familyCode: f.familyCode,
        parentName: f.parentName,
        whatsApp: f.whatsAppNumber || '',
        cnic: f.cnic || '',
        address: f.address,
        childrenCount: f.students.length,
        children: f.students.map((s) => `${s.name} (${s.class.name})`).join(', '),
      })
    })

    if (format === 'csv') {
      const buffer = await workbook.csv.writeBuffer()
      return new Response(buffer, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="families_export.csv"',
        },
      })
    }

    const buffer = await workbook.xlsx.writeBuffer()
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="families_export.xlsx"',
      },
    })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error exporting families:', e)
    return NextResponse.json({ error: 'Export failed' }, { status: 500 })
  }
}

