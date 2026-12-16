import { apiDelete, apiGet, apiPost, apiPut } from './apiClient'

export interface TeachingAssignment {
  class_id: string
  subject_id: string
  classes: { id: string; name: string; grade_level: string }
  subjects: { id: string; name: string }
}

export interface HomeworkRecord {
  id: string
  title: string
  instructions: string
  active_from: string
  deadline: string
  status?: 'draft' | 'published' | 'cancelled'
  original_file_name: string
  downloadUrl: string | null
  classes?: { name: string }
  subjects?: { name: string }
  teacher_name?: string
  isCompleted?: boolean
}

export interface StudentRecord {
  id: string
  student_number: string
  full_name: string
  student_email: string
  guardian_name: string
  guardian_email: string
  class_id: string
  classes?: { name: string }
}

export interface StudentMarkEntry {
  id: string
  student_number: string
  full_name: string
  score: number | null
}

export interface ExamRecord {
  id: string
  name: string
  term: string
  status: 'collecting' | 'processed' | 'released'
  grading_system: { label: string; min: number; max: number; points?: number }[]
}
export interface ExamAllocation {
  id: string
  teacher_email: string
  class_id: string
  subject_id: string
  classes: { name: string; grade_level: string }
  subjects: { name: string }
}
export interface FeePayment {
  id: string
  receipt_number: string
  student_id: string
  term: string
  amount: number
  method: 'mobile_money' | 'bank_slip' | 'cash_receipt'
  reference: string | null
  paid_at: string
  students?: { student_number: string; full_name: string; classes?: { name: string } }
}
export interface SchoolNotice { id: string; title: string; message: string; audience: 'students' | 'parents' | 'families' | 'staff'; published_by: string; published_at: string }
export interface FamilyMessageRecord { id: string; student_id: string; sender_email: string; sender_display: string; sender_role: 'school' | 'student' | 'parent'; message: string; created_at: string }
export interface SchoolWebsiteContent {
  hero_heading: string
  hero_copy: string
  about_copy: string
  contact_email: string
  contact_phone: string
  contact_address: string
  map_location: string
  subjects: string[]
  activities: string[]
}
export interface SchoolWebsitePhoto { id: string; image_url: string | null; alt_text: string; description: string; original_file_name: string; sort_order: number; created_at: string }

