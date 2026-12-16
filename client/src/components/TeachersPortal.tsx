import React, { useEffect, useMemo, useState } from 'react'
import { BookOpen, CalendarCheck } from 'lucide-react'
import Footer from './Footer'
import PortalHeader from './PortalHeader'
import { DocumentsPanel, SettingsPanel } from './PortalTools'
import { portalApi, TeachingAssignment, HomeworkRecord, StudentMarkEntry, fileAsBase64 } from '../services/portalApi'

interface SchoolInfo { name: string }
type TeacherExamAssignment = { exam_id: string; class_id: string; subject_id: string; exams: { id: string; name: string; term: string; status: string }; classes: { name: string }; subjects: { name: string } }

export default function TeachersPortal({ schoolInfo, onLogout }: { schoolInfo: SchoolInfo; onLogout: () => void }) {
  const [activeSection, setActiveSection] = useState('overview')
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([])
  const [homeworkRecords, setHomeworkRecords] = useState<HomeworkRecord[]>([])
  const [exams, setExams] = useState<TeacherExamAssignment[]>([])
  const [marksheet, setMarksheet] = useState<{ maxScore: number; students: StudentMarkEntry[] } | null>(null)
  const [marksEntry, setMarksEntry] = useState<Record<string, number>>({})
  const [performance, setPerformance] = useState<{ subject: string; className: string; average: number; count: number }[]>([])
  const [performanceExamId, setPerformanceExamId] = useState('')
  const [selectedExamKey, setSelectedExamKey] = useState('')
  const [homework, setHomework] = useState({ classId: '', subjectId: '', title: '', instructions: '', activeMode: 'now' as 'now' | 'custom', activeFrom: '', deadline: '' })
  const [attachment, setAttachment] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const sections = [
    { id: 'overview', label: 'Dashboard' },
    { id: 'homework', label: 'Homework' },
    { id: 'grades', label: 'Grade entry' },
    { id: 'performance', label: 'Performance' },
    { id: 'documents', label: 'Documents' },
    { id: 'settings', label: 'Settings' },
  ]
  const homeworkSubjects = assignments.filter((item) => item.class_id === homework.classId)
  const selectedExamAssignment = exams.find((item) => `${item.exam_id}:${item.class_id}:${item.subject_id}` === selectedExamKey)
  const classCount = new Set(assignments.map((item) => item.class_id)).size
  const activeHomeworkCount = homeworkRecords.filter((item) => item.status === 'published' && new Date(item.deadline) > new Date()).length

  useEffect(() => {
    let active = true
    Promise.all([portalApi.teacherAssignments(), portalApi.teacherHomework(), portalApi.teacherExams()])
      .then(([assignmentResponse, homeworkResponse, examResponse]) => {
        if (!active) return
        setAssignments(assignmentResponse.assignments)
        setHomeworkRecords(homeworkResponse.homework)
        setExams(examResponse.exams)
        const firstAssignment = assignmentResponse.assignments[0]
        if (firstAssignment) setHomework((current) => ({ ...current, classId: firstAssignment.class_id, subjectId: firstAssignment.subject_id }))
        const firstExam = examResponse.exams.find((item) => item.exams.status === 'collecting')
        if (firstExam) {
          setSelectedExamKey(`${firstExam.exam_id}:${firstExam.class_id}:${firstExam.subject_id}`)
          setPerformanceExamId(firstExam.exam_id)
        }
        setError('')
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load teacher assignments.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedExamAssignment) return
    let active = true
    portalApi.markSheet(selectedExamAssignment.exam_id, selectedExamAssignment.class_id, selectedExamAssignment.subject_id)
      .then((response) => {
        if (!active) return
        setMarksheet(response)
        setMarksEntry(Object.fromEntries(response.students.filter((student) => student.score !== null).map((student) => [student.id, Number(student.score)])))
        setError('')
      })
      .catch((cause) => { if (active) { setMarksheet(null); setError(cause instanceof Error ? cause.message : 'Could not load the current class marksheet.') } })
    return () => { active = false }
  }, [selectedExamKey])

  const loadPerformance = async (examId: string) => {
    if (!examId) return
    try {
      const response = await portalApi.teacherPerformance(examId)
      setPerformance(response.performance)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load performance data.')
    }
  }

  const updateMark = (studentId: string, value: string) => {
    if (!value) {
      setMarksEntry((current) => { const next = { ...current }; delete next[studentId]; return next })
      return
    }
    const score = Number(value)
    if (Number.isFinite(score) && score >= 0 && score <= (marksheet?.maxScore ?? 100)) setMarksEntry((current) => ({ ...current, [studentId]: score }))
  }

  const submitMarks = async () => {
    if (!selectedExamAssignment || !marksheet) return
    const missing = marksheet.students.filter((student) => marksEntry[student.id] === undefined)
    if (missing.length) {
      setError(`${missing.length} registered student${missing.length === 1 ? '' : 's'} still need marks for this subject.`)
      return
    }
    try {
      const response = await portalApi.submitMarks({
        examId: selectedExamAssignment.exam_id,
        classId: selectedExamAssignment.class_id,
        subjectId: selectedExamAssignment.subject_id,
        marks: marksheet.students.map((student) => ({ studentId: student.id, score: marksEntry[student.id] })),
      })
      setStatus(`${response.saved} marks submitted to the Examination Officer.`)
      setError('')
    } catch (cause) {
      setStatus('')
      setError(cause instanceof Error ? cause.message : 'Could not submit marks.')
    }
  }

  const postHomework = async (event: React.FormEvent) => {
    event.preventDefault()
    setStatus('')
    setError('')
    if (!homework.classId || !homework.subjectId || !attachment) {
      setError('Choose an assigned class and subject, and attach a PDF or Word file.')
      return
    }
    if (attachment.size > 10 * 1024 * 1024) {
      setError('Homework attachments must be smaller than 10 MB.')
      return
    }
    try {
      const fileBase64 = await fileAsBase64(attachment)
      await portalApi.postHomework({
        ...homework,
        title: homework.title.trim(),
        instructions: homework.instructions.trim(),
        activeFrom: homework.activeMode === 'custom' ? new Date(homework.activeFrom).toISOString() : undefined,
        deadline: new Date(homework.deadline).toISOString(),
        fileBase64,
        fileName: attachment.name,
        contentType: attachment.type,
      })
      const response = await portalApi.teacherHomework()
      setHomeworkRecords(response.homework)
      setHomework((current) => ({ ...current, title: '', instructions: '', activeFrom: '', deadline: '' }))
      setAttachment(null)
      setStatus('Assignment saved and scheduled for the selected class.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload the assignment.')
    }
  }

  const performanceExams = useMemo(() => [...new Map(exams.map((item) => [item.exam_id, item.exams])).values()], [exams])

  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-slate-100">
      <PortalHeader schoolName={schoolInfo.name} activePortal="teachers" activeSection={activeSection} sections={sections} onNavigate={setActiveSection} onLogout={onLogout} />
      <main className="portal-content flex-1 space-y-5">
        {error && <p className="portal-form-status" role="alert">{error}</p>}
        {status && <p className="portal-form-status" role="status">{status}</p>}
        {activeSection === 'overview' && <>
          <section className="portal-page-heading"><div><p className="portal-eyebrow">TEACHING SERVICES</p><h1>Teacher dashboard</h1><p>Your assigned classes, active exams, and daily tasks.</p></div></section>
          {loading ? <p className="portal-empty-state">Loading your teaching assignments…</p> : <>
            <section className="portal-stat-grid"><article className="portal-stat"><span>Assigned class subjects</span><strong>{assignments.length}</strong></article><article className="portal-stat"><span>Classes</span><strong>{classCount}</strong></article><article className="portal-stat"><span>Active assignments</span><strong>{activeHomeworkCount}</strong></article></section>
            <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Class and subject allocation</h2><p>Only these allocations are available for homework and mark entry.</p></div></div><div className="portal-data-table-wrap"><table className="portal-data-table"><thead><tr><th>Class</th><th>Grade</th><th>Subject</th></tr></thead><tbody>{assignments.map((item) => <tr key={`${item.class_id}:${item.subject_id}`}><td>{item.classes.name}</td><td>{item.classes.grade_level}</td><td>{item.subjects.name}</td></tr>)}</tbody></table>{!assignments.length && <p className="portal-empty-state">No active class and subject allocations are linked to your account.</p>}</div></section>
          </>}
        </>}

        {activeSection === 'homework' && <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon"><BookOpen size={18} /></div><div><h2>Post homework</h2><p>Students see the attachment only during its active window.</p></div></div>
          <form onSubmit={postHomework} className="portal-form-stack">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="portal-field">Assigned class<select value={homework.classId} onChange={(event) => { const nextClass = event.target.value; setHomework((current) => ({ ...current, classId: nextClass, subjectId: assignments.find((item) => item.class_id === nextClass)?.subject_id ?? '' })) }} required><option value="">Select an assigned class</option>{[...new Map(assignments.map((item) => [item.class_id, item.classes])).values()].map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
              <label className="portal-field">Assigned subject<select value={homework.subjectId} onChange={(event) => setHomework((current) => ({ ...current, subjectId: event.target.value }))} required><option value="">Select an assigned subject</option>{homeworkSubjects.map((item) => <option key={item.subject_id} value={item.subject_id}>{item.subjects.name}</option>)}</select></label>
              <label className="portal-field">Assignment becomes active<select value={homework.activeMode} onChange={(event) => setHomework((current) => ({ ...current, activeMode: event.target.value as 'now' | 'custom' }))}><option value="now">Now</option><option value="custom">Choose date and time</option></select></label>
            </div>
            {homework.activeMode === 'custom' && <label className="portal-field">Active from<input type="datetime-local" value={homework.activeFrom} onChange={(event) => setHomework((current) => ({ ...current, activeFrom: event.target.value }))} required /></label>}
            <label className="portal-field">Deadline<input type="datetime-local" value={homework.deadline} onChange={(event) => setHomework((current) => ({ ...current, deadline: event.target.value }))} required /></label>
            <label className="portal-field">Assignment title<input value={homework.title} onChange={(event) => setHomework((current) => ({ ...current, title: event.target.value }))} maxLength={120} required /></label>
            <label className="portal-field">Instructions<textarea rows={3} value={homework.instructions} onChange={(event) => setHomework((current) => ({ ...current, instructions: event.target.value }))} maxLength={3000} required /></label>
            <label className="portal-field">Attachment (PDF or Word, max 10 MB)<input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} required /></label>
            <button type="submit" className="portal-primary-button" disabled={loading || !assignments.length}>Upload and post assignment</button>
          </form>
          <div className="portal-assignment-list mt-5">{homeworkRecords.map((item) => <article className="portal-assignment-row" key={item.id}><div className="portal-assignment-subject">{item.classes?.name} · {item.subjects?.name}</div><div className="portal-assignment-copy"><h3>{item.title}</h3><p>{item.original_file_name} · Opens {new Date(item.active_from).toLocaleString()} · Deadline {new Date(item.deadline).toLocaleString()}</p></div><span className="portal-audience-tag">{item.status}</span></article>)}</div>
        </section>}

        {activeSection === 'grades' && <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Exam marksheet</h2><p>Roster is loaded from current active student registrations in your assigned class.</p></div></div>
          <label className="portal-field">Assigned exam, class, subject<select value={selectedExamKey} onChange={(event) => setSelectedExamKey(event.target.value)}><option value="">Select an exam allocation</option>{exams.filter((item) => item.exams.status === 'collecting').map((item) => { const key = `${item.exam_id}:${item.class_id}:${item.subject_id}`; return <option value={key} key={key}>{item.exams.name} · {item.classes.name} · {item.subjects.name}</option> })}</select></label>
          {marksheet && <><div className="portal-data-table-wrap mt-4"><table className="portal-data-table"><thead><tr><th>Student number</th><th>Registered student</th><th>Mark / {marksheet.maxScore}</th></tr></thead><tbody>{marksheet.students.map((student) => <tr key={student.id}><td>{student.student_number}</td><td>{student.full_name}</td><td><input aria-label={`Mark for ${student.full_name}`} type="number" min="0" max={marksheet.maxScore} value={marksEntry[student.id] ?? ''} onChange={(event) => updateMark(student.id, event.target.value)} /></td></tr>)}</tbody></table></div><button className="portal-primary-button mt-4" onClick={() => void submitMarks()}>Submit complete marksheet</button></>}
          {selectedExamAssignment && !marksheet && <p className="portal-empty-state">Loading the registered-student marksheet…</p>}
          {!exams.some((item) => item.exams.status === 'collecting') && <p className="portal-empty-state">No exam allocations are currently accepting marks.</p>}
        </section>}

        {activeSection === 'performance' && <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Subject performance by class</h2><p>Compare class averages for subjects assigned to you.</p></div></div><div className="portal-performance-controls"><label className="portal-field">Exam<select value={performanceExamId} onChange={(event) => setPerformanceExamId(event.target.value)}><option value="">Select an exam</option>{performanceExams.map((exam) => <option key={exam.id} value={exam.id}>{exam.name} · {exam.term}</option>)}</select></label><button className="portal-secondary-button" onClick={() => void loadPerformance(performanceExamId)}>Load comparison</button></div><div className="portal-data-table-wrap mt-4"><table className="portal-data-table"><thead><tr><th>Subject</th><th>Class</th><th>Marks recorded</th><th>Average</th></tr></thead><tbody>{performance.map((item) => <tr key={`${item.subject}:${item.className}`}><td>{item.subject}</td><td>{item.className}</td><td>{item.count}</td><td>{item.average.toFixed(1)}%</td></tr>)}</tbody></table>{!performance.length && <p className="portal-empty-state">Choose an exam and load the class comparison.</p>}</div></section>}
        {activeSection === 'documents' && <DocumentsPanel role="teacher" />}
        {activeSection === 'settings' && <SettingsPanel role="teacher" />}
      </main>
      <Footer schoolInfo={{ name: schoolInfo.name, motto: '', mission: '', vision: '' }} />
    </div>
  )
}