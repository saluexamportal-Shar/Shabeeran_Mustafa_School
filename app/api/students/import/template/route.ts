import { SCHOOL_NAME } from '@/lib/school'
import { NextResponse } from 'next/server'
import { requireAuth, canManageStudents } from '@/lib/permissions'
import ExcelJS from 'exceljs'

export async function GET() {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const workbook = new ExcelJS.Workbook()
    workbook.creator = SCHOOL_NAME
    workbook.created = new Date()

    const worksheet = workbook.addWorksheet('Students Import Template')

    worksheet.columns = [
      { header: 'Student Name *', key: 'name', width: 22 },
      { header: 'Father Name *', key: 'fatherName', width: 22 },
      { header: 'B-Form / CNIC', key: 'bForm', width: 20 },
      { header: 'Date of Birth (YYYY-MM-DD) *', key: 'dob', width: 26 },
      { header: 'Class Name *', key: 'className', width: 16 },
      { header: 'Section *', key: 'sectionName', width: 12 },
      { header: 'Roll Number *', key: 'rollNumber', width: 14 },
      { header: 'Parent / Guardian Name *', key: 'parentName', width: 24 },
      { header: 'WhatsApp Number *', key: 'whatsApp', width: 20 },
      { header: 'Home Address *', key: 'address', width: 35 },
    ]

    // Style the header row
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' }, // Slate 800
    }
    worksheet.getRow(1).height = 24

    // Add sample rows
    worksheet.addRow({
      name: 'Ali Raza',
      fatherName: 'Ghulam Mustafa',
      bForm: '45201-1234567-1',
      dob: '2012-05-15',
      className: '6th',
      sectionName: 'A',
      rollNumber: '101',
      parentName: 'Ghulam Mustafa',
      whatsApp: '+923001234567',
      address: 'Main Bazaar, Thari Mirwah',
    })

    worksheet.addRow({
      name: 'Fatima Raza',
      fatherName: 'Ghulam Mustafa',
      bForm: '45201-7654321-2',
      dob: '2014-08-20',
      className: '4th',
      sectionName: 'A',
      rollNumber: '102',
      parentName: 'Ghulam Mustafa',
      whatsApp: '+923001234567',
      address: 'Main Bazaar, Thari Mirwah',
    })

    const buffer = await workbook.xlsx.writeBuffer()

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="students_import_template.xlsx"',
      },
    })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error generating Excel template:', e)
    return NextResponse.json({ error: 'Failed to generate template' }, { status: 500 })
  }
}

