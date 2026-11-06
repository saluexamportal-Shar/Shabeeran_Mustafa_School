/**
 * Academic Examination & Grading Engine
 * Computes percentages, official grades, remarks, class positions, and gazette summaries.
 */

export interface GradeResult {
  percentage: number
  grade: string
  remark: string
  isPassing: boolean
}

/**
 * Calculates grade and performance remark based on Sindh Board / Secondary School standard scale.
 */
export function calculateGrade(obtainedMarks: number, maxMarks: number): GradeResult {
  if (!maxMarks || maxMarks <= 0) {
    return { percentage: 0, grade: 'F', remark: 'Invalid Max Marks', isPassing: false }
  }

  const rawPercent = (obtainedMarks / maxMarks) * 100
  const percentage = Math.round(rawPercent * 10) / 10 // 1 decimal place

  if (percentage >= 80) {
    return { percentage, grade: 'A-1', remark: 'Exceptional (First Division with Distinction)', isPassing: true }
  }
  if (percentage >= 70) {
    return { percentage, grade: 'A', remark: 'Excellent (First Division)', isPassing: true }
  }
  if (percentage >= 60) {
    return { percentage, grade: 'B', remark: 'Very Good (First Division)', isPassing: true }
  }
  if (percentage >= 50) {
    return { percentage, grade: 'C', remark: 'Good (Second Division)', isPassing: true }
  }
  if (percentage >= 40) {
    return { percentage, grade: 'D', remark: 'Fair (Third Division / Pass)', isPassing: true }
  }
  if (percentage >= 33) {
    return { percentage, grade: 'E', remark: 'Satisfactory (Pass)', isPassing: true }
  }
  return { percentage, grade: 'F', remark: 'Needs Improvement (Failed)', isPassing: false }
}

export interface StudentRankedRecord {
  studentId: number
  studentName: string
  rollNumber: string
  studentCode: string
  sectionName: string
  subjectMarks: Record<number, { obtained: number; max: number; grade: string }>
  totalMaxMarks: number
  totalObtainedMarks: number
  percentage: number
  grade: string
  remark: string
  position: number
  isPassing: boolean
}

/**
 * Computes class rankings based on total obtained marks.
 * Handles ties by granting shared positions (e.g. 1st, 2nd, 2nd, 4th).
 */
export function computeClassRankings(students: {
  studentId: number
  studentName: string
  rollNumber: string
  studentCode: string
  sectionName: string
  subjectMarks: Record<number, { obtained: number; max: number; grade: string }>
  totalMaxMarks: number
  totalObtainedMarks: number
}[]): StudentRankedRecord[] {
  // Sort descending by total obtained marks, tie-break by roll number
  const sorted = [...students].sort((a, b) => {
    if (b.totalObtainedMarks !== a.totalObtainedMarks) {
      return b.totalObtainedMarks - a.totalObtainedMarks
    }
    return a.rollNumber.localeCompare(b.rollNumber)
  })

  let currentRank = 1
  return sorted.map((student, idx) => {
    if (idx > 0 && student.totalObtainedMarks < sorted[idx - 1].totalObtainedMarks) {
      currentRank = idx + 1
    }

    const { percentage, grade, remark, isPassing } = calculateGrade(
      student.totalObtainedMarks,
      student.totalMaxMarks
    )

    return {
      ...student,
      percentage,
      grade,
      remark,
      position: currentRank,
      isPassing,
    }
  })
}

/**
 * Ordinal helper (1st, 2nd, 3rd, 4th, etc.)
 */
export function getOrdinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