export const portalApi = {
  teacherAssignments: () => apiGet<{ assignments: TeachingAssignment[] }>('/portal/teacher/assignments'),
  teacherHomework: () => apiGet<{ homework: HomeworkRecord[] }>('/portal/teacher/homework'),
  teacherExams: () => apiGet<{ exams: { exam_id: string; class_id: string; subject_id: string; exams: ExamRecord; classes: { name: string }; subjects: { name: string } }[] }>('/portal/teacher/exams'),
  teacherPerformance: (examId: string) => apiGet<{ performance: { subject: string; className: string; average: number; count: number }[] }>(`/portal/teacher/performance?examId=${encodeURIComponent(examId)}`),
  postHomework: (data: { classId: string; subjectId: string; title: string; instructions: string; activeMode: 'now' | 'custom'; activeFrom?: string; deadline: string; fileBase64: string; fileName: string; contentType: string }) => apiPost<{ assignment: unknown }>('/portal/teacher/homework', data),
  markSheet: (examId: string, classId: string, subjectId: string) => apiGet<{ exam: ExamRecord; class: { name: string }; subject: { name: string }; maxScore: number; students: StudentMarkEntry[] }>(`/portal/teacher/marksheet?examId=${encodeURIComponent(examId)}&classId=${encodeURIComponent(classId)}&subjectId=${encodeURIComponent(subjectId)}`),
  submitMarks: (data: { examId: string; classId: string; subjectId: string; marks: { studentId: string; score: number }[] }) => apiPost<{ saved: number }>('/portal/teacher/marks', data),
  studentProfile: () => apiGet<{ student: StudentRecord }>('/portal/student/profile'),
  updateStudentProfile: (data: { studentEmail: string; guardianName: string; guardianEmail: string }) => apiPut<{ student: StudentRecord }>('/portal/student/profile', data),
  studentHomework: () => apiGet<{ homework: HomeworkRecord[] }>('/portal/student/homework'),
  completeHomework: (id: string) => apiPost<{ completed: boolean }>(`/portal/student/homework/${encodeURIComponent(id)}/complete`),
  studentResults: () => apiGet<{ results: { total_score: number; average_score: number; overall_grade: string; class_rank: number; exams: { id: string; name: string; term: string; released_at: string }; subjects: { score: number; subjects: { name: string } }[] }[] }>('/portal/student/results'),
  studentFees: () => apiGet<{ accounts: { id: string; term: string; total_due: number; amount_paid: number; balance: number; updated_at: string }[]; payments: FeePayment[] }>('/portal/student/fees'),
  exams: () => apiGet<{ exams: ExamRecord[] }>('/portal/exams'),
  examAllocations: () => apiGet<{ allocations: ExamAllocation[] }>('/portal/exams/allocations'),
  createExam: (data: { name: string; term: string; subjects: { classId: string; subjectId: string; teacherEmail: string; maxScore: number }[] }) => apiPost<{ exam: ExamRecord }>('/portal/exams', data),
  coverage: (examId: string) => apiGet<{ complete: boolean; coverage: { classId: string; className: string; subjectId: string; subjectName: string; teacherEmail: string; registeredCount: number; submittedCount: number; missingStudents: { student_number: string; full_name: string }[] }[] }>(`/portal/exams/${encodeURIComponent(examId)}/coverage`),
  saveGrading: (examId: string, gradingSystem: { label: string; min: number; max: number; points: number }[]) => apiPut<{ saved: boolean }>(`/portal/exams/${encodeURIComponent(examId)}/grading`, { gradingSystem }),
  processExam: (examId: string) => apiPost<{ processed: number }>(`/portal/exams/${encodeURIComponent(examId)}/process`),
  releaseExam: (examId: string) => apiPost<{ released: boolean }>(`/portal/exams/${encodeURIComponent(examId)}/release`),
  financeAccounts: () => apiGet<{ accounts: { id: string; student_id: string; term: string; total_due: number; amount_paid: number; balance: number; updated_at: string; students: { student_number: string; full_name: string; class_id: string; classes: { name: string } } }[] }>('/portal/finance/accounts'),
  updateFees: (studentId: string, data: { term: string; totalDue: number; amountPaid: number }) => apiPut<{ account: unknown }>(`/portal/finance/students/${encodeURIComponent(studentId)}/fees`, data),
  financeStudents: () => apiGet<{ students: { id: string; student_number: string; full_name: string; class_id: string; classes: { name: string }; fee_accounts: { id: string; term: string; total_due: number; amount_paid: number; balance: number; updated_at: string }[] }[] }>('/portal/finance/students'),
  financePayments: () => apiGet<{ payments: FeePayment[] }>('/portal/finance/payments'),
  recordFeePayment: (data: { studentId: string; term: string; amount: number; method: FeePayment['method']; reference: string }) => apiPost<{ payment: FeePayment }>('/portal/finance/payments', data),
  notices: () => apiGet<{ notices: SchoolNotice[] }>('/portal/communications/notices'),
  publishNotice: (data: { title: string; message: string; audience: SchoolNotice['audience'] }) => apiPost<{ notice: SchoolNotice }>('/portal/communications/notices', data),
  communicationStudents: () => apiGet<{ students: { id: string; student_number: string; full_name: string; class_id: string; classes: { name: string } }[] }>('/portal/communications/students'),
  familyMessages: (studentId: string) => apiGet<{ messages: FamilyMessageRecord[] }>(`/portal/communications/messages?studentId=${encodeURIComponent(studentId)}`),
  sendFamilyMessage: (message: string) => apiPost<{ message: FamilyMessageRecord }>('/portal/communications/messages', { message }),
  replyToFamily: (studentId: string, message: string) => apiPost<{ message: FamilyMessageRecord }>(`/portal/communications/messages/${encodeURIComponent(studentId)}/reply`, { message }),
  publicWebsite: () => apiGet<{ content: SchoolWebsiteContent | null; photos: SchoolWebsitePhoto[]; notices: SchoolNotice[] }>('/public/site', { includeAuth: false }),
  adminWebsite: () => apiGet<{ content: SchoolWebsiteContent | null; photos: SchoolWebsitePhoto[] }>('/portal/admin/site-content'),
  saveWebsite: (content: SchoolWebsiteContent) => apiPut<{ content: SchoolWebsiteContent }>('/portal/admin/site-content', content),
  uploadWebsitePhoto: (data: { fileBase64: string; fileName: string; contentType: string; altText: string; description: string }) => apiPost<{ photo: SchoolWebsitePhoto }>('/portal/admin/site-photos', data),
  deleteWebsitePhoto: (photoId: string) => apiDelete<{ deleted: boolean }>(`/portal/admin/site-photos/${encodeURIComponent(photoId)}`),
}

export function fileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the selected attachment.'))
    reader.onload = () => {
      const result = String(reader.result ?? '')
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result)
    }
    reader.readAsDataURL(file)
  })
}
