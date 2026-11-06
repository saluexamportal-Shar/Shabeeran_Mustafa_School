const http = require('http')
const https = require('https')

async function runTests() {
  const { PrismaClient } = require('@prisma/client')
  const { Pool } = require('pg')
  const { PrismaPg } = require('@prisma/adapter-pg')
  require('dotenv').config({ path: '.env.local' })
  if (!process.env.DATABASE_URL) {
    require('dotenv').config({ path: '.env' })
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const adapter = new PrismaPg(pool)
  const db = new PrismaClient({ adapter })

  console.log('--- 1. Querying DB for existing student and staff QR tokens ---')
  const student = await db.student.findFirst({
    where: { deletedAt: null },
    include: { class: true, section: true },
  })

  const staff = await db.staff.findFirst({
    where: { deletedAt: null },
  })

  if (!student) {
    console.error('FAIL: No student found with qrToken')
    process.exit(1)
  }
  if (!staff) {
    console.error('FAIL: No staff found with qrToken')
    process.exit(1)
  }

  console.log(`Found student: ${student.name} (roll: ${student.rollNumber}, token: ${student.qrToken})`)
  console.log(`Found staff: ${staff.name} (code: ${staff.staffCode}, token: ${staff.qrToken})`)

  // Login as admin to get session cookie
  console.log('\n--- 2. Authenticating as admin to obtain session cookie ---')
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

  const sessionCookies = loginRes.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')

  console.log('Admin login status:', loginRes.status)
  console.log('Session Cookie present:', sessionCookies.includes('authjs.session-token'))

  // Test 1: Verify student QR token via /api/qr/verify
  console.log('\n--- 3. Testing POST /api/qr/verify for Student ---')
  const verifyStudentRes = await fetch('http://localhost:3001/api/qr/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookies,
    },
    body: JSON.stringify({ token: student.qrToken }),
  })
  const verifyStudentJson = await verifyStudentRes.json()
  console.log('Verify Student Status:', verifyStudentRes.status)
  console.log('Verify Student Result:', verifyStudentJson.valid, verifyStudentJson.type, verifyStudentJson.data?.name)
  if (!verifyStudentJson.valid || verifyStudentJson.data?.name !== student.name) {
    console.error('FAIL: Student QR verification failed')
    process.exit(1)
  }

  // Test 2: Verify staff QR token via /api/qr/verify
  console.log('\n--- 4. Testing POST /api/qr/verify for Staff ---')
  const verifyStaffRes = await fetch('http://localhost:3001/api/qr/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookies,
    },
    body: JSON.stringify({ token: staff.qrToken }),
  })
  const verifyStaffJson = await verifyStaffRes.json()
  console.log('Verify Staff Status:', verifyStaffRes.status)
  console.log('Verify Staff Result:', verifyStaffJson.valid, verifyStaffJson.type, verifyStaffJson.data?.name)
  if (!verifyStaffJson.valid || verifyStaffJson.data?.name !== staff.name) {
    console.error('FAIL: Staff QR verification failed')
    process.exit(1)
  }

  // Test 3: Reissue QR token for student
  console.log('\n--- 5. Testing POST /api/qr/reissue for Student ---')
  const oldStudentToken = student.qrToken
  const reissueRes = await fetch('http://localhost:3001/api/qr/reissue', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookies,
    },
    body: JSON.stringify({
      id: student.id,
      type: 'student',
      reason: 'Physical card misplaced at bus stop',
    }),
  })
  const reissueJson = await reissueRes.json()
  console.log('Reissue Status:', reissueRes.status)
  console.log('Reissue Response:', reissueJson)
  const newToken = reissueJson.record?.qrToken
  if (!newToken || newToken === oldStudentToken) {
    console.error('FAIL: Token reissue did not generate a new token')
    process.exit(1)
  }

  // Test 4: Check old token is now invalidated (404)
  console.log('\n--- 6. Verifying old token returns 404 (invalidated) ---')
  const oldVerifyRes = await fetch('http://localhost:3001/api/qr/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookies,
    },
    body: JSON.stringify({ token: oldStudentToken }),
  })
  console.log('Old Token Verify Status:', oldVerifyRes.status)
  if (oldVerifyRes.status !== 404) {
    console.error('FAIL: Old token was not invalidated!')
    process.exit(1)
  }

  // Test 5: Check new token is valid
  console.log('\n--- 7. Verifying new token returns valid student data ---')
  const newVerifyRes = await fetch('http://localhost:3001/api/qr/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookies,
    },
    body: JSON.stringify({ token: newToken }),
  })
  const newVerifyJson = await newVerifyRes.json()
  console.log('New Token Verify Status:', newVerifyRes.status)
  console.log('New Token Student Name:', newVerifyJson.data?.name)
  if (!newVerifyJson.valid || newVerifyJson.data?.name !== student.name) {
    console.error('FAIL: New token is not valid')
    process.exit(1)
  }

  // Test 6: Generate Student ID Cards PDF
  console.log('\n--- 8. Testing GET /api/qr/cards for Students PDF ---')
  const studentPdfRes = await fetch(`http://localhost:3001/api/qr/cards?type=student&classId=${student.classId}`, {
    headers: { Cookie: sessionCookies },
  })
  console.log('Student PDF Status:', studentPdfRes.status)
  console.log('Content-Type:', studentPdfRes.headers.get('content-type'))
  const studentPdfBuf = await studentPdfRes.arrayBuffer()
  const studentPdfHeader = Buffer.from(studentPdfBuf.slice(0, 5)).toString()
  console.log('PDF Header:', studentPdfHeader, 'Total Bytes:', studentPdfBuf.byteLength)
  if (!studentPdfHeader.startsWith('%PDF') || studentPdfBuf.byteLength < 5000) {
    console.error('FAIL: Invalid student PDF generated')
    process.exit(1)
  }

  // Test 7: Generate Staff ID Cards PDF
  console.log('\n--- 9. Testing GET /api/qr/cards for Staff PDF ---')
  const staffPdfRes = await fetch('http://localhost:3001/api/qr/cards?type=staff', {
    headers: { Cookie: sessionCookies },
  })
  console.log('Staff PDF Status:', staffPdfRes.status)
  console.log('Content-Type:', staffPdfRes.headers.get('content-type'))
  const staffPdfBuf = await staffPdfRes.arrayBuffer()
  const staffPdfHeader = Buffer.from(staffPdfBuf.slice(0, 5)).toString()
  console.log('PDF Header:', staffPdfHeader, 'Total Bytes:', staffPdfBuf.byteLength)
  if (!staffPdfHeader.startsWith('%PDF') || staffPdfBuf.byteLength < 5000) {
    console.error('FAIL: Invalid staff PDF generated')
    process.exit(1)
  }

  console.log('\n=============================================')
  console.log('  ALL PHASE 4 TESTS PASSED SUCCESSFULLY!    ')
  console.log('=============================================')
  await pool.end()
  process.exit(0)
}

runTests().catch((err) => {
  console.error('Test error:', err)
  process.exit(1)
})
