import React, { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarCheck, Download, UserRound, Wallet } from 'lucide-react'
import Footer from './Footer'
import PortalHeader from './PortalHeader'
import { DocumentsPanel, SettingsPanel } from './PortalTools'
import { FeePayment, FamilyMessageRecord, portalApi, HomeworkRecord, SchoolNotice, StudentRecord } from '../services/portalApi'
import { subscribeToStudentFees, supabaseBrowser } from '../services/supabaseClient'

interface SchoolInfo { name: string; motto: string; mission: string; vision: string }
interface PortalProps { schoolInfo: SchoolInfo; onLogout: () => void }
type FeeAccount = { id: string; term: string; total_due: number; amount_paid: number; balance: number; updated_at: string }
type ReleasedResult = { total_score: number; average_score: number; overall_grade: string; class_rank: number; exams: { id: string; name: string; term: string; released_at: string }; subjects: { score: number; subjects: { name: string } }[] }

export default function StudentPortal({ schoolInfo, onLogout }: PortalProps) {
  const [activeSection, setActiveSection] = useState('overview')
  const [student, setStudent] = useState<StudentRecord | null>(null)
  const [homework, setHomework] = useState<HomeworkRecord[]>([])
  const [results, setResults] = useState<ReleasedResult[]>([])
  const [feeAccounts, setFeeAccounts] = useState<FeeAccount[]>([])
  const [paymentHistory, setPaymentHistory] = useState<FeePayment[]>([])
  const [notices, setNotices] = useState<SchoolNotice[]>([])
  const [familyMessages, setFamilyMessages] = useState<FamilyMessageRecord[]>([])
  const [message, setMessage] = useState('')
  const [profileStatus, setProfileStatus] = useState('')
  const [pageError, setPageError] = useState('')
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState({ studentEmail: '', guardianName: '', guardianEmail: '' })

  const studentSections = [
    { id: 'overview', label: 'Dashboard' },
    { id: 'homework', label: 'Homework' },
    { id: 'profile', label: 'Profile' },
    { id: 'documents', label: 'Documents' },
    { id: 'settings', label: 'Settings' },
  ]

  useEffect(() => {
    let active = true
    const loadPortalData = async () => {
      try {
        const profileResponse = await portalApi.studentProfile()
        const [homeworkResponse, resultsResponse, feesResponse, noticeResponse, messageResponse] = await Promise.all([
          portalApi.studentHomework(),
          portalApi.studentResults(),
          portalApi.studentFees(),
          portalApi.notices(),
          portalApi.familyMessages(profileResponse.student.id),
        ])
        if (!active) return
        setStudent(profileResponse.student)
        setProfile({ studentEmail: profileResponse.student.student_email, guardianName: profileResponse.student.guardian_name ?? '', guardianEmail: profileResponse.student.guardian_email ?? '' })
        setHomework(homeworkResponse.homework)
        setResults(resultsResponse.results)
        setFeeAccounts(feesResponse.accounts)
        setPaymentHistory(feesResponse.payments)
        setNotices(noticeResponse.notices)
        setFamilyMessages(messageResponse.messages)
        setPageError('')
      } catch (error) {
        if (active) setPageError(error instanceof Error ? error.message : 'Could not load student records.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadPortalData()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const realtimeClient = supabaseBrowser
    if (!student || !realtimeClient) return
    const channel = subscribeToStudentFees(student.id, async () => {
      try {
        const response = await portalApi.studentFees()
        setFeeAccounts(response.accounts)
        setPaymentHistory(response.payments)
      } catch (error) {
        setPageError(error instanceof Error ? error.message : 'Could not refresh fee balances.')
      }
    })
    return () => {
      if (channel) void realtimeClient.removeChannel(channel)
    }
  }, [student?.id])

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const response = await portalApi.updateStudentProfile(profile)
      setStudent(response.student)
      setProfileStatus('Profile details saved.')
      setPageError('')
    } catch (error) {
      setProfileStatus('')
      setPageError(error instanceof Error ? error.message : 'Could not save your profile.')
    }
  }

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!message.trim() || !student) return
    try {
      const response = await portalApi.sendFamilyMessage(message.trim())
      setFamilyMessages((current) => [...current, response.message])
      setMessage('')
      setPageError('')
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Could not send your message.')
    }
  }

  const completeHomework = async (assignment: HomeworkRecord) => {
    try {
      await portalApi.completeHomework(assignment.id)
      setHomework((current) => current.map((item) => item.id === assignment.id ? { ...item, isCompleted: true } : item))
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Could not update homework status.')
    }
  }

  if (!student) {
    return (
      <div className="portal-page min-h-screen flex flex-col">
        <PortalHeader schoolName={schoolInfo.name} activePortal="students" activeSection={activeSection} sections={studentSections} onNavigate={setActiveSection} onLogout={onLogout} />
        <main className="portal-content flex-1"><section className="portal-panel"><h1>{loading ? 'Loading student records' : 'Student record unavailable'}</h1><p className="portal-helper-text">{pageError || 'This signed-in account is not linked to an active student record.'}</p></section></main>
        <Footer schoolInfo={schoolInfo} />
      </div>
    )
  }

  const latestFees = feeAccounts[0]
  const latestResult = results[0]
  return (
    <div className="portal-page min-h-screen flex flex-col">
      <PortalHeader schoolName={schoolInfo.name} activePortal="students" activeSection={activeSection} sections={studentSections} onNavigate={setActiveSection} onLogout={onLogout} />
      <main className="portal-content flex-1 space-y-6">
        {pageError && <p className="portal-form-status" role="alert">{pageError}</p>}
        {activeSection === 'overview' && <>
          <section className="portal-page-heading">
            <div><p className="portal-eyebrow">STUDENT SERVICES</p><h1>Welcome, {student.full_name}</h1><p>{student.student_number} <span className="portal-dot-separator">·</span> {student.classes?.name ?? 'Class not assigned'} <span className="portal-dot-separator">·</span> {latestResult?.exams.term ?? 'Current term'}</p></div>
            <span className="portal-status"><span /> Student account</span>
          </section>

          <section className="portal-stat-grid">
            <article className="portal-stat"><span>Latest released average</span><strong>{latestResult ? `${latestResult.average_score.toFixed(1)}%` : '—'}</strong><small>{latestResult?.exams.name ?? 'No results released yet'}</small></article>
            <article className="portal-stat"><span>Active homework</span><strong>{homework.length}</strong><small>{homework.filter((item) => !item.isCompleted).length} not completed</small></article>
            <article className="portal-stat portal-stat-attention"><span>Fee balance</span><strong>{latestFees ? `KES ${Number(latestFees.balance).toLocaleString()}` : '—'}</strong><small>{latestFees?.term ?? 'No fee account posted'}</small></article>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
            <section className="portal-panel xl:col-span-3">
              <div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Released results</h2><p>Only results published by the Examination Officer appear here.</p></div></div>
              {latestResult ? <><div className="portal-balance-row"><span>{latestResult.exams.name} · {latestResult.exams.term}</span><strong>{latestResult.overall_grade} · Rank {latestResult.class_rank}</strong></div><div className="portal-data-table-wrap"><table className="portal-data-table"><thead><tr><th>Subject</th><th>Score</th></tr></thead><tbody>{latestResult.subjects.map((item, index) => <tr key={`${item.subjects.name}-${index}`}><td>{item.subjects.name}</td><td><strong>{item.score}%</strong></td></tr>)}</tbody></table></div></> : <p className="portal-empty-state">Your results will appear after the Examination Officer releases them.</p>}
            </section>

            <section className="portal-panel xl:col-span-2">
              <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-green"><Wallet size={18} /></div><div><h2>Fee account</h2><p>Updated from the finance office.</p></div></div>
              {latestFees ? <><div className="portal-balance-row"><span>Term charges</span><strong>KES {Number(latestFees.total_due).toLocaleString()}</strong></div><div className="portal-balance-row"><span>Payments received</span><strong className="portal-positive">KES {Number(latestFees.amount_paid).toLocaleString()}</strong></div><div className="portal-balance-total"><span>Balance due</span><strong>KES {Number(latestFees.balance).toLocaleString()}</strong></div><p className="portal-helper-text">Last updated {new Date(latestFees.updated_at).toLocaleString()}</p><div className="portal-payment-history"><h3>Recent receipts</h3>{paymentHistory.filter((payment) => payment.term === latestFees.term).slice(0, 3).map((payment) => <div key={payment.id}><span>{payment.receipt_number} · {payment.method.replace(/_/g, ' ')}</span><strong>KES {Number(payment.amount).toLocaleString()}</strong></div>)}{!paymentHistory.some((payment) => payment.term === latestFees.term) && <p className="portal-empty-state">No payments recorded for this term.</p>}</div></> : <p className="portal-empty-state">The Finance Office has not posted a fee account for this term.</p>}
            </section>

            <section className="portal-panel xl:col-span-3">
              <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-amber"><CalendarCheck size={18} /></div><div><h2>Active homework</h2><p>Teacher assignments currently within their active dates.</p></div></div>
              {homework.slice(0, 3).map((item) => <article className="portal-assignment-row" key={item.id}><div className="portal-assignment-subject">{item.subjects?.name}</div><div className="portal-assignment-copy"><h3>{item.title}</h3><small>Due {new Date(item.deadline).toLocaleString()}</small></div>{item.downloadUrl && <a className="portal-secondary-button" href={item.downloadUrl} target="_blank" rel="noreferrer" download={item.original_file_name}><Download size={15} /> File</a>}</article>)}
              {!homework.length && <p className="portal-empty-state">There are no active assignments for your class.</p>}
            </section>

            <section className="portal-panel xl:col-span-2">
              <div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>School notices</h2><p>Updates for students and families.</p></div></div>
              <div className="portal-notice-list">{notices.slice(0, 4).map((item) => <article key={item.id}><time>{new Date(item.published_at).toLocaleDateString()}</time><h3>{item.title}</h3><p>{item.message}</p></article>)}{!notices.length && <p className="portal-empty-state">No current school notices.</p>}</div>
            </section>

            <section className="portal-panel xl:col-span-5">
              <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-green"><Wallet size={18} /></div><div><h2>Message the school</h2><p>Private conversation for {student.full_name} and their family.</p></div></div>
              <div className="portal-family-thread">{familyMessages.map((item) => <article key={item.id} className={`portal-family-message${item.sender_role === 'school' ? ' from-school' : ''}`}><div><strong>{item.sender_display}</strong><time>{new Date(item.created_at).toLocaleString()}</time></div><p>{item.message}</p></article>)}{!familyMessages.length && <p className="portal-empty-state">No messages yet. Send a question to the school office to start a conversation.</p>}</div>
              <form onSubmit={sendMessage} className="portal-family-compose"><textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={500} rows={2} placeholder="Ask a question or send a note to the school office..." required /><button className="portal-primary-button" type="submit"><ArrowUpRight size={16} /> Send to school</button></form>
            </section>
          </div>
        </>}

        {activeSection === 'homework' && <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Active homework</h2><p>Only assignments in their active window for {student.classes?.name ?? 'your class'} are listed.</p></div></div><div className="portal-assignment-list">{homework.map((item) => <article className="portal-assignment-row" key={item.id}><div className="portal-assignment-subject">{item.subjects?.name}</div><div className="portal-assignment-copy"><h3>{item.title}</h3><p>{item.instructions}</p><small>{item.teacher_name} · Opens {new Date(item.active_from).toLocaleString()} · Due {new Date(item.deadline).toLocaleString()}</small></div><div className="portal-homework-actions">{item.downloadUrl && <a className="portal-secondary-button" href={item.downloadUrl} target="_blank" rel="noreferrer" download={item.original_file_name}><Download size={15} /> Download {item.original_file_name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Word'}</a>}<button type="button" disabled={item.isCompleted} className="portal-secondary-button" onClick={() => void completeHomework(item)}>{item.isCompleted ? 'Completed' : 'Mark complete'}</button></div></article>)}{!homework.length && <p className="portal-empty-state">There are no active assignments for your class right now.</p>}</div></section>}

        {activeSection === 'profile' && <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon"><UserRound size={18} /></div><div><h2>Student profile</h2><p>Contact details saved to your student record.</p></div></div><form className="portal-form-stack portal-profile-form" onSubmit={saveProfile}><div className="portal-profile-identity"><strong>{student.full_name}</strong><span>{student.student_number} · {student.classes?.name}</span></div><label className="portal-field">Student email<input type="email" value={profile.studentEmail} onChange={(event) => setProfile({ ...profile, studentEmail: event.target.value })} required /></label><label className="portal-field">Guardian name<input value={profile.guardianName} onChange={(event) => setProfile({ ...profile, guardianName: event.target.value })} required /></label><label className="portal-field">Guardian email<input type="email" value={profile.guardianEmail} onChange={(event) => setProfile({ ...profile, guardianEmail: event.target.value })} required /></label><button className="portal-primary-button" type="submit">Save profile</button>{profileStatus && <p className="portal-form-status" role="status">{profileStatus}</p>}</form></section>}
        {activeSection === 'documents' && <DocumentsPanel role="student" studentId={student.id} studentData={{ student, fees: feeAccounts, payments: paymentHistory, results, homework }} />}
        {activeSection === 'settings' && <SettingsPanel role="student" />}
      </main>
      <Footer schoolInfo={schoolInfo} />
    </div>
  )
}