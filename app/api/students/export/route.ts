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
    const classId = sp.get('classId')
    const sectionId = sp.get('sectionId')
    const search = sp.get('search')

    const where: Record<string, unknown> = { deletedAt: null }
    if (classId) where.classId = parseInt(classId)
    if (sectionId) where.sectionId = parseInt(sectionId)
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { studentCode: { contains: search, mode: 'insensitive' } },
        { fatherName: { contains: search, mode: 'insensitive' } },
        { rollNumber: { contains: search, mode: 'insensitive' } },
      ]
    }

    const students = await db.student.findMany({
      where,
      include: {
        class: { select: { name: true } },
        section: { select: { name: true } },
        family: { select: { parentName: true, whatsAppNumber: true, address: true } },
      },
      orderBy: [{ classId: 'asc' }, { sectionId: 'asc' }, { rollNumber: 'asc' }],
    })

    const workbook = new ExcelJS.Workbook()
    workbook.creator = SCHOOL_NAME
    workbook.created = new Date()

    const worksheet = workbook.addWorksheet('Students List')

    worksheet.columns = [
      { header: 'Student Code', key: 'studentCode', width: 18 },
      { header: 'Student Name', key: 'name', width: 22 },
      { header: 'Father Name', key: 'fatherName', width: 22 },
      { header: 'Class', key: 'className', width: 12 },
      { header: 'Section', key: 'sectionName', width: 10 },
      { header: 'Roll No', key: 'rollNumber', width: 12 },
      { header: 'B-Form / CNIC', key: 'bForm', width: 18 },
      { header: 'Date of Birth', key: 'dob', width: 16 },
      { header: 'Parent Name', key: 'parentName', width: 22 },
      { header: 'WhatsApp', key: 'whatsApp', width: 18 },
      { header: 'Address', key: 'address', width: 30 },
      { header: 'Status', key: 'status', width: 12 },
    ]

    // Style header
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    }
    worksheet.getRow(1).height = 24

    students.forEach((s) => {
      worksheet.addRow({
        studentCode: s.studentCode,
        name: s.name,
        fatherName: s.fatherName || '',
        className: s.class.name,
        sectionName: s.section.name,
        rollNumber: s.rollNumber,
        bForm: s.bFormOrCnic || '',
        dob: s.dateOfBirth.toISOString().split('T')[0],
        parentName: s.family.parentName,
        whatsApp: s.family.whatsAppNumber || '',
        address: s.family.address || '',
        status: s.status,
      })
    })

    if (format === 'csv') {
      const buffer = await workbook.csv.writeBuffer()
      return new Response(buffer, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="students_export.csv"',
        },
      })
    }

    const buffer = await workbook.xlsx.writeBuffer()
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="students_export.xlsx"',
      },
    })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error exporting students:', e)
    return NextResponse.json({ error: 'Export failed' }, { status: 500 })
  }
}

