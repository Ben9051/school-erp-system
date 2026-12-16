import { useEffect, useState } from 'react'
import Footer from './Footer'
import PortalHeader from './PortalHeader'
import { DocumentsPanel, SettingsPanel } from './PortalTools'
import { FeePayment, portalApi } from '../services/portalApi'

interface SchoolInfo { name: string }
interface FinanceStudent {
  id: string
  student_number: string
  full_name: string
  class_id: string
  classes: { name: string }
  fee_accounts: { id: string; term: string; total_due: number; amount_paid: number; balance: number; updated_at: string }[]
}
interface FeeDraft { totalDue: string; amountPaid: string }

export default function FinancePortal({ schoolInfo, onLogout }: { schoolInfo: SchoolInfo; onLogout: () => void }) {
  const [activeSection, setActiveSection] = useState('overview')
  const [students, setStudents] = useState<FinanceStudent[]>([])
  const [payments, setPayments] = useState<FeePayment[]>([])
  const [term, setTerm] = useState('')
  const [drafts, setDrafts] = useState<Record<string, FeeDraft>>({})
  const [paymentStudentId, setPaymentStudentId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<FeePayment['method']>('mobile_money')
  const [paymentReference, setPaymentReference] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingStudentId, setSavingStudentId] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const sections = [
    { id: 'overview', label: 'Dashboard' },
    { id: 'accounts', label: 'Fee accounts' },
    { id: 'payments', label: 'Payments & receipts' },
    { id: 'documents', label: 'Documents' },
    { id: 'settings', label: 'Settings' },
  ]

  const refreshStudents = async () => {
    const response = await portalApi.financeStudents()
    setStudents(response.students)
    if (!term) setTerm(response.students[0]?.fee_accounts[0]?.term ?? '')
  }

  useEffect(() => {
    let active = true
    Promise.all([portalApi.financeStudents(), portalApi.financePayments()])
      .then(([response, paymentResponse]) => {
        if (!active) return
        setStudents(response.students)
        setPayments(paymentResponse.payments)
        setTerm(response.students[0]?.fee_accounts[0]?.term ?? '')
        setPaymentStudentId(response.students[0]?.id ?? '')
        setError('')
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load finance accounts.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const accountFor = (student: FinanceStudent) => student.fee_accounts.find((account) => account.term === term)
  const valuesFor = (student: FinanceStudent) => drafts[student.id] ?? {
    totalDue: String(accountFor(student)?.total_due ?? ''),
    amountPaid: String(accountFor(student)?.amount_paid ?? ''),
  }
  const outstanding = students.reduce((sum, student) => sum + Number(accountFor(student)?.balance ?? 0), 0)
  const collected = students.reduce((sum, student) => sum + Number(accountFor(student)?.amount_paid ?? 0), 0)
  const accountsWithArrears = students.filter((student) => Number(accountFor(student)?.balance ?? 0) > 0).length

  const saveAccount = async (student: FinanceStudent) => {
    const values = valuesFor(student)
    if (!term.trim() || values.totalDue === '' || values.amountPaid === '') {
      setError('Enter the term, total charges, and payments received before saving.')
      return
    }
    setSavingStudentId(student.id)
    setError('')
    setStatus('')
    try {
      await portalApi.updateFees(student.id, { term: term.trim(), totalDue: Number(values.totalDue), amountPaid: Number(values.amountPaid) })
      await refreshStudents()
      setDrafts((current) => { const next = { ...current }; delete next[student.id]; return next })
      setStatus(`Fee account saved for ${student.full_name}. The student portal receives balance updates through Supabase Realtime.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this fee account.')
    } finally { setSavingStudentId('') }
  }

  const recordPayment = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!paymentStudentId || !term.trim() || Number(paymentAmount) <= 0) {
      setError('Choose a student, term, and positive payment amount.')
      return
    }
    setError('')
    setStatus('')
    try {
      const response = await portalApi.recordFeePayment({ studentId: paymentStudentId, term: term.trim(), amount: Number(paymentAmount), method: paymentMethod, reference: paymentReference.trim() })
      const [studentsResponse, paymentsResponse] = await Promise.all([portalApi.financeStudents(), portalApi.financePayments()])
      setStudents(studentsResponse.students)
      setPayments(paymentsResponse.payments)
      setPaymentAmount('')
      setPaymentReference('')
      setDrafts((current) => { const next = { ...current }; delete next[paymentStudentId]; return next })
      setStatus(`Receipt ${response.payment.receipt_number} recorded. The student's balance updated.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record this payment.')
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-slate-100">
      <PortalHeader schoolName={schoolInfo.name} activePortal="finance" activeSection={activeSection} sections={sections} onNavigate={setActiveSection} onLogout={onLogout} />
      <main className="portal-content flex-1 space-y-5">
        {error && <p className="portal-form-status" role="alert">{error}</p>}
        {status && <p className="portal-form-status" role="status">{status}</p>}
        {activeSection === 'overview' && <>
          <section className="portal-page-heading"><div><p className="portal-eyebrow">FINANCE OFFICE</p><h1>Student fee accounts</h1><p>Charges and payments come from the school database.</p></div></section>
          <label className="portal-field portal-term-field">Financial term<input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="e.g. Term 1 2027" /></label>
          <section className="portal-stat-grid"><article className="portal-stat"><span>Active students</span><strong>{students.length}</strong></article><article className="portal-stat"><span>Payments received · {term || 'select term'}</span><strong>KES {collected.toLocaleString()}</strong></article><article className="portal-stat portal-stat-attention"><span>Outstanding balance · {term || 'select term'}</span><strong>KES {outstanding.toLocaleString()}</strong><small>{accountsWithArrears} accounts with arrears</small></article></section>
          <button type="button" className="portal-secondary-button" onClick={() => setActiveSection('accounts')}>Manage fee accounts</button>
        </>}

        {activeSection === 'accounts' && <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-green"><span>KES</span></div><div><h2>Fee balances by student</h2><p>Saving a balance makes it available to the matching student account.</p></div></div>
          <label className="portal-field portal-term-field">Financial term<input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="e.g. Term 1 2027" required /></label>
          {loading ? <p className="portal-empty-state">Loading the active student register…</p> : <div className="portal-data-table-wrap mt-4"><table className="portal-data-table"><thead><tr><th>Student</th><th>Class</th><th>Charges (KES)</th><th>Paid (KES)</th><th>Balance</th><th></th></tr></thead><tbody>{students.map((student) => {
            const values = valuesFor(student)
            const balance = Math.max(0, Number(values.totalDue || 0) - Number(values.amountPaid || 0))
            return <tr key={student.id}><td><strong>{student.full_name}</strong><small className="portal-table-subline">{student.student_number}</small></td><td>{student.classes?.name}</td><td><input aria-label={`Charges for ${student.full_name}`} type="number" min="0" value={values.totalDue} onChange={(event) => setDrafts((current) => ({ ...current, [student.id]: { ...values, totalDue: event.target.value } }))} /></td><td><input aria-label={`Paid amount for ${student.full_name}`} type="number" min="0" value={values.amountPaid} onChange={(event) => setDrafts((current) => ({ ...current, [student.id]: { ...values, amountPaid: event.target.value } }))} /></td><td className={balance > 0 ? 'portal-attendance-absent' : 'portal-attendance-present'}>KES {balance.toLocaleString()}</td><td><button className="portal-secondary-button" disabled={savingStudentId === student.id || !term.trim()} onClick={() => void saveAccount(student)}>{savingStudentId === student.id ? 'Saving…' : 'Save balance'}</button></td></tr>
          })}</tbody></table>{!students.length && <p className="portal-empty-state">No active students are registered in the database.</p>}</div>}
        </section>}

        {activeSection === 'payments' && <div className="space-y-5">
          <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-green"><span>R</span></div><div><h2>Record fee payment</h2><p>Each receipt is saved to the database and updates the student balance.</p></div></div><form className="portal-form-stack" onSubmit={recordPayment}><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="portal-field">Student<select value={paymentStudentId} onChange={(event) => setPaymentStudentId(event.target.value)} required><option value="">Select student</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name} · {student.student_number}</option>)}</select></label><label className="portal-field">Term<input value={term} onChange={(event) => setTerm(event.target.value)} required /></label><label className="portal-field">Amount (KES)<input type="number" min="1" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required /></label><label className="portal-field">Payment method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as FeePayment['method'])}><option value="mobile_money">Mobile money</option><option value="bank_slip">Bank slip</option><option value="cash_receipt">Cash receipt</option></select></label><label className="portal-field sm:col-span-2">Transaction reference<input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Optional bank or mobile-money reference" /></label></div><button className="portal-primary-button" type="submit">Record payment and issue receipt</button></form></section>
          <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon"><span>R</span></div><div><h2>Receipt ledger</h2><p>Recorded school-fee payments.</p></div></div><div className="portal-data-table-wrap"><table className="portal-data-table"><thead><tr><th>Receipt</th><th>Student</th><th>Term</th><th>Method</th><th>Paid</th><th>Amount</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{payment.receipt_number}</td><td>{payment.students?.full_name ?? payment.student_id}</td><td>{payment.term}</td><td>{payment.method.replace(/_/g, ' ')}</td><td>{new Date(payment.paid_at).toLocaleString()}</td><td>KES {Number(payment.amount).toLocaleString()}</td></tr>)}</tbody></table>{!payments.length && <p className="portal-empty-state">No receipt records yet.</p>}</div></section>
        </div>}

        {activeSection === 'documents' && <DocumentsPanel role="finance" financeData={{ students, payments }} />}
        {activeSection === 'settings' && <SettingsPanel role="finance" />}
      </main>
      <Footer schoolInfo={{ name: schoolInfo.name, motto: '', mission: '', vision: '' }} />
    </div>
  )
}