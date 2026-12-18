import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { generateQrBuffer } from './qr'

type School = { name: string; address: string | null }
type Paper = {
  paper: string
  date: Date
  startTime: string
  venue: string
}
type Sitting = Paper & {
  examName: string
  className: string
  sectionName: string
}
type Candidate = {
  seatNumber: number
  studentName: string
  fatherName: string | null
  studentCode: string
  rollNumber: string | null
  token: string
  attendedAt: Date | null
}

const ink = '#142E43'
const muted = '#455D6A'
const teal = '#006B60'
const rule = '#9DAFB6'
const pale = '#EFF5F5'
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', weekday: 'short', timeZone: 'UTC',
})
const paperDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
const paperDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi',
})

function label(doc: jsPDF, text: string, x: number, y: number) {
  doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(muted)
  doc.text(text.toUpperCase(), x, y, { charSpace: 0.22 })
}

// A fixed print area keeps unusually long names clear of the QR quiet zone.
function fitText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  size: number,
  bold = true,
) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal').setTextColor(bold ? ink : muted)
  const value = text.replace(/\s+/g, ' ').trim()
  for (;;) {
    doc.setFontSize(size)
    const lines: string[] = doc.splitTextToSize(value, width)
    const lineHeight = size * 1.08 / doc.internal.scaleFactor
    if (lines.length * lineHeight <= height || size <= 4) {
      const baseline = y + (height - lines.length * lineHeight) / 2 + lineHeight * 0.78
      doc.text(lines, x, baseline, { lineHeightFactor: 1.08 })
      return
    }
    size -= 0.5
  }
}

function signatureLine(doc: jsPDF, title: string, x: number, y: number, width: number) {
  doc.setDrawColor(muted).setLineWidth(0.2).line(x, y, x + width, y)
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted)
  doc.text(title, x + width / 2, y + 4, { align: 'center' })
}

function heading(doc: jsPDF, school: School, sitting: Sitting, top: number, seat?: number) {
  doc.setFillColor(ink).rect(10, top, 145, 1.6, 'F')
  doc.setFillColor(teal).rect(155, top, 45, 1.6, 'F')
  fitText(doc, school.name, 16, top + 4, 134, school.address ? 9 : 15, 17)
  if (school.address) fitText(doc, school.address, 16, top + 13, 134, 6, 9, false)

  doc.setDrawColor(rule).setLineWidth(0.25).line(155, top + 5, 155, top + 18)
  doc.setFont('helvetica', 'bold').setTextColor(teal)
  if (seat !== undefined) {
    doc.setFontSize(8).text('SEAT NO.', 177.5, top + 7, { align: 'center', charSpace: 0.3 })
    doc.setFontSize(21).text(String(seat), 177.5, top + 16, { align: 'center' })
  } else {
    doc.setFontSize(11).text(['EXAM', 'ATTENDANCE'], 177.5, top + 10, { align: 'center' })
  }

  doc.setFillColor(pale).rect(10, top + 21, 190, 20, 'F')
  label(doc, seat === undefined ? 'Examination' : 'Exam admission slip', 16, top + 26)
  label(doc, seat === undefined ? 'Paper' : 'Class / section', 121, top + 26)
  fitText(doc, sitting.examName, 16, top + 27, 99, 11, 13)
  const detail = seat === undefined ? sitting.paper : `${sitting.className} / ${sitting.sectionName}`
  fitText(doc, detail, 121, top + 27, 73, 11, 12)
}

function schedule(doc: jsPDF, sitting: Sitting, top: number) {
  label(doc, 'Class / section', 16, top + 5)
  label(doc, 'Date / start time', 80, top + 5)
  label(doc, 'Venue', 128, top + 5)
  fitText(doc, `${sitting.className} / ${sitting.sectionName}`, 16, top + 6, 60, 13, 11)
  fitText(doc, dateFormat.format(sitting.date), 80, top + 7, 44, 5, 10)
  fitText(doc, `${sitting.startTime} PKT`, 80, top + 12, 44, 5, 10)
  fitText(doc, sitting.venue, 128, top + 6, 66, 13, 10)
}

function drawTimetable(doc: jsPDF, papers: Paper[]) {
  // Reserve the signature area on every slip, even with 15 papers and long venues.
  const rowHeight = Math.min(16, 120 / papers.length)
  const columns = [
    { title: 'Day', width: 25 },
    { title: 'Date', width: 29 },
    { title: 'Paper', width: 53 },
    { title: 'Start (PKT)', width: 23 },
    { title: 'Venue', width: 48 },
  ]
  doc.setFont('helvetica', 'bold').setTextColor(ink).setFontSize(13)
  doc.text('Examination timetable', 16, 117)
  doc.setTextColor(teal).setFontSize(10)
  doc.text(`${papers.length} ${papers.length === 1 ? 'paper' : 'papers'}`, 194, 117, { align: 'right' })
  doc.setFillColor(ink).rect(16, 121, 178, 9, 'F')
  doc.setTextColor('#FFFFFF').setFontSize(9)
  let x = 16
  for (const column of columns) {
    doc.text(column.title, x + 2, 126.7)
    x += column.width
  }

  doc.setDrawColor(rule).setLineWidth(0.15)
  for (const [index, { date, paper, startTime, venue }] of papers.entries()) {
    const y = 130 + index * rowHeight
    if (index % 2) doc.setFillColor(pale).rect(16, y, 178, rowHeight, 'F')
    const values = [paperDay.format(date), paperDate.format(date), paper, startTime, venue]
    x = 16
    for (const [i, { width }] of columns.entries()) {
      doc.rect(x, y, width, rowHeight)
      const emphasized = i === 2 || i === 3
      fitText(doc, values[i], x + 2, y + 0.6, width - 4, rowHeight - 1.2, emphasized ? 11 : 10, emphasized)
      x += width
    }
  }
  return 130 + papers.length * rowHeight
}

