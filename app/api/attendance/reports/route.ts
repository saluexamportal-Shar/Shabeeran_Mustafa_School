import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { db } from '@/lib/db'
import ExcelJS from 'exceljs'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()

    if (
      user.role !== 'admin' &&
      user.role !== 'headmaster' &&
      user.role !== 'teacher' &&
      user.role !== 'accountant'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const reportType = searchParams.get('type') || 'monthly'
    const classIdParam = searchParams.get('classId')
    const sectionIdParam = searchParams.get('sectionId')
    const format = searchParams.get('format')

    const now = new Date()
    const year = parseInt(searchParams.get('year') || String(now.getFullYear()))
    const month = parseInt(searchParams.get('month') || String(now.getMonth() + 1)) // 1-12

    const startDate = new Date(Date.UTC(year, month - 1, 1))
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999))

    // ─── 1. Monthly Attendance Report per Student ───
    if (reportType === 'monthly') {
      if (!sectionIdParam) {
        return NextResponse.json({ error: 'sectionId is required for monthly report' }, { status: 400 })
      }

      const sectionId = parseInt(sectionIdParam)
      const section = await db.section.findUnique({
        where: { id: sectionId },
        include: { class: true },
      })

      if (!section) {
        return NextResponse.json({ error: 'Section not found' }, { status: 404 })
      }

      // Teacher assignment check
      if (user.role === 'teacher' && user.staffId) {
        const isClassTeacher = section.classTeacherId === user.staffId
        if (!isClassTeacher) {
          const hasAssignment = await db.teacherAssignment.findFirst({
            where: { staffId: user.staffId, sectionId },
          })
          if (!hasAssignment) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
          }
        }
      }

      const students = await db.student.findMany({
        where: { sectionId, deletedAt: null, status: 'active' },
        include: {
          family: { select: { parentName: true, whatsAppNumber: true } },
        },
        orderBy: { rollNumber: 'asc' },
      })

      const attendances = await db.studentAttendance.findMany({
        where: {
          sectionId,
          date: { gte: startDate, lte: endDate },
        },
        orderBy: { date: 'asc' },
      })

      // Aggregate stats per student
      const studentMap = new Map<number, {
        present: number
        late: number
        absent: number
        leave: number
        holiday: number
        dailyMap: Record<number, string>
      }>()

      for (const s of students) {
        studentMap.set(s.id, {
          present: 0,
          late: 0,
          absent: 0,
          leave: 0,
          holiday: 0,
          dailyMap: {},
        })
      }

      for (const att of attendances) {
        const entry = studentMap.get(att.studentId)
        if (entry) {
          const dayNum = att.date.getUTCDate()
          entry.dailyMap[dayNum] = att.status
          if (att.status === 'Present') entry.present++
          else if (att.status === 'Late') entry.late++
          else if (att.status === 'Absent') entry.absent++
          else if (att.status === 'Leave') entry.leave++
          else if (att.status === 'Holiday') entry.holiday++
        }
      }

      const reportRows = students.map((s) => {
        const stats = studentMap.get(s.id)!
        const attended = stats.present + stats.late
        const workingDays = stats.present + stats.late + stats.absent + stats.leave
        const percentage = workingDays > 0 ? Math.round((attended / workingDays) * 100) : 100
        const isEarlyWarning = percentage < 75

        return {
          id: s.id,
          studentCode: s.studentCode,
          name: s.name,
          fatherName: s.fatherName,
          rollNumber: s.rollNumber,
          parentName: s.family?.parentName || '-',
          whatsAppNumber: s.family?.whatsAppNumber || '-',
          present: stats.present,
          late: stats.late,
          absent: stats.absent,
          leave: stats.leave,
          attended,
          workingDays,
          percentage,
          isEarlyWarning,
          dailyMap: stats.dailyMap,
        }
      })

      // Excel export if requested
      if (format === 'excel') {
        const workbook = new ExcelJS.Workbook()
        const worksheet = workbook.addWorksheet(`${section.class.name}-${section.name} ${year}-${month}`)

        worksheet.columns = [
          { header: 'Roll #', key: 'rollNumber', width: 8 },
          { header: 'Student Name', key: 'name', width: 22 },
          { header: "Father's Name", key: 'fatherName', width: 20 },
          { header: 'Present', key: 'present', width: 10 },
          { header: 'Late', key: 'late', width: 8 },
          { header: 'Absent', key: 'absent', width: 8 },
          { header: 'Leave', key: 'leave', width: 8 },
          { header: 'Total Days', key: 'workingDays', width: 12 },
          { header: 'Attendance %', key: 'percentage', width: 14 },
          { header: 'Status', key: 'statusFlag', width: 16 },
        ]

        worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
        worksheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF1E293B' },
        }

        reportRows.forEach((r) => {
          const row = worksheet.addRow({
            rollNumber: r.rollNumber,
            name: r.name,
            fatherName: r.fatherName,
            present: r.present,
            late: r.late,
            absent: r.absent,
            leave: r.leave,
            workingDays: r.workingDays,
            percentage: `${r.percentage}%`,
            statusFlag: r.isEarlyWarning ? 'WARNING (<75%)' : 'Good',
          })

          if (r.isEarlyWarning) {
            row.getCell('percentage').fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFEE2E2' },
            }
            row.getCell('statusFlag').font = { color: { argb: 'FFDC2626' }, bold: true }
          }
        })

        const buffer = await workbook.xlsx.writeBuffer()
        return new Response(buffer, {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="Attendance-${section.class.name}-${section.name}-${year}-${month}.xlsx"`,
          },
        })
      }

      return NextResponse.json({
        year,
        month,
        className: section.class.name,
        sectionName: section.name,
        daysInMonth: endDate.getUTCDate(),
        rows: reportRows,
      })
    }

    // ─── 2. Early Warning System (<75% attendance) ───
    if (reportType === 'early_warning') {
      const where: Record<string, unknown> = { deletedAt: null, status: 'active' }
      if (classIdParam) where.classId = parseInt(classIdParam)
      if (sectionIdParam) where.sectionId = parseInt(sectionIdParam)

      const students = await db.student.findMany({
        where,
        include: {
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          family: { select: { parentName: true, whatsAppNumber: true } },
        },
        orderBy: [{ classId: 'asc' }, { sectionId: 'asc' }, { rollNumber: 'asc' }],
      })

      const studentIds = students.map((s) => s.id)
      const attendances = await db.studentAttendance.findMany({
        where: {
          studentId: { in: studentIds },
          date: { gte: startDate, lte: endDate },
        },
      })

      const statsMap = new Map<number, { present: number; late: number; absent: number; leave: number }>()
      for (const id of studentIds) {
        statsMap.set(id, { present: 0, late: 0, absent: 0, leave: 0 })
      }

      for (const att of attendances) {
        const s = statsMap.get(att.studentId)
        if (s) {
          if (att.status === 'Present') s.present++
          else if (att.status === 'Late') s.late++
          else if (att.status === 'Absent') s.absent++
          else if (att.status === 'Leave') s.leave++
        }
      }

      const warningList = students
        .map((s) => {
          const stats = statsMap.get(s.id)!
          const attended = stats.present + stats.late
          const totalDays = stats.present + stats.late + stats.absent + stats.leave
          const percentage = totalDays > 0 ? Math.round((attended / totalDays) * 100) : 100

          return {
            studentId: s.id,
            studentCode: s.studentCode,
            name: s.name,
            fatherName: s.fatherName,
            rollNumber: s.rollNumber,
            className: s.class.name,
            sectionName: s.section.name,
            parentName: s.family?.parentName || 'Parent',
            whatsAppNumber: s.family?.whatsAppNumber || null,
            totalDays,
            attended,
            absent: stats.absent,
            percentage,
          }
        })
        .filter((s) => s.totalDays >= 3 && s.percentage < 75)
        .sort((a, b) => a.percentage - b.percentage)

      return NextResponse.json({
        year,
        month,
        count: warningList.length,
        students: warningList,
      })
    }

    // ─── 3. Habitual Absentees (>= 3 consecutive or >= 5 absences in last 30 days) ───
    if (reportType === 'habitual_absentee') {
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

      const where: Record<string, unknown> = { deletedAt: null, status: 'active' }
      if (classIdParam) where.classId = parseInt(classIdParam)
      if (sectionIdParam) where.sectionId = parseInt(sectionIdParam)

      const students = await db.student.findMany({
        where,
        include: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          family: { select: { parentName: true, whatsAppNumber: true } },
        },
      })

      const studentIds = students.map((s) => s.id)
      const attendances = await db.studentAttendance.findMany({
        where: {
          studentId: { in: studentIds },
          date: { gte: thirtyDaysAgo },
        },
        orderBy: [{ studentId: 'asc' }, { date: 'asc' }],
      })

      const studentAttendanceMap = new Map<number, (typeof attendances)>()
      for (const att of attendances) {
        if (!studentAttendanceMap.has(att.studentId)) {
          studentAttendanceMap.set(att.studentId, [])
        }
        studentAttendanceMap.get(att.studentId)!.push(att)
      }

      const habitualList = []

      for (const s of students) {
        const records = studentAttendanceMap.get(s.id) || []
        let maxConsecutiveAbsent = 0
        let currentConsecutiveAbsent = 0
        let totalAbsent = 0

        for (const r of records) {
          if (r.status === 'Absent') {
            totalAbsent++
            currentConsecutiveAbsent++
            if (currentConsecutiveAbsent > maxConsecutiveAbsent) {
              maxConsecutiveAbsent = currentConsecutiveAbsent
            }
          } else {
            currentConsecutiveAbsent = 0
          }
        }

        if (maxConsecutiveAbsent >= 3 || totalAbsent >= 5) {
          habitualList.push({
            studentId: s.id,
            studentCode: s.studentCode,
            name: s.name,
            fatherName: s.fatherName,
            rollNumber: s.rollNumber,
            className: s.class.name,
            sectionName: s.section.name,
            parentName: s.family?.parentName || '-',
            whatsAppNumber: s.family?.whatsAppNumber || null,
            maxConsecutiveAbsent,
            totalAbsentInLast30Days: totalAbsent,
            totalRecords: records.length,
          })
        }
      }

      return NextResponse.json({
        count: habitualList.length,
        students: habitualList.sort((a, b) => b.maxConsecutiveAbsent - a.maxConsecutiveAbsent),
      })
    }

    // ─── 4. Class-wise Daily/Monthly Summary ───
    if (reportType === 'class_summary') {
      const sections = await db.section.findMany({
        include: { class: true },
        orderBy: [{ classId: 'asc' }, { name: 'asc' }],
      })

      const attendances = await db.studentAttendance.findMany({
        where: {
          date: { gte: startDate, lte: endDate },
        },
      })

      const sectionStats = sections.map((sec) => {
        const secAtt = attendances.filter((a) => a.sectionId === sec.id)
        const present = secAtt.filter((a) => a.status === 'Present').length
        const late = secAtt.filter((a) => a.status === 'Late').length
        const absent = secAtt.filter((a) => a.status === 'Absent').length
        const leave = secAtt.filter((a) => a.status === 'Leave').length
        const total = present + late + absent + leave
        const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0

        return {
          sectionId: sec.id,
          className: sec.class.name,
          sectionName: sec.name,
          present,
          late,
          absent,
          leave,
          total,
          attendanceRate: rate,
        }
      })

      return NextResponse.json({
        year,
        month,
        sections: sectionStats,
      })
    }

    return NextResponse.json({ error: 'Invalid report type' }, { status: 400 })
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Error generating attendance report:', error)
    return NextResponse.json({ error: 'Internal server error generating attendance report' }, { status: 500 })
  }
}

