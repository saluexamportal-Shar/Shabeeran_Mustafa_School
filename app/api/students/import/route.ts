import { SCHOOL_ABBREVIATION } from '@/lib/school'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, canManageStudents } from '@/lib/permissions'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import ExcelJS from 'exceljs'
import { v4 as uuidv4 } from 'uuid'

export type ImportRowPreview = {
  rowNumber: number
  name: string
  fatherName: string
  bFormOrCnic: string
  dateOfBirth: string
  className: string
  sectionName: string
  rollNumber: string
  parentName: string
  whatsAppNumber: string
  address: string
  isValid: boolean
  errors: string[]
  isDuplicateInFile?: boolean
  isDuplicateInDb?: boolean
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth()
    if (!canManageStudents(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const contentType = req.headers.get('content-type') || ''
    let mode: 'validate' | 'commit' = 'validate'
    let rawRows: Record<string, string>[] = []

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      const file = formData.get('file') as File | null
      mode = (formData.get('mode') as 'validate' | 'commit') || 'validate'

      if (!file) {
        return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
      }

      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(await file.arrayBuffer())
      const worksheet = workbook.worksheets[0]

      if (!worksheet) {
        return NextResponse.json({ error: 'Workbook is empty' }, { status: 400 })
      }

      // Read header row
      const headers: string[] = []
      worksheet.getRow(1).eachCell((cell, colNumber) => {
        headers[colNumber] = String(cell.value || '').trim()
      })

      if (headers.some(header => /^gr\s*#$/i.test(header))) {
        return NextResponse.json(
          { error: 'Open General Register and choose Import Excel for a GR# workbook.' },
          { status: 400 }
        )
      }

      // Normalize headers mapping
      const findCol = (keywords: string[]) => {
        for (let i = 1; i < headers.length; i++) {
          const h = (headers[i] || '').toLowerCase()
          if (keywords.some((kw) => h.includes(kw))) return i
        }
        return -1
      }

      const colName = findCol(['student name', 'name', 'student'])
      const colFather = findCol(['father', 'father name'])
      const colBForm = findCol(['b-form', 'cnic', 'bform', 'id'])
      const colDob = findCol(['birth', 'dob', 'date of birth'])
      const colClass = findCol(['class', 'grade'])
      const colSection = findCol(['section', 'sec'])
      const colRoll = findCol(['roll', 'roll number', 'roll no'])
      const colParent = findCol(['parent', 'guardian'])
      const colWhatsApp = findCol(['whatsapp', 'phone', 'contact', 'mobile'])
      const colAddress = findCol(['address', 'residence'])

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return // Skip header
        const getVal = (col: number) => {
          if (col === -1) return ''
          const cell = row.getCell(col)
          if (!cell.value) return ''
          if (cell.value instanceof Date) {
            return cell.value.toISOString().split('T')[0]
          }
          return String(cell.value).trim()
        }

        const name = getVal(colName)
        if (!name) return // Empty row

        rawRows.push({
          name,
          fatherName: getVal(colFather),
          bFormOrCnic: getVal(colBForm),
          dateOfBirth: getVal(colDob),
          className: getVal(colClass),
          sectionName: getVal(colSection),
          rollNumber: getVal(colRoll),
          parentName: getVal(colParent) || getVal(colFather),
          whatsAppNumber: getVal(colWhatsApp),
          address: getVal(colAddress) || 'Thari Mirwah',
        })
      })
    } else {
      // JSON body (e.g. from confirmed preview)
      const body = await req.json()
      mode = body.mode || 'commit'
      rawRows = body.rows || []
    }

    if (rawRows.length === 0) {
      return NextResponse.json({ error: 'No data rows found in file' }, { status: 400 })
    }

    // Load reference classes & sections from DB
    const classes = await db.class.findMany({
      include: { sections: true },
    })
    const classMap = new Map<string, { id: number; sections: Map<string, number> }>()
    for (const c of classes) {
      const secMap = new Map<string, number>()
      for (const s of c.sections) {
        secMap.set(s.name.trim().toLowerCase(), s.id)
      }
      classMap.set(c.name.trim().toLowerCase(), { id: c.id, sections: secMap })
    }

    // Load existing active students for duplicate checking
    const existingStudents = await db.student.findMany({
      where: { deletedAt: null },
      select: { rollNumber: true, classId: true, sectionId: true },
    })
    const dbRollSet = new Set(
      existingStudents.map((s) => `${s.classId}:${s.sectionId}:${s.rollNumber.toLowerCase()}`)
    )

    // Validation & duplicate detection
    const previewRows: ImportRowPreview[] = []
    const seenInFile = new Set<string>()

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i]
      const rowNum = i + 2
      const errors: string[] = []

      if (!r.name) errors.push('Student name is required')
      if (!r.fatherName) errors.push('Father name is required')
      if (!r.rollNumber) errors.push('Roll number is required')
      if (!r.className) errors.push('Class name is required')
      if (!r.sectionName) errors.push('Section name is required')
      if (!r.parentName) errors.push('Parent name is required')
      if (!r.whatsAppNumber) errors.push('WhatsApp number is required')

      // Date validation
      let dobIso = ''
      if (!r.dateOfBirth) {
        errors.push('Date of birth is required')
      } else {
        const d = new Date(r.dateOfBirth)
        if (isNaN(d.getTime())) {
          errors.push('Invalid Date of Birth format (expected YYYY-MM-DD)')
        } else {
          dobIso = d.toISOString().split('T')[0]
        }
      }

      // Class / Section validation
      const classInfo = classMap.get((r.className || '').trim().toLowerCase())
      let classId = 0
      let sectionId = 0

      if (!classInfo) {
        errors.push(`Class "${r.className}" not found in database`)
      } else {
        classId = classInfo.id
        const sId = classInfo.sections.get((r.sectionName || '').trim().toLowerCase())
        if (!sId) {
          errors.push(`Section "${r.sectionName}" not found in Class "${r.className}"`)
        } else {
          sectionId = sId
        }
      }

      // Duplicate detection in file
      let isDuplicateInFile = false
      if (classId && sectionId && r.rollNumber) {
        const fileKey = `${classId}:${sectionId}:${r.rollNumber.trim().toLowerCase()}`
        if (seenInFile.has(fileKey)) {
          isDuplicateInFile = true
          errors.push(`Duplicate roll number "${r.rollNumber}" found multiple times in this file`)
        } else {
          seenInFile.add(fileKey)
        }
      }

      // Duplicate detection against DB
      let isDuplicateInDb = false
      if (classId && sectionId && r.rollNumber) {
        const dbKey = `${classId}:${sectionId}:${r.rollNumber.trim().toLowerCase()}`
        if (dbRollSet.has(dbKey)) {
          isDuplicateInDb = true
          errors.push(`Roll number "${r.rollNumber}" already exists in Class "${r.className}" Section "${r.sectionName}" in database`)
        }
      }

      previewRows.push({
        rowNumber: rowNum,
        name: r.name,
        fatherName: r.fatherName,
        bFormOrCnic: r.bFormOrCnic || '',
        dateOfBirth: dobIso || r.dateOfBirth,
        className: r.className,
        sectionName: r.sectionName,
        rollNumber: r.rollNumber,
        parentName: r.parentName,
        whatsAppNumber: r.whatsAppNumber,
        address: r.address || 'Thari Mirwah',
        isValid: errors.length === 0,
        errors,
        isDuplicateInFile,
        isDuplicateInDb,
      })
    }

    // If validation mode, return preview
    if (mode === 'validate') {
      const validCount = previewRows.filter((r) => r.isValid).length
      const invalidCount = previewRows.filter((r) => !r.isValid).length

      return NextResponse.json({
        mode: 'validate',
        totalRows: previewRows.length,
        validCount,
        invalidCount,
        rows: previewRows,
      })
    }

    // Commit mode: Import valid rows
    const validRows = previewRows.filter((r) => r.isValid)
    if (validRows.length === 0) {
      return NextResponse.json(
        { error: 'No valid rows to import. Please fix row errors before importing.' },
        { status: 400 }
      )
    }

    let importedCount = 0
    const year = new Date().getFullYear()
    let currentStudentCount = await db.student.count()
    let currentFamilyCount = await db.family.count()

    // Cache families in-memory by (whatsApp, parentName)
    const familyKeyMap = new Map<string, number>()
    const allDbFamilies = await db.family.findMany({
      where: { deletedAt: null },
      select: { id: true, parentName: true, whatsAppNumber: true },
    })
    for (const f of allDbFamilies) {
      const key = `${(f.whatsAppNumber || '').trim()}:${f.parentName.trim().toLowerCase()}`
      familyKeyMap.set(key, f.id)
    }

    for (const row of validRows) {
      const classInfo = classMap.get(row.className.trim().toLowerCase())!
      const classId = classInfo.id
      const sectionId = classInfo.sections.get(row.sectionName.trim().toLowerCase())!

      // Find or create Family (groups siblings!)
      const famKey = `${row.whatsAppNumber.trim()}:${row.parentName.trim().toLowerCase()}`
      let familyId = familyKeyMap.get(famKey)

      if (!familyId) {
        currentFamilyCount++
        const familyCode = `FAM-${String(currentFamilyCount).padStart(4, '0')}`
        const newFam = await db.family.create({
          data: {
            familyCode,
            parentName: row.parentName.trim(),
            whatsAppNumber: row.whatsAppNumber.trim(),
            address: row.address.trim(),
          },
        })
        familyId = newFam.id
        familyKeyMap.set(famKey, familyId)
      }

      currentStudentCount++
      const studentCode = `${SCHOOL_ABBREVIATION}-${year}-${String(currentStudentCount).padStart(5, '0')}`
      const qrToken = uuidv4()

      await db.student.create({
        data: {
          studentCode,
          name: row.name.trim(),
          fatherName: row.fatherName.trim(),
          bFormOrCnic: row.bFormOrCnic?.trim() || null,
          dateOfBirth: new Date(row.dateOfBirth),
          admissionDate: new Date(),
          classId,
          sectionId,
          rollNumber: row.rollNumber.trim(),
          familyId,
          qrToken,
          status: 'active',
        },
      })

      // Add to dbRollSet so later rows in same batch are caught if identical
      dbRollSet.add(`${classId}:${sectionId}:${row.rollNumber.trim().toLowerCase()}`)
      importedCount++
    }

    await writeAuditLog({
      action: 'IMPORT',
      entityType: 'Student',
      entityId: `batch-${Date.now()}`,
      newValue: { importedCount, totalRows: rawRows.length },
    })

    return NextResponse.json({
      success: true,
      mode: 'commit',
      totalRows: rawRows.length,
      importedCount,
      skippedCount: rawRows.length - importedCount,
    })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Error during student import:', e)
    return NextResponse.json({ error: 'Import processing failed' }, { status: 500 })
  }
}
