import ExcelJS from 'exceljs'

export const MAX_REGISTER_BYTES = 10 * 1024 * 1024

export class RegisterFormatError extends Error {
  override name = 'RegisterFormatError'
}

const headers = [
  'Sr', 'Name', 'Docstatus', 'GR#', 'Student Name', "Father's Name", 'CNIC / B-Form',
  'Gender', 'Religion', "Father/Mother's CNIC", 'SEMIS Code', 'Class Section',
  'Student Class', 'Date of Birth', 'Contact Number', 'Mother Tongue', 'Date of Admission',
] as const

type Header = (typeof headers)[number]
type Columns = Map<Header, number>
type RegisterIssue = { row: number; reason: string }

function getColumns(sheet: ExcelJS.Worksheet): Columns {
  const columns: Columns = new Map()
  sheet.getRow(1).eachCell((cell, index) => {
    if (typeof cell.value !== 'string') return
    const header = headers.find(label => label === cell.value?.toString().trim())
    if (!header) return
    if (columns.has(header)) throw new RegisterFormatError(`Duplicate column: ${header}.`)
    columns.set(header, index)
  })
  const missing = headers.filter(header => !columns.has(header))
  if (missing.length) throw new RegisterFormatError(`Missing columns: ${missing.join(', ')}.`)
  return columns
}

function textValue(cell: ExcelJS.Cell, header: Header, limit: number): string | null {
  const value = cell.value
  if (value == null) return null
  let text: string
  if (typeof value === 'string' || cell.type === ExcelJS.ValueType.RichText) {
    text = cell.text.trim()
  } else if (typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) < 1e15) {
    // Excel stores zero-padded numeric identifiers separately from their display mask.
    const format = cell.numFmt || 'General'
    if (format === 'General' || format === '@') {
      text = String(value)
    } else if (/^0+$/.test(format) && format.length <= limit && value >= 0) {
      text = String(value).padStart(format.length, '0')
    } else {
      throw new RegisterFormatError(`Store ${header} as plain text.`)
    }
  } else {
    throw new RegisterFormatError(`Unsupported cell type in ${header}.`)
  }
  if (text.length > limit) throw new RegisterFormatError(`${header} exceeds ${limit} characters.`)
  if (text.includes('\0')) throw new RegisterFormatError(`Invalid character in ${header}.`)
  return text || null
}

function dateValue(cell: ExcelJS.Cell, header: Header): Date | null {
  const value = cell.value
  if (value == null || (typeof value === 'string' && !value.trim())) return null
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const date = new Date(value.trim() + 'T00:00:00Z')
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.trim()) return date
  }
  throw new RegisterFormatError(`Use an Excel date or YYYY-MM-DD in ${header}.`)
}

function parseRow(row: ExcelJS.Row, columns: Columns) {
  const cell = (header: Header) => row.getCell(columns.get(header)!)
  const text = (header: Header, limit = 64) => textValue(cell(header), header, limit)
  const required = (header: Header, limit: number) => {
    const value = text(header, limit)
    if (!value) throw new RegisterFormatError(`${header} is required.`)
    return value
  }

  return {
    grNumber: required('GR#', 64),
    studentName: required('Student Name', 255),
    sectionName: required('Class Section', 128),
    className: required('Student Class', 128),
    serialNumber: text('Sr'),
    sourceName: text('Name', 255),
    sourceStatus: text('Docstatus'),
    fatherName: text("Father's Name", 255),
    cnicOrBForm: text('CNIC / B-Form'),
    gender: text('Gender'),
    religion: text('Religion'),
    parentCnic: text("Father/Mother's CNIC"),
    semisCode: text('SEMIS Code'),
    dateOfBirth: dateValue(cell('Date of Birth'), 'Date of Birth'),
    contactNumber: text('Contact Number'),
    motherTongue: text('Mother Tongue'),
    admissionDate: dateValue(cell('Date of Admission'), 'Date of Admission'),
  }
}

export async function parseGeneralRegister(input: ArrayBuffer) {
  if (input.byteLength > MAX_REGISTER_BYTES) throw new RegisterFormatError('Workbook exceeds 10 MB.')
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(input)
  } catch {
    throw new RegisterFormatError('Unable to read the Excel workbook.')
  }

  const sheet = workbook.worksheets[0]
  if (!sheet) throw new RegisterFormatError('The workbook has no worksheets.')
  if (sheet.rowCount > 20001 || sheet.columnCount > 64) {
    throw new RegisterFormatError('The register allows up to 20,000 data rows and 64 columns.')
  }
  const columns = getColumns(sheet)
  const entries: { row: number; data: ReturnType<typeof parseRow> }[] = []
  const issues: RegisterIssue[] = []
  const seen = new Set<string>()
  const duplicates = new Set<string>()

  sheet.eachRow((row, number) => {
    if (number === 1) return
    try {
      const data = parseRow(row, columns)
      if (seen.has(data.grNumber)) duplicates.add(data.grNumber)
      seen.add(data.grNumber)
      entries.push({ row: number, data })
    } catch (error) {
      if (!(error instanceof RegisterFormatError)) throw error
      issues.push({ row: number, reason: error.message })
    }
  })

  // Exclude every occurrence of a repeated GR number so row order cannot choose a winner.
  const rows = entries.filter(entry => {
    if (!duplicates.has(entry.data.grNumber)) return true
    issues.push({ row: entry.row, reason: 'Duplicate GR# in the workbook.' })
    return false
  })
  const totalRows = rows.length + issues.length
  if (!totalRows) throw new RegisterFormatError('The register has no data rows.')
  return { rows, issues, totalRows, duplicateRows: entries.length - rows.length }
}
