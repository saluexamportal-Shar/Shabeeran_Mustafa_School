/**
 * WhatsApp Template Registry & Interpolation Engine
 * Supports bilingual (English and Urdu Nastaliq) templates.
 */

import { SCHOOL_NAME, SCHOOL_NAME_UR } from '../school'

export type TemplateLanguage = 'EN' | 'UR'

export interface TemplateDefinition {
  key: string
  name: string
  description: string
  category: 'FEES' | 'ATTENDANCE' | 'STAFF' | 'GENERAL'
  templates: {
    EN: string
    UR: string
  }
  defaultVariables: Record<string, string>
}

export const TEMPLATE_REGISTRY: Record<string, TemplateDefinition> = {
  FEE_REMINDER: {
    key: 'FEE_REMINDER',
    name: 'Fee Reminder Notice',
    description: 'Consolidated fee balance notification for families (combines all siblings)',
    category: 'FEES',
    templates: {
      EN: `Dear {parentName}, this is a reminder from ${SCHOOL_NAME} that your fee for the month of {monthName} {academicYear} totaling PKR {amount} for {childrenNames} is pending. Please deposit before {dueDate}. Thank you.`,
      UR: `محترم {parentName}، ${SCHOOL_NAME_UR} کی طرف سے مطلع کیا جاتا ہے کہ تعلیمی سال {academicYear} کے ماہ {monthName} کی فیس مبلغ {amount} روپے برائے ({childrenNames}) تاحال واجب الادا ہے۔ برائے مہربانی {dueDate} سے قبل ادا فرمائیں۔ شکریہ۔`,
    },
    defaultVariables: {
      parentName: 'Parent',
      monthName: 'Current Month',
      academicYear: '2026-27',
      amount: '0',
      childrenNames: 'Student',
      dueDate: '10th of this month',
    },
  },
  ATTENDANCE_ABSENT: {
    key: 'ATTENDANCE_ABSENT',
    name: 'Student Absent Alert',
    description: 'Instant notification when a student is marked absent in daily register',
    category: 'ATTENDANCE',
    templates: {
      EN: `Dear {parentName}, your child {studentName} (Roll: {rollNumber}, Class: {className}) was marked ABSENT today ({date}) at ${SCHOOL_NAME}. Please contact the office if this is an error.`,
      UR: `محترم {parentName}، آپ کا بچہ {studentName} (رول نمبر: {rollNumber}، جماعت: {className}) آج بتاریخ {date} ${SCHOOL_NAME_UR} سے غیر حاضر رہا ہے۔ اگر کوئی عذر ہو تو دفتر سے رابطہ فرمائیں۔`,
    },
    defaultVariables: {
      parentName: 'Parent',
      studentName: 'Student',
      rollNumber: '01',
      className: '6th-A',
      date: 'Today',
    },
  },
  SUBSTITUTE_ALERT: {
    key: 'SUBSTITUTE_ALERT',
    name: 'Faculty Substitute Assignment',
    description: 'Notification sent to teacher when assigned as substitute for an absent colleague',
    category: 'STAFF',
    templates: {
      EN: `Dear {teacherName}, you have been assigned as a substitute teacher for Period {period} ({className}-{sectionName}, Subject: {subjectName}) on {date} at ${SCHOOL_NAME}.`,
      UR: `محترم {teacherName}، آپ کو بتاریخ {date} پیریڈ {period} ({className}-{sectionName}، مضمون: {subjectName}) کے لیے ${SCHOOL_NAME_UR} میں بطور متبادل استاد مقرر کیا گیا ہے۔`,
    },
    defaultVariables: {
      teacherName: 'Teacher',
      period: 'P1',
      className: '6th',
      sectionName: 'A',
      subjectName: 'Mathematics',
      date: 'Today',
    },
  },
  GENERAL_NOTICE: {
    key: 'GENERAL_NOTICE',
    name: 'General Institution Notice',
    description: 'Custom message broadcast to family',
    category: 'GENERAL',
    templates: {
      EN: `Dear {parentName}, announcement from ${SCHOOL_NAME}: {message}`,
      UR: `محترم {parentName}، ${SCHOOL_NAME_UR} کی طرف سے ضروری اطلاع: {message}`,
    },
    defaultVariables: {
      parentName: 'Parent',
      message: 'School announcement',
    },
  },
}

/**
 * Interpolates variables in a template string.
 * Example: "Dear {parentName}" + { parentName: "Ali" } => "Dear Ali"
 */
export function interpolate(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    if (vars[key] !== undefined && vars[key] !== null) {
      return String(vars[key])
    }
    return match
  })
}

/**
 * Renders a registered template with the provided language and variables.
 */
export function renderTemplate(
  templateKey: string,
  lang: TemplateLanguage,
  vars: Record<string, unknown>
): string {
  const def = TEMPLATE_REGISTRY[templateKey]
  if (!def) {
    return vars.message ? String(vars.message) : `[Template ${templateKey} not found]`
  }

  const rawTemplate = def.templates[lang] || def.templates.EN
  const mergedVars = { ...def.defaultVariables, ...vars }
  return interpolate(rawTemplate, mergedVars)
}

