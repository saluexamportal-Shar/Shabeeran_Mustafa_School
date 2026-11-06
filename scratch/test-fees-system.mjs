import { strict as assert } from 'node:assert'

const BASE_URL = 'http://localhost:3001'

async function login(username, password) {
  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`)
  const { csrfToken } = await csrfRes.json()
  const rawSetCookie = csrfRes.headers.getSetCookie ? csrfRes.headers.getSetCookie() : [csrfRes.headers.get('set-cookie') || '']
  const csrfCookie = rawSetCookie.filter((c) => c.includes('csrf-token')).pop().split(';')[0]

  const params = new URLSearchParams()
  params.append('username', username)
  params.append('password', password)
  params.append('csrfToken', csrfToken)
  params.append('json', 'true')

  const loginRes = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: csrfCookie,
    },
    body: params.toString(),
    redirect: 'manual',
  })

  const loginSetCookies = loginRes.headers.getSetCookie
    ? loginRes.headers.getSetCookie()
    : [loginRes.headers.get('set-cookie') || '']
  const sessionTokenCookie = loginSetCookies
    .map((c) => c.split(';')[0])
    .find((c) => c.includes('authjs.session-token') || c.includes('next-auth.session-token'))

  return sessionTokenCookie
}

async function runTests() {
  console.log('--- STARTING FEES MANAGEMENT SYSTEM VERIFICATION ---')

  // 1. Authenticate as Headmaster
  console.log('\n[1] Testing Headmaster Authentication...')
  const hmCookie = await login('headmaster', 'Head@123')
  assert(hmCookie, 'Headmaster login failed')
  console.log('✓ Headmaster logged in successfully.')

  // 2. Headmaster fetches Fee Structure
  console.log('\n[2] Headmaster fetching Fee Structure...')
  const structRes = await fetch(`${BASE_URL}/api/fees/structure?academicYear=2026-27`, {
    headers: { Cookie: hmCookie },
  })
  assert.equal(structRes.status, 200, 'Structure fetch should return 200')
  const structData = await structRes.json()
  assert(Array.isArray(structData.feeStructures), 'Should return feeStructures array')
  console.log(`✓ Headmaster retrieved ${structData.feeStructures.length} class fee structures.`)
  const firstStruct = structData.feeStructures[0]
  console.log(`  Sample: Class "${firstStruct.className}" (${firstStruct.classGroup}) - Monthly: PKR ${firstStruct.monthlyFee}, Lab: PKR ${firstStruct.labFee}`)

  // 3. Headmaster updates Fee Structure for Class 1 (Primary Wing)
  console.log('\n[3] Headmaster updating Fee Structure for Class 1...')
  const updateStructRes = await fetch(`${BASE_URL}/api/fees/structure`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: hmCookie,
    },
    body: JSON.stringify({
      classId: firstStruct.classId,
      classGroup: 'Primary Wing (Prep - 5th)',
      monthlyFee: 1800,
      admissionFee: 600,
      examFee: 350,
      labFee: 150,
      sportsFee: 100,
      lateFine: 120,
      academicYear: '2026-27',
    }),
  })
  assert.equal(updateStructRes.status, 200, 'Structure update should return 200')
  const updatedStructData = await updateStructRes.json()
  assert.equal(updatedStructData.success, true, 'Structure update should succeed')
  console.log(`✓ Headmaster updated fee structure for Class 1: Monthly PKR ${updatedStructData.structure.monthlyFee}`)

  // 4. Headmaster fetches Ledger & adjusts a fee record with mandatory reason
  console.log('\n[4] Headmaster fetching Fee Ledger...')
  const ledgerRes = await fetch(`${BASE_URL}/api/fees?month=11&academicYear=2026-27`, {
    headers: { Cookie: hmCookie },
  })
  assert.equal(ledgerRes.status, 200, 'Ledger fetch should return 200')
  const ledgerData = await ledgerRes.json()
  assert(Array.isArray(ledgerData.records), 'Ledger records should be array')
  assert(ledgerData.records.length > 0, 'There should be fee records in ledger')
  const targetRecord = ledgerData.records[0]
  console.log(`✓ Headmaster found record ID ${targetRecord.id} for student "${targetRecord.student.name}".`)

  console.log('\n[5] Headmaster authorizing fee adjustment & concession with mandatory reason...')
  const adjustRes = await fetch(`${BASE_URL}/api/fees`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: hmCookie,
    },
    body: JSON.stringify({
      action: 'adjust_fee',
      id: targetRecord.id,
      monthlyFee: 1750,
      discount: 250,
      fine: 50,
      reason: 'HM Discretionary Merit Scholarship',
    }),
  })
  assert.equal(adjustRes.status, 200, 'Fee adjustment should return 200')
  const adjustData = await adjustRes.json()
  assert.equal(adjustData.success, true, 'Adjustment should succeed')
  assert.equal(adjustData.record.adjustmentReason, 'HM Discretionary Merit Scholarship', 'Reason should be recorded')
  console.log(`✓ Fee adjusted successfully! Reason: "${adjustData.record.adjustmentReason}", Total Due: PKR ${adjustData.record.totalDue}, Balance: PKR ${adjustData.record.balance}`)

  // 5. Authenticate as Accountant
  console.log('\n[6] Testing Accountant Authentication & Role Guard Enforcement...')
  const acctCookie = await login('accountant', 'Acct@123')
  assert(acctCookie, 'Accountant login failed')
  console.log('✓ Accountant logged in.')

  // 6. Accountant attempts to update fee structure -> MUST FAIL (403 Forbidden)
  console.log('\n[7] Testing Accountant attempting to update Fee Structure (MUST be 403 Forbidden)...')
  const acctStructRes = await fetch(`${BASE_URL}/api/fees/structure`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: acctCookie,
    },
    body: JSON.stringify({
      classId: firstStruct.classId,
      monthlyFee: 9999,
      academicYear: '2026-27',
    }),
  })
  assert.equal(acctStructRes.status, 403, 'Accountant must be rejected with 403 Forbidden')
  console.log('✓ Security Guard Verified: Accountant rejected from updating Fee Structure with 403 Forbidden.')

  // 7. Accountant attempts to adjust student fee record -> MUST FAIL (403 Forbidden)
  console.log('\n[8] Testing Accountant attempting to adjust student fee record (MUST be 403 Forbidden)...')
  const acctAdjustRes = await fetch(`${BASE_URL}/api/fees`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: acctCookie,
    },
    body: JSON.stringify({
      action: 'adjust_fee',
      id: targetRecord.id,
      monthlyFee: 100,
      reason: 'Unauthorized accountant discount',
    }),
  })
  assert.equal(acctAdjustRes.status, 403, 'Accountant fee adjustment must be rejected with 403 Forbidden')
  console.log('✓ Security Guard Verified: Accountant rejected from fee adjustment with 403 Forbidden.')

  // 8. Accountant records a payment -> ALLOWED (200 OK)
  console.log('\n[9] Testing Accountant recording fee payment (ALLOWED)...')
  const payRes = await fetch(`${BASE_URL}/api/fees/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: acctCookie,
    },
    body: JSON.stringify({
      familyId: targetRecord.familyId,
      amount: 1000,
      paymentMode: 'Cash',
      paymentDate: new Date().toISOString().split('T')[0],
      notes: 'Fee payment received at counter',
    }),
  })
  assert.equal(payRes.status, 200, 'Payment recording should succeed with 200')
  const payData = await payRes.json()
  assert(payData.receiptNumber, 'Receipt number must be generated')
  console.log(`✓ Accountant recorded payment successfully! Receipt #${payData.receiptNumber}, Allocations: ${payData.allocations?.length || 1}`)

  // 9. 3-Copy Bank Challan PDF verification
  console.log('\n[10] Testing 3-Copy Bank Challan PDF generation...')
  const challanRes = await fetch(
    `${BASE_URL}/api/fees/challan/pdf?familyId=${targetRecord.familyId}&month=11&academicYear=2026-27`,
    {
      headers: { Cookie: acctCookie },
    }
  )
  assert.equal(challanRes.status, 200, 'Challan PDF should return 200')
  assert.equal(challanRes.headers.get('content-type'), 'application/pdf', 'Must return PDF')
  console.log('✓ 3-Copy Bank Challan PDF generated successfully (application/pdf).')

  console.log('\n======================================================')
  console.log('🎉 ALL FEES MANAGEMENT SYSTEM VERIFICATIONS PASSED 100%!')
  console.log('======================================================\n')
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err)
  process.exit(1)
})
