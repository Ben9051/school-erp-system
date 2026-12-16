import React, { useEffect, useState } from 'react'
import { ArrowUpRight, Bell, MessageCircle } from 'lucide-react'
import { portalApi, FamilyMessageRecord, SchoolNotice } from '../services/portalApi'

interface SchoolInfo { name: string }
interface CommunicationStudent { id: string; student_number: string; full_name: string; class_id: string; classes: { name: string } }

export default function CommunicationsPortal({ schoolInfo }: { schoolInfo: SchoolInfo }) {
  const [students, setStudents] = useState<CommunicationStudent[]>([])
  const [notices, setNotices] = useState<SchoolNotice[]>([])
  const [messages, setMessages] = useState<FamilyMessageRecord[]>([])
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [reply, setReply] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([portalApi.communicationStudents(), portalApi.notices()])
      .then(([studentResponse, noticeResponse]) => {
        if (!active) return
        setStudents(studentResponse.students)
        setNotices(noticeResponse.notices)
        setSelectedStudentId(studentResponse.students[0]?.id ?? '')
        setError('')
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load school communications.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedStudentId) { setMessages([]); return }
    let active = true
    portalApi.familyMessages(selectedStudentId)
      .then((response) => { if (active) setMessages(response.messages) })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load the family conversation.') })
    return () => { active = false }
  }, [selectedStudentId])

  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedStudentId || !reply.trim()) return
    setSending(true)
    setError('')
    try {
      const response = await portalApi.replyToFamily(selectedStudentId, reply.trim())
      setMessages((current) => [...current, response.message])
      setReply('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send the school reply.')
    } finally { setSending(false) }
  }

  return (
    <div className="portal-tools-page">
      <section className="portal-page-heading"><div><p className="portal-eyebrow">SCHOOL COMMUNITY</p><h1>Family messages</h1><p>{schoolInfo.name} notices and private conversations with students and families.</p></div></section>
      {error && <p className="portal-form-status" role="alert">{error}</p>}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <section className="portal-panel xl:col-span-3">
          <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-green"><MessageCircle size={18} /></div><div><h2>Family inbox</h2><p>Private threads are stored by student account.</p></div></div>
          <label className="portal-field portal-thread-select">Family thread<select value={selectedStudentId} onChange={(event) => setSelectedStudentId(event.target.value)} disabled={loading}><option value="">Select a student</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name} · {student.student_number} · {student.classes.name}</option>)}</select></label>
          <div className="portal-family-thread">{messages.map((item) => <article key={item.id} className={`portal-family-message${item.sender_role === 'school' ? ' from-school' : ''}`}><div><strong>{item.sender_display}</strong><time>{new Date(item.created_at).toLocaleString()}</time></div><p>{item.message}</p></article>)}{!messages.length && <p className="portal-empty-state">{loading ? 'Loading family threads…' : 'No messages in this family thread yet.'}</p>}</div>
          <form onSubmit={sendReply} className="portal-reply-form mt-3"><textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={3} maxLength={1000} placeholder="Reply to this student and family…" required /><button type="submit" className="portal-icon-button" aria-label="Send school message" title="Send school message" disabled={sending || !selectedStudentId}><ArrowUpRight size={18} /></button></form>
        </section>
        <section className="portal-panel xl:col-span-2">
          <div className="portal-panel-heading"><div className="portal-section-icon"><Bell size={18} /></div><div><h2>Published notices</h2><p>Database notices for the school community.</p></div></div>
          <div className="portal-notice-list">{notices.map((notice) => <article key={notice.id}><time>{new Date(notice.published_at).toLocaleDateString()}</time><h3>{notice.title}</h3><p>{notice.message}</p></article>)}{!notices.length && <p className="portal-empty-state">No published notices.</p>}</div>
        </section>
      </div>
    </div>
  )
}