/**
 * Seed script — Govt. Boys High School Thari Mirwah
 * Usage: npx prisma db seed
 *
 * Creates:
 *  - School settings
 *  - An administrator and optional staff accounts with temporary passwords
 *  - Sample classes and sections
 */

import { db as prisma } from '../lib/db'
import { SCHOOL_ADDRESS, SCHOOL_NAME } from '../lib/school'
import type { StaffRole } from '../lib/staff-roles'
import bcrypt from 'bcryptjs'

const staffAccounts = [
  { username: 'admin', role: 'admin', env: 'SEED_ADMIN_PASSWORD' },
  { username: 'headmaster', role: 'headmaster', env: 'SEED_HEADMASTER_PASSWORD' },
  { username: 'accountant', role: 'accountant', env: 'SEED_ACCOUNTANT_PASSWORD' },
  { username: 'teacher', role: 'teacher', env: 'SEED_TEACHER_PASSWORD' },
  { username: 'teacher.demo', role: 'teacher', env: 'SEED_TEACHER_DEMO_PASSWORD' },
  { username: 'marker', role: 'attendanceMarker', env: 'SEED_MARKER_PASSWORD' },
  { username: 'firstlogin.demo', role: 'teacher', env: 'SEED_FIRSTLOGIN_PASSWORD' },
] satisfies { username: string; role: StaffRole; env: string }[]

async function prepareStaffAccounts() {
  const existing = await prisma.user.findMany({
    where: { username: { in: staffAccounts.map(account => account.username) } },
    select: { username: true },
  })
  const existingNames = new Set(existing.map(account => account.username))
  const accounts = []
  for (const { username, role, env } of staffAccounts) {
    if (existingNames.has(username)) continue
    const password = process.env[env]
    if (!password && role !== 'admin') continue
    if (!password || password.length < 8 || bcrypt.truncates(password)) {
      console.error(`Set ${env} to a temporary password of at least 8 characters and at most 72 UTF-8 bytes.`)
      throw new Error('Invalid seed configuration')
    }
    accounts.push({ username, role, passwordHash: await bcrypt.hash(password, 12) })
  }
  return accounts
}

async function main() {
  console.log('🌱 Seeding database…')
  const accounts = await prepareStaffAccounts()

  // ── School Settings ──────────────────────────────────────────────────
  await prisma.schoolSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      name: SCHOOL_NAME,
      address: SCHOOL_ADDRESS,
      phone: '+92-300-0000000',
      email: 'gbhstharimirwah@gmail.com',
      academicYear: '2026-27',
      attendanceCutoffTime: '08:30',
      monthlyLeaveQuota: 2,
      yearlyLeaveQuota: 20,
    },
  })

  // ── Users ────────────────────────────────────────────────────────────
  for (const account of accounts) {
    await prisma.user.upsert({
      where: { username: account.username },
      update: {},
      create: { ...account, mustChangePassword: true },
    })
    console.log(`  ✓ Staff account: ${account.username} (${account.role})`)
  }

  // ── Sample Classes ───────────────────────────────────────────────────
  const classes = [
    { name: 'Prep', displayOrder: 1 },
    { name: '1st',  displayOrder: 2 },
    { name: '2nd',  displayOrder: 3 },
    { name: '3rd',  displayOrder: 4 },
    { name: '4th',  displayOrder: 5 },
    { name: '5th',  displayOrder: 6 },
    { name: '6th',  displayOrder: 7 },
    { name: '7th',  displayOrder: 8 },
    { name: '8th',  displayOrder: 9 },
  ]

  for (const cls of classes) {
    const createdClass = await prisma.class.upsert({
      where: { name: cls.name },
      update: {},
      create: cls,
    })

    // Create sections A, B, C for each class
    for (const sectionName of ['A', 'B', 'C']) {
      await prisma.section.upsert({
        where: { classId_name: { classId: createdClass.id, name: sectionName } },
        update: {},
        create: { classId: createdClass.id, name: sectionName },
      })
    }

    console.log(`  ✓ Class: ${cls.name} (sections A, B, C)`)
  }

  // ── Sample Subjects ──────────────────────────────────────────────────
  const subjects = ['English', 'Urdu', 'Mathematics', 'Science', 'Social Studies',
    'Islamiyat', 'Computer', 'Drawing', 'Physical Education']

  for (const name of subjects) {
    await prisma.subject.upsert({ where: { name }, update: {}, create: { name } })
  }
  console.log(`  ✓ ${subjects.length} subjects created`)

  console.log('\n✅ Seed complete!\n')
}

main()
  .catch(() => {
    console.error('School database seed failed.')
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())

