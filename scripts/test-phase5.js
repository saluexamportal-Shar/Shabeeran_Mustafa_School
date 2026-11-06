const { PrismaClient } = require('@prisma/client')
const { Pool } = require('pg')
const { PrismaPg } = require('@prisma/adapter-pg')
require('dotenv').config({ path: '.env.local' })
if (!process.env.DATABASE_URL) {
  require('dotenv').config({ path: '.env' })
}

async function runPhase5Tests() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const adapter = new PrismaPg(pool)
  const db = new PrismaClient({ adapter })

  console.log('====================================================')
  console.log('       STARTING PHASE 5 ATTENDANCE TEST SUITE       ')
  console.log('====================================================')

  // 1. Authenticate as admin
  console.log('\n--- 1. Authenticating as Admin ---')
  const csrfRes = await fetch('http://localhost:3001/api/auth/csrf')
  const csrfData = await csrfRes.json()
  const rawCookies = csrfRes.headers.getSetCookie()
  const matchingCookie = rawCookies.find((c) => c.includes(csrfData.csrfToken))

  const loginRes = await fetch('http://localhost:3001/api/auth/callback/credentials', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: matchingCookie.split(';')[0],
    },
    body: new URLSearchParams({
      csrfToken: csrfData.csrfToken,
      username: 'admin',
      password: 'Admin@123',
      redirect: 'false',
    }),
    redirect: 'manual',
  })

  const adminCookies = loginRes.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')

  console.log('Admin login status:', loginRes.status)

  // 2. Fetch or create test students in Section 1
  console.log('\n--- 2. Fetching/ensuring test students in Section 1 ---')
  const { v4: uuidv4 } = require('uuid')

  let studentA = await db.student.findFirst({
    where: { sectionId: 1, deletedAt: null },
    include: { class: true, section: true },
  })

  let studentB = await db.student.findFirst({
    where: { sectionId: 1, deletedAt: null, id: { not: studentA?.id } },
    include: { class: true, section: true },
  })

  if (!studentB && studentA) {
    console.log('Adding second student to Section 1 for comprehensive test suite...')
    studentB = await db.student.create({
      data: {
        studentCode: 'SMS-2026-TEST02',
        name: 'Tariq Mustafa',
        fatherName: 'Ghulam Mustafa',
        rollNumber: '103',
        classId: 1,
        sectionId: 1,
        familyId: studentA.familyId,
        qrToken: uuidv4(),
        dateOfBirth: new Date('2014-05-10'),
        status: 'active',
      },
      include: { class: true, section: true },
    })
  }
  console.log(`Student A: ${studentA.name} (roll: ${studentA.rollNumber}, section: ${studentA.sectionId})`)
  console.log(`Student B: ${studentB.name} (roll: ${studentB.rollNumber}, section: ${studentB.sectionId})`)

  // Use a dedicated test date to avoid conflicting with existing logs
  const testDate = '2026-11-03'
  const attendanceDateObj = new Date(`${testDate}T00:00:00.000Z`)

  // Clear any existing attendance for these students on testDate
  await db.studentAttendance.deleteMany({
    where: {
      sectionId: 1,
      date: attendanceDateObj,
    },
  })

  // 3. Test Student QR Scan
  console.log('\n--- 3. Testing POST /api/attendance/scan (Valid Token) ---')
  const scanRes = await fetch('http://localhost:3001/api/attendance/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
    },
    body: JSON.stringify({
      token: studentA.qrToken,
      sectionId: studentA.sectionId,
      date: testDate,
    }),
  })

  const scanJson = await scanRes.json()
  console.log('Scan Status:', scanRes.status)
  console.log('Scan Response:', scanJson)
  if (!scanJson.success || scanJson.alreadyMarked) {
    console.error('FAIL: QR scan was not marked successfully')
    process.exit(1)
  }

  // 4. Test Duplicate Scan Handling
  console.log('\n--- 4. Testing POST /api/attendance/scan (Duplicate Scan) ---')
  const dupScanRes = await fetch('http://localhost:3001/api/attendance/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
    },
    body: JSON.stringify({
      token: studentA.qrToken,
      sectionId: studentA.sectionId,
      date: testDate,
    }),
  })

  const dupJson = await dupScanRes.json()
  console.log('Duplicate Scan Status:', dupScanRes.status)
  console.log('Duplicate Scan Result:', dupJson.alreadyMarked, dupJson.message)
  if (!dupJson.alreadyMarked) {
    console.error('FAIL: Duplicate scan should be flagged as alreadyMarked: true')
    process.exit(1)
  }

  // 5. Test Wrong Section Warning
  console.log('\n--- 5. Testing POST /api/attendance/scan (Wrong Section Mismatch) ---')
  const wrongSectionRes = await fetch('http://localhost:3001/api/attendance/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
    },
    body: JSON.stringify({
      token: studentA.qrToken,
      sectionId: 9999, // Mismatched section
      date: testDate,
    }),
  })

  const wrongJson = await wrongSectionRes.json()
  console.log('Wrong Section Status:', wrongSectionRes.status)
  console.log('Wrong Section Error:', wrongJson.error)
  if (wrongSectionRes.status !== 400 || !wrongJson.error?.includes('Wrong section')) {
    console.error('FAIL: Expected 400 Bad Request with Wrong Section error')
    process.exit(1)
  }

  // 6. Test Batch "Mark All Unscanned as Absent"
  console.log('\n--- 6. Testing POST /api/attendance (Mark Unscanned as Absent) ---')
  const batchRes = await fetch('http://localhost:3001/api/attendance', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
    },
    body: JSON.stringify({
      sectionId: 1,
      date: testDate,
      action: 'mark_unscanned_absent',
    }),
  })

  const batchJson = await batchRes.json()
  console.log('Batch Mark Absent Status:', batchRes.status)
  console.log('Batch Result:', batchJson)
  if (!batchJson.success) {
    console.error('FAIL: Mark unscanned absent failed')
    process.exit(1)
  }

  // 7. Verify Attendance Grid & Summary
  console.log('\n--- 7. Testing GET /api/attendance (Grid & Summary) ---')
  const gridRes = await fetch(`http://localhost:3001/api/attendance?sectionId=1&date=${testDate}`, {
    headers: { Cookie: adminCookies },
  })
  const gridJson = await gridRes.json()
  console.log('Grid Status:', gridRes.status)
  console.log('Summary:', gridJson.summary)
  console.log(`Total: ${gridJson.summary.total}, Present: ${gridJson.summary.present}, Absent: ${gridJson.summary.absent}, Unmarked: ${gridJson.summary.unmarked}`)
  if (gridJson.summary.unmarked !== 0) {
    console.error('FAIL: After marking absent, unmarked count should be 0')
    process.exit(1)
  }

  // 8. Test Edit Request & Approval Workflow
  console.log('\n--- 8. Testing Edit Request & Approval Workflow ---')
  const studentBRecord = await db.studentAttendance.findUnique({
    where: {
      studentId_date: {
        studentId: studentB.id,
        date: attendanceDateObj,
      },
    },
  })

  if (!studentBRecord) {
    console.error('FAIL: Student B attendance record not found')
    process.exit(1)
  }

  // Admin directly approves / updates record from Absent -> Leave
  const editRes = await fetch('http://localhost:3001/api/attendance/edit-request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
    },
    body: JSON.stringify({
      attendanceId: studentBRecord.id,
      targetStatus: 'Leave',
      reason: 'Medical certificate submitted by guardian',
    }),
  })

  const editJson = await editRes.json()
  console.log('Edit Response Status:', editRes.status)
  console.log('Edit Result:', editJson)
  if (!editJson.success || editJson.record?.status !== 'Leave') {
    console.error('FAIL: Attendance edit adjustment failed')
    process.exit(1)
  }

  // 9. Test Monthly Attendance Report
  console.log('\n--- 9. Testing GET /api/attendance/reports (Monthly) ---')
  const monthlyRes = await fetch(
    `http://localhost:3001/api/attendance/reports?type=monthly&sectionId=1&year=2026&month=11`,
    { headers: { Cookie: adminCookies } }
  )
  const monthlyJson = await monthlyRes.json()
  console.log('Monthly Report Status:', monthlyRes.status)
  console.log(`Report returned ${monthlyJson.rows?.length} student rows`)
  if (!monthlyJson.rows || monthlyJson.rows.length === 0) {
    console.error('FAIL: Monthly report returned empty rows')
    process.exit(1)
  }

  // 10. Test Excel Export for Attendance
  console.log('\n--- 10. Testing GET /api/attendance/reports (Excel Export) ---')
  const excelRes = await fetch(
    `http://localhost:3001/api/attendance/reports?type=monthly&sectionId=1&year=2026&month=11&format=excel`,
    { headers: { Cookie: adminCookies } }
  )
  console.log('Excel Status:', excelRes.status)
  console.log('Content-Type:', excelRes.headers.get('content-type'))
  const excelBuf = await excelRes.arrayBuffer()
  console.log('Excel byteLength:', excelBuf.byteLength)
  if (excelBuf.byteLength < 1000) {
    console.error('FAIL: Excel export returned invalid or too small buffer')
    process.exit(1)
  }

  // 11. Test Early Warning System
  console.log('\n--- 11. Testing GET /api/attendance/reports (Early Warning List) ---')
  const earlyRes = await fetch(
    `http://localhost:3001/api/attendance/reports?type=early_warning&year=2026&month=11`,
    { headers: { Cookie: adminCookies } }
  )
  const earlyJson = await earlyRes.json()
  console.log('Early Warning Status:', earlyRes.status)
  console.log('Early Warning Count:', earlyJson.count)

  // 12. Test Unauthorized Access Guard
  console.log('\n--- 12. Testing Unauthorized Access (No Cookies) ---')
  const unauthRes = await fetch('http://localhost:3001/api/attendance/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: studentA.qrToken }),
  })
  console.log('Unauth Status:', unauthRes.status)
  if (unauthRes.status !== 401) {
    console.error('FAIL: Expected 401 Unauthorized for unauthenticated call')
    process.exit(1)
  }

  console.log('\n====================================================')
  console.log('   ALL PHASE 5 TESTS COMPLETED WITH 100% SUCCESS!   ')
  console.log('====================================================')

  await pool.end()
  process.exit(0)
}

runPhase5Tests().catch((err) => {
  console.error('Test script crashed:', err)
  process.exit(1)
})
