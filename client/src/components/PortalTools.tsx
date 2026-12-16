import React, { useState } from 'react'
import { Download, FileText, LockKeyhole, Moon, Sun } from 'lucide-react'
import { authService } from '../services/authService'
import { usePortal } from '../context/PortalContext'
import type { FeePayment, HomeworkRecord, StudentRecord } from '../services/portalApi'

type DocumentRole = 'student' | 'teacher' | 'examination' | 'finance' | 'librarian' | 'admin'
interface DocumentItem { title: string; description: string; fileName: string; headers: string[]; rows: (string | number)[][] }
interface StudentDocumentData {
  student: StudentRecord
  fees: { term: string; total_due: number; amount_paid: number; balance: number }[]
  payments: FeePayment[]
  results: { exams: { name: string; term: string }; average_score: number; overall_grade: string; class_rank: number; subjects: { score: number; subjects: { name: string } }[] }[]
  homework: HomeworkRecord[]
}
interface FinanceDocumentData {
  students: { id: string; student_number: string; full_name: string; classes: { name: string }; fee_accounts: { term: string; total_due: number; amount_paid: number; balance: number }[] }[]
  payments: FeePayment[]
}

export function SettingsPanel({ role }: { role: DocumentRole }) {
  const { theme, toggleTheme } = usePortal()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setStatus('')
    if (password.length < 8) {
      setStatus('Use at least 8 characters for the new password.')
      return
    }
    if (password !== confirmation) {
      setStatus('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await authService.changePassword(password)
      setStatus('Password updated for this signed-in account.')
      setPassword('')
      setConfirmation('')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Password update failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="portal-tools-page">
      <section className="portal-page-heading"><div><p className="portal-eyebrow">ACCOUNT PREFERENCES</p><h1>Settings</h1><p>Manage your account security and display preferences.</p></div></section>
      <section className="portal-panel portal-settings-panel">
        <div className="portal-panel-heading"><div className="portal-section-icon"><LockKeyhole size={18} /></div><div><h2>Change password</h2><p>Updates apply to the currently authenticated {role} account.</p></div></div>
        <p className="portal-helper-text">Password changes require an authenticated school account. Choosing a dashboard in this preview does not sign you in.</p>
        <form className="portal-form-stack portal-password-form" onSubmit={savePassword}>
          <label className="portal-field">New password<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <label className="portal-field">Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
          <button type="submit" className="portal-primary-button" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
          {status && <p className="portal-form-status" role="status">{status}</p>}
        </form>
      </section>
      <section className="portal-panel portal-settings-panel">
        <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-amber">{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</div><div><h2>Appearance</h2><p>Choose the display that works best for you.</p></div></div>
        <div className="portal-setting-row"><div><strong>Color theme</strong><small>Current theme: {theme}</small></div><button type="button" className="portal-secondary-button" onClick={toggleTheme}>{theme === 'light' ? 'Switch to dark' : 'Switch to light'}</button></div>
      </section>
    </div>
  )
}

export function DocumentsPanel({ role, studentId, studentData, financeData }: { role: DocumentRole; studentId?: string; studentData?: StudentDocumentData; financeData?: FinanceDocumentData }) {
  const { students, marks, assignments, transactions, feeStructures, catalog, circulation } = usePortal()
  const student = studentData?.student ?? students.find((item) => item.id === studentId) ?? students[0]
  const studentCode = studentData?.student.student_number ?? ('student_number' in student ? student.student_number : student.id)
  const studentStream = 'stream' in student ? student.stream : studentData?.student.classes?.name ?? ''
  const studentPayments = transactions.filter((item) => item.studentId === student.id)
  const studentFees = feeStructures.filter((item) => item.classification === 'All' || item.classification === 'Day scholar')
  const studentCharges = studentFees.reduce((sum, item) => sum + item.amount, 0)
  const studentPaid = studentPayments.reduce((sum, item) => sum + item.amount, 0)
  const statementRows = studentData
    ? studentData.fees.flatMap((account) => [
      ['Charges', account.term, '', account.total_due],
      ['Payments received', account.term, '', -account.amount_paid],
      ['Balance due', account.term, '', account.balance],
    ])
    : [...studentFees.map((fee) => ['Charge', `${fee.name} (${fee.classification})`, '', fee.amount]), ...studentPayments.map((item) => ['Payment', item.method, new Date(item.date).toLocaleDateString(), -item.amount]), ['Balance', 'Outstanding for this term', '', Math.max(0, studentCharges - studentPaid)]]
  const allResults = students.flatMap((item) => marks.filter((mark) => mark.studentId === item.id).map((mark) => [item.id, item.name, item.stream, mark.subject, mark.assessment, mark.score]))
  const allLoans = circulation.map((item) => [catalog.find((book) => book.id === item.itemId)?.title ?? item.itemId, item.userId, new Date(item.due).toLocaleDateString(), item.returned ? 'Returned' : 'On loan'])

  const documentsByRole: Record<DocumentRole, DocumentItem[]> = {
    student: [
      { title: 'Fee statement', description: 'Term charges, receipt references, and current balance.', fileName: `${studentCode}-fee-statement.csv`, headers: ['Entry', 'Description', 'Date', 'Amount (KES)'], rows: studentData ? studentData.fees.flatMap((account) => [
        ['Charges', account.term, '', account.total_due],
        ...studentData.payments.filter((payment) => payment.term === account.term).map((payment) => ['Receipt', `${payment.receipt_number} · ${payment.method}`, new Date(payment.paid_at).toLocaleString(), -payment.amount]),
        ['Balance due', account.term, '', account.balance],
      ]) : statementRows },
      { title: 'Academic report form', description: 'Released assessment results and class standing.', fileName: `${studentCode}-academic-report.csv`, headers: ['Exam', 'Term', 'Subject', 'Score (%)', 'Overall grade', 'Class rank'], rows: studentData ? studentData.results.flatMap((result) => result.subjects.map((item) => [result.exams.name, result.exams.term, item.subjects.name, item.score, result.overall_grade, result.class_rank])) : marks.filter((item) => item.studentId === student.id).map((item) => [item.subject, item.assessment, item.score, item.score >= 75 ? 'Strong progress' : 'Keep practising']) },
      { title: 'Homework list', description: 'Active assignments with their subjects, attached files, and deadlines.', fileName: `${studentCode}-homework.csv`, headers: ['Subject', 'Assignment', 'Instructions', 'Due date', 'Attachment'], rows: studentData ? studentData.homework.map((item) => [item.subjects?.name ?? '', item.title, item.instructions, item.deadline, item.original_file_name]) : assignments.filter((item) => item.stream === studentStream).map((item) => [item.subject, item.title, item.instructions, item.dueDate, item.postedBy]) },
    ],
    teacher: [
      { title: 'Class register', description: 'Student IDs and streams for classroom administration.', fileName: 'class-register.csv', headers: ['Student ID', 'Student name', 'Stream'], rows: students.map((item) => [item.id, item.name, item.stream]) },
      { title: 'Assessment mark sheet', description: 'Marks already submitted to the examination office.', fileName: 'assessment-marks.csv', headers: ['Student ID', 'Student name', 'Stream', 'Subject', 'Assessment', 'Score'], rows: allResults },
      { title: 'Posted homework', description: 'Assignment titles, instructions, and due dates.', fileName: 'posted-homework.csv', headers: ['Stream', 'Subject', 'Title', 'Instructions', 'Due date'], rows: assignments.map((item) => [item.stream, item.subject, item.title, item.instructions, item.dueDate]) },
    ],
    examination: [
      { title: 'Results compilation', description: 'All submitted marks for moderation and compilation.', fileName: 'results-compilation.csv', headers: ['Student ID', 'Student name', 'Stream', 'Subject', 'Assessment', 'Score'], rows: allResults },
      { title: 'Report card data', description: 'Assessment rows ready for report-card review and printing.', fileName: 'report-card-data.csv', headers: ['Student ID', 'Student name', 'Stream', 'Subject', 'Assessment', 'Score'], rows: allResults },
    ],
    finance: [
      { title: 'Student fee balances', description: 'Current term charges, payments, and balances by student.', fileName: 'student-fee-balances.csv', headers: ['Student number', 'Student name', 'Class', 'Term', 'Total due (KES)', 'Paid (KES)', 'Balance (KES)'], rows: financeData ? financeData.students.flatMap((student) => student.fee_accounts.map((account) => [student.student_number, student.full_name, student.classes.name, account.term, account.total_due, account.amount_paid, account.balance])) : feeStructures.map((item) => ['', item.name, '', item.classification, item.amount, 0, item.amount]) },
      { title: 'Payment ledger', description: 'Recorded payment methods, references, dates, and amounts.', fileName: 'payment-ledger.csv', headers: ['Receipt reference', 'Student ID', 'Student name', 'Term', 'Method', 'Transaction reference', 'Date', 'Amount (KES)'], rows: financeData ? financeData.payments.map((item) => [item.receipt_number, item.student_id, item.students?.full_name ?? '', item.term, item.method, item.reference ?? '', new Date(item.paid_at).toLocaleString(), item.amount]) : transactions.map((item) => [item.id, item.studentId, students.find((person) => person.id === item.studentId)?.name ?? '', '', item.method, '', new Date(item.date).toLocaleString(), item.amount]) },
      { title: 'Fee payment receipts', description: 'Receipt references for payments entered in the finance ledger.', fileName: 'fee-receipts.csv', headers: ['Receipt reference', 'Student ID', 'Student name', 'Term', 'Method', 'Transaction reference', 'Date', 'Amount (KES)'], rows: financeData ? financeData.payments.map((item) => [item.receipt_number, item.student_id, item.students?.full_name ?? '', item.term, item.method, item.reference ?? '', new Date(item.paid_at).toLocaleString(), item.amount]) : [] },
    ],
    librarian: [
      { title: 'Library catalog', description: 'Titles, authors, categories, and available stock.', fileName: 'library-catalog.csv', headers: ['Title', 'Author', 'Category', 'Available copies'], rows: catalog.map((item) => [item.title, item.author, item.category, item.stock]) },
      { title: 'Circulation register', description: 'Borrower IDs, due dates, and return status.', fileName: 'library-circulation.csv', headers: ['Title', 'Borrower ID', 'Due date', 'Status'], rows: allLoans },
    ],
    admin: [
      { title: 'Student register', description: 'Current student identifiers and streams.', fileName: 'student-register.csv', headers: ['Student ID', 'Student name', 'Stream'], rows: students.map((item) => [item.id, item.name, item.stream]) },
      { title: 'Academic results', description: 'Submitted student marks across the school.', fileName: 'academic-results.csv', headers: ['Student ID', 'Student name', 'Stream', 'Subject', 'Assessment', 'Score'], rows: allResults },
    ],
  }

  return (
    <div className="portal-tools-page">
      <section className="portal-page-heading"><div><p className="portal-eyebrow">DOWNLOAD CENTRE</p><h1>Documents</h1><p>Download current records and forms for your {role === 'student' ? 'student account' : `${role} tasks`}.</p></div></section>
      <div className="portal-document-grid">
        {documentsByRole[role].map((document) => (
          <article className="portal-panel portal-document-card" key={document.fileName}>
            <div className="portal-document-icon"><FileText size={19} /></div>
            <h2>{document.title}</h2>
            <p>{document.description}</p>
            <span className="portal-document-meta">CSV spreadsheet · {document.rows.length} records</span>
            <button type="button" className="portal-secondary-button" onClick={() => downloadCsv(document.fileName, document.headers, document.rows)}><Download size={15} /> Download</button>
          </article>
        ))}
      </div>
    </div>
  )
}

function downloadCsv(fileName: string, headers: string[], rows: (string | number)[][]) {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`
  const csv = [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
