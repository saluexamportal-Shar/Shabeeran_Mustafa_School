/**
 * Seed script — Shabeeran Mustafa School Management Portal
 * Usage: npx prisma db seed
 *
 * Creates:
 *  - School settings
 *  - Demo accounts for all roles, including one first-login test account
 *  - Sample classes and sections
 */

import { db as prisma } from '../lib/db'
import bcrypt from 'bcryptjs'

async function hashPw(plain: string) {
  return bcrypt.hash(plain, 12)
}

async function main() {
  console.log('🌱 Seeding database…')

  // ── School Settings ──────────────────────────────────────────────────
  await prisma.schoolSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      name: 'Shabeeran Mustafa School Bhudal Abad',
      address: 'Bhudal Abad, Thari Mirwah, Khairpur, Sindh, Pakistan',
      phone: '+92-300-0000000',
      email: 'gbhstharimirwah@gmail.com',
      academicYear: '2026-27',
      attendanceCutoffTime: '08:30',
      monthlyLeaveQuota: 2,
      yearlyLeaveQuota: 20,
    },
  })

  // ── Users ────────────────────────────────────────────────────────────
  const users = [
    { username: 'admin',           role: 'admin'            as const, password: 'Admin@123',   mustChange: false },
    { username: 'headmaster',      role: 'headmaster'       as const, password: 'Head@123',    mustChange: false },
    { username: 'accountant',      role: 'accountant'       as const, password: 'Acct@123',    mustChange: false },
    { username: 'teacher',         role: 'teacher'          as const, password: 'Teacher@123', mustChange: false },
    { username: 'teacher.demo',    role: 'teacher'          as const, password: 'Teacher@123', mustChange: false },
    { username: 'parent',          role: 'parent'           as const, password: 'Parent@123',  mustChange: false },
    { username: 'student',         role: 'student'          as const, password: 'Student@123', mustChange: false },
    { username: 'marker',          role: 'attendanceMarker' as const, password: 'Marker@123',  mustChange: false },
    { username: 'firstlogin.demo', role: 'teacher'          as const, password: 'Change@123',  mustChange: true },
  ]

  for (const u of users) {
    const passwordHash = await hashPw(u.password)
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        role: u.role,
        passwordHash,
        mustChangePassword: u.mustChange,
      },
    })
    console.log(`  ✓ User: ${u.username} (${u.role})`)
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
  console.log('Initial demo credentials (existing passwords are preserved)')
  users.forEach((u) => console.log(`  ${u.username.padEnd(18)} / ${u.password}`))
  console.log('\nUse firstlogin.demo to test the required password change.')
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e)
    prisma.$disconnect()
    process.exit(1)
  })