async function drawSlip(doc: jsPDF, school: School, sitting: Sitting, student: Candidate, papers: Paper[]) {
  heading(doc, school, sitting, 10, student.seatNumber)
  label(doc, 'Student name', 16, 59)
  fitText(doc, student.studentName, 16, 60, 125, 12, 15)
  label(doc, "Father's name", 16, 77)
  fitText(doc, student.fatherName || '—', 16, 78, 125, 12, 12)
  label(doc, 'GR / Student no.', 16, 95)
  fitText(doc, student.studentCode, 16, 96, student.rollNumber ? 64 : 125, 10, 12)
  if (student.rollNumber) {
    label(doc, 'Roll no.', 85, 95)
    fitText(doc, student.rollNumber, 85, 96, 56, 10, 12)
  }

  const qr = await generateQrBuffer(`EXAM:${student.token}`, { width: 328, margin: 4 })
  doc.addImage(qr, 'PNG', 148, 56, 44, 44, `seat-${student.seatNumber}`, 'FAST')
  doc.setFont('helvetica', 'bold').setTextColor(teal).setFontSize(9)
  doc.text('Scan for attendance', 170, 104, { align: 'center' })

  doc.setDrawColor(rule).setLineWidth(0.2).line(16, 109, 194, 109)
  const bottom = drawTimetable(doc, papers)
  label(doc, 'Invigilator', 16, bottom + 7)
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(muted)
  doc.text('Select the paper and check the student’s identity before scanning this slip.', 42, bottom + 7)
  signatureLine(doc, 'Student signature', 16, bottom + 26, 61)
  signatureLine(doc, 'Authorized signature / school stamp', 120, bottom + 26, 74)
  doc.setDrawColor(ink).setLineWidth(0.35).rect(10, 10, 190, bottom + 27)
}

function attendanceSheet(doc: jsPDF, school: School, sitting: Sitting, candidates: Candidate[]) {
  const present = candidates.filter(candidate => candidate.attendedAt).length
  const includeRoll = candidates.some(candidate => candidate.rollNumber)
  autoTable(doc, {
    margin: { left: 10, right: 10, top: 83, bottom: 29 },
    rowPageBreak: 'avoid',
    theme: 'grid',
    head: [['Seat', 'GR / Student no.', 'Student name', ...(includeRoll ? ['Roll no.'] : []), 'Status', 'Time (PKT)', 'Signature']],
    body: candidates.map(candidate => [
      candidate.seatNumber,
      candidate.studentCode,
      candidate.studentName,
      ...(includeRoll ? [candidate.rollNumber || ''] : []),
      candidate.attendedAt ? 'Present' : 'Unmarked',
      candidate.attendedAt ? timeFormat.format(candidate.attendedAt) : '',
      '',
    ]),
    styles: {
      font: 'helvetica', fontSize: 9, textColor: ink, valign: 'middle',
      minCellHeight: 9.5, cellPadding: 1.8, lineWidth: 0.15, lineColor: rule,
    },
    headStyles: { fontSize: 8.5, fillColor: ink, textColor: '#FFFFFF' },
    columnStyles: {
      0: { cellWidth: 13, fontStyle: 'bold' },
      1: { cellWidth: 29 },
      2: { cellWidth: includeRoll ? 49 : 67 },
      ...(includeRoll ? { 3: { cellWidth: 18 } } : {}),
      [includeRoll ? 4 : 3]: { cellWidth: 24 },
      [includeRoll ? 5 : 4]: { cellWidth: 22 },
      [includeRoll ? 6 : 5]: { cellWidth: 35 },
    },
    willDrawPage() {
      heading(doc, school, sitting, 9)
      schedule(doc, sitting, 50)
      doc.setDrawColor(rule).setLineWidth(0.2).line(10, 71, 200, 71)
      doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(ink)
      doc.text(`Registered   ${candidates.length}`, 16, 78)
      doc.setTextColor(teal).text(`Present   ${present}`, 80, 78)
      doc.setTextColor(ink).text(`Unmarked   ${candidates.length - present}`, 128, 78)
    },
  })

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    signatureLine(doc, 'Invigilator name', 10, 281, 56)
    signatureLine(doc, 'Invigilator signature', 76, 281, 56)
    doc.text(`Page ${page} of ${pages}`, 200, 285, { align: 'right' })
  }
}

export async function renderExamPdf(
  kind: 'slips' | 'sheet',
  school: School,
  sitting: Sitting,
  candidates: Candidate[],
  timetable: Paper[] = [sitting],
): Promise<Uint8Array> {
  const doc = new jsPDF({ format: 'a4', unit: 'mm', compress: true, putOnlyUsedFonts: true })
  doc.setProperties({ title: kind === 'slips' ? 'Exam admission slips' : 'Exam attendance sheet' })
  if (kind === 'sheet') {
    attendanceSheet(doc, school, sitting, candidates)
  } else {
    const papers = (timetable.length ? [...timetable] : [sitting]).sort((a, b) =>
      a.date.getTime() - b.date.getTime() || a.startTime.localeCompare(b.startTime))
    for (const [index, candidate] of candidates.entries()) {
      if (index) doc.addPage()
      await drawSlip(doc, school, sitting, candidate, papers)
    }
  }
  return new Uint8Array(doc.output('arraybuffer'))
}
