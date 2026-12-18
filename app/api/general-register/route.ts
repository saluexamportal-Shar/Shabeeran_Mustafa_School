import type { Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { MAX_REGISTER_BYTES, parseGeneralRegister, RegisterFormatError } from '@/lib/general-register'
import { requireRole } from '@/lib/permissions'

const filters = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(255).default(''),
  className: z.string().trim().max(128).default(''),
  sectionName: z.string().trim().max(128).default(''),
})

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(req: NextRequest) {
  try {
    await requireRole('admin', 'headmaster')
    const parsed = filters.safeParse(Object.fromEntries(req.nextUrl.searchParams))
    if (!parsed.success) return json({ error: 'Invalid register filters.' }, 400)

    const { page, limit, q, className, sectionName } = parsed.data
    const where: Prisma.GeneralRegisterEntryWhereInput = {}
    if (className) where.className = className
    if (sectionName) where.sectionName = sectionName
    if (q) {
      // Search for literal characters even when a GR number contains a SQL wildcard.
      const match = { contains: q.replace(/[\\_%]/g, '\\$&'), mode: 'insensitive' as const }
      where.OR = [{ grNumber: match }, { studentName: match }, { fatherName: match }]
    }

    const register = db.generalRegisterEntry
    const [rows, total, classes, sections] = await Promise.all([
      register.findMany({ where, orderBy: { id: 'asc' }, skip: (page - 1) * limit, take: limit }),
      register.count({ where }),
      register.groupBy({ by: ['className'], orderBy: { className: 'asc' } }),
      register.groupBy({
        by: ['sectionName'],
        where: className ? { className } : {},
        orderBy: { sectionName: 'asc' },
      }),
    ])
    return json({
      rows, total, page, limit,
      classes: classes.map(item => item.className),
      sections: sections.map(item => item.sectionName),
    })
  } catch (error) {
    if (error instanceof Response) return error
    return json({ error: 'Unable to load the General Register.' }, 500)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole('admin', 'headmaster')
    if (!req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      return json({ error: 'Upload an Excel workbook.' }, 415)
    }
    // Allow for the multipart headers as well as the workbook.
    if (Number(req.headers.get('content-length')) > MAX_REGISTER_BYTES + 65536) {
      return json({ error: 'Workbook exceeds 10 MB.' }, 413)
    }
    const form = await req.formData().catch(() => null)
    const mode = form?.get('mode')
    const file = form?.get('file')
    if (mode !== 'preview' && mode !== 'import') {
      return json({ error: 'Choose preview or import.' }, 400)
    }
    if (!(file instanceof File) || !file.size || !/\.xlsx$/i.test(file.name)) {
      return json({ error: 'Select a non-empty .xlsx workbook.' }, 400)
    }
    if (file.size > MAX_REGISTER_BYTES) return json({ error: 'Workbook exceeds 10 MB.' }, 413)

    // Parse the original spreadsheet again on confirmation. Never trust client-supplied rows.
    const { rows, totalRows, issues, duplicateRows } = await parseGeneralRegister(await file.arrayBuffer())
    const invalid = issues.length - duplicateRows
    let imported = 0
    let ready = 0
    if (mode === 'preview') {
      const existing = await db.generalRegisterEntry.count({
        where: { grNumber: { in: rows.map(entry => entry.data.grNumber) } },
      })
      ready = rows.length - existing
    } else if (rows.length) {
      // The unique GR number also protects concurrent uploads and retries.
      imported = await db.$transaction(async tx => {
        const { count } = await tx.generalRegisterEntry.createMany({
          data: rows.map(entry => entry.data),
          skipDuplicates: true,
        })
        if (count) {
          await tx.auditLog.create({
            data: {
              userId: Number(user.id),
              action: 'IMPORT',
              entityType: 'GeneralRegisterEntry',
              entityId: crypto.randomUUID(),
              newValue: { totalRows, imported: count, invalid, duplicates: totalRows - invalid - count },
            },
          })
        }
        return count
      }, { timeout: 30_000 })
    }

    const duplicates = totalRows - invalid - ready - imported
    return json({ totalRows, ready, imported, duplicates, invalid, issues: issues.slice(0, 50) })
  } catch (error) {
    if (error instanceof Response) return error
    if (error instanceof RegisterFormatError) return json({ error: error.message }, 400)
    return json({ error: 'Unable to process the General Register workbook.' }, 500)
  }
}
