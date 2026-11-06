import { format, differenceInYears } from 'date-fns'

// Constants
export const MONTHS = [
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
    'January',
    'February',
    'March',
]

export const CLASSES = ['Prep', '1', '2', '3', '4', '5', '6', '7', '8']

export const SECTIONS = ['A', 'B', 'C', 'D']

export const PAYMENT_MODES = ['Cash', 'Online', 'Cheque', 'UPI']

export const EXAM_TERMS = ['Mid-Term', 'Final-Term']

export const SUBJECTS: { [key: string]: string[] } = {
    Prep: ['English', 'Hindi', 'Mathematics', 'EVS', 'Drawing'],
    '1': ['English', 'Hindi', 'Mathematics', 'EVS', 'Drawing'],
    '2': ['English', 'Hindi', 'Mathematics', 'EVS', 'Drawing'],
    '3': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Studies', 'Computer'],
    '4': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Studies', 'Computer'],
    '5': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Studies', 'Computer'],
    '6': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Studies', 'Computer', 'Sanskrit'],
    '7': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Studies', 'Computer', 'Sanskrit'],
    '8': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Studies', 'Computer', 'Sanskrit'],
}

// Helper functions
export function generateFamilyCode(existingCodes: string[]): string {
    if (existingCodes.length === 0) {
        return 'FAM-001'
    }

    // Handle both FAM001 and FAM-001 formats
    const numbers = existingCodes
        .map((code) => {
            const cleaned = code.replace(/^FAM-?/, '')
            return parseInt(cleaned)
        })
        .filter((num) => !isNaN(num))

    const maxNumber = Math.max(...numbers, 0)
    const nextNumber = maxNumber + 1

    // Cap at 150
    if (nextNumber > 150) {
        throw new Error('Maximum family limit (150) reached')
    }

    return `FAM-${String(nextNumber).padStart(3, '0')}`
}

export function generateStudentCode(existingCodes: string[]): string {
    if (existingCodes.length === 0) {
        return 'STU001'
    }

    const numbers = existingCodes
        .map((code) => parseInt(code.replace('STU', '')))
        .filter((num) => !isNaN(num))

    const maxNumber = Math.max(...numbers, 0)
    const nextNumber = maxNumber + 1

    return `STU${String(nextNumber).padStart(3, '0')}`
}

export function generateReceiptNumber(existingReceipts: string[]): string {
    const now = new Date()
    const yearMonth = format(now, 'yyMM')
    const prefix = `REC${yearMonth}`

    const currentMonthReceipts = existingReceipts.filter((receipt) =>
        receipt.startsWith(prefix)
    )

    if (currentMonthReceipts.length === 0) {
        return `${prefix}0001`
    }

    const numbers = currentMonthReceipts
        .map((receipt) => parseInt(receipt.slice(-4)))
        .filter((num) => !isNaN(num))

    const maxNumber = Math.max(...numbers, 0)
    const nextNumber = maxNumber + 1

    return `${prefix}${String(nextNumber).padStart(4, '0')}`
}

export function calculateMonthlyFee(studentClass: string): number {
    const lowerFeeClasses = ['Prep', '1', '2']
    return lowerFeeClasses.includes(studentClass) ? 1000 : 1500
}

export function getAcademicYear(date: Date = new Date()): string {
    const month = date.getMonth()
    const year = date.getFullYear()

    // Academic year starts in April (month 3 in 0-indexed)
    if (month >= 3) {
        return `${year}-${String(year + 1).slice(-2)}`
    } else {
        return `${year - 1}-${String(year).slice(-2)}`
    }
}

export function formatDate(date: Date | string): string {
    const dateObj = typeof date === 'string' ? new Date(date) : date
    return format(dateObj, 'dd/MM/yyyy')
}

export function calculateAge(dateOfBirth: Date | string): number {
    const dobDate = typeof dateOfBirth === 'string' ? new Date(dateOfBirth) : dateOfBirth
    return differenceInYears(new Date(), dobDate)
}

export function calculateGrade(obtainedMarks: number, maxMarks: number): string {
    const percentage = (obtainedMarks / maxMarks) * 100

    if (percentage >= 90) return 'A+'
    if (percentage >= 80) return 'A'
    if (percentage >= 70) return 'B'
    if (percentage >= 60) return 'C'
    if (percentage >= 50) return 'D'
    return 'F'
}

export function calculatePercentage(obtainedMarks: number, maxMarks: number): number {
    return Math.round((obtainedMarks / maxMarks) * 100 * 100) / 100
}

export function isPassGrade(grade: string): boolean {
    return grade !== 'F'
}
