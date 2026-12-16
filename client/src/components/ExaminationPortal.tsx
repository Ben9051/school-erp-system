import { useEffect, useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import Footer from './Footer'
import PortalHeader from './PortalHeader'
import { DocumentsPanel, SettingsPanel } from './PortalTools'
import { ExamAllocation, ExamRecord, portalApi } from '../services/portalApi'

interface SchoolInfo { name: string }
type CoverageRow = { classId: string; className: string; subjectId: string; subjectName: string; teacherEmail: string; registeredCount: number; submittedCount: number; missingStudents: { student_number: string; full_name: string }[] }
type GradeBand = { label: string; min: number; max: number; points: number }

const defaultBands: GradeBand[] = [
  { label: 'E', min: 0, max: 49, points: 1 },
  { label: 'D', min: 50, max: 59, points: 2 },
  { label: 'C', min: 60, max: 69, points: 3 },
  { label: 'B', min: 70, max: 79, points: 4 },
  { label: 'A', min: 80, max: 100, points: 5 },
]

export default function ExaminationPortal({ schoolInfo, onLogout }: { schoolInfo: SchoolInfo; onLogout: () => void }) {
  const [activeSection, setActiveSection] = useState('overview')
  const [exams, setExams] = useState<ExamRecord[]>([])
  const [allocations, setAllocations] = useState<ExamAllocation[]>([])
  const [selectedExamId, setSelectedExamId] = useState('')
  const [coverage, setCoverage] = useState<CoverageRow[]>([])
  const [coverageComplete, setCoverageComplete] = useState(false)
  const [selectedAllocationIds, setSelectedAllocationIds] = useState<string[]>([])
  const [examName, setExamName] = useState('')
  const [term, setTerm] = useState('')
  const [bands, setBands] = useState<GradeBand[]>(defaultBands)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const sections = [
    { id: 'overview', label: 'Dashboard' },
    { id: 'setup', label: 'Exam setup' },
    { id: 'coverage', label: 'Marks coverage' },
    { id: 'grading', label: 'Grading & release' },
    { id: 'documents', label: 'Documents' },
    { id: 'settings', label: 'Settings' },
  ]
  const selectedExam = exams.find((exam) => exam.id === selectedExamId)
  const completedSubjects = coverage.filter((item) => item.missingStudents.length === 0).length
  const missingCount = coverage.reduce((count, item) => count + item.missingStudents.length, 0)

  const refreshExams = async () => {
    const response = await portalApi.exams()
    setExams(response.exams)
    if (!selectedExamId && response.exams[0]) setSelectedExamId(response.exams[0].id)
  }

  useEffect(() => {
    let active = true
    Promise.all([portalApi.exams(), portalApi.examAllocations()])
      .then(([examResponse, allocationResponse]) => {
        if (!active) return
        setExams(examResponse.exams)
        setAllocations(allocationResponse.allocations)
        if (examResponse.exams[0]) setSelectedExamId(examResponse.exams[0].id)
        setError('')
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load examinations.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedExamId) { setCoverage([]); setCoverageComplete(false); return }
    let active = true
    portalApi.coverage(selectedExamId)
      .then((response) => { if (active) { setCoverage(response.coverage); setCoverageComplete(response.complete) } })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load marks coverage.') })
    return () => { active = false }
  }, [selectedExamId])

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault()
    const selected = allocations.filter((item) => selectedAllocationIds.includes(item.id))
    if (!selected.length) { setError('Choose at least one active teacher class and subject allocation.'); return }
    setBusy(true)
    try {
      const response = await portalApi.createExam({ name: examName.trim(), term: term.trim(), subjects: selected.map((item) => ({ classId: item.class_id, subjectId: item.subject_id, teacherEmail: item.teacher_email, maxScore: 100 })) })
      await portalApi.saveGrading(response.exam.id, bands)
      setExamName('')
      setTerm('')
      setSelectedAllocationIds([])
      await refreshExams()
      setSelectedExamId(response.exam.id)
      setStatus('Exam and grading scale created. Teachers can now submit allocated marks.')
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create exam.')
    } finally { setBusy(false) }
  }

  const saveGrading = async () => {
    if (!selectedExamId) return
    setBusy(true)
    try {
      await portalApi.saveGrading(selectedExamId, bands)
      setStatus('Grading scale saved.')
      setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save grading scale.') }
    finally { setBusy(false) }
  }

  const process = async () => {
    if (!selectedExamId) return
    setBusy(true)
    try {
      const result = await portalApi.processExam(selectedExamId)
      await refreshExams()
      setStatus(`${result.processed} student results calculated. Review the report data before releasing.`)
      setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not process results.') }
    finally { setBusy(false) }
  }

  const release = async () => {
    if (!selectedExamId) return
    setBusy(true)
    try {
      await portalApi.releaseExam(selectedExamId)
      await refreshExams()
      setStatus('Results released to the student portal.')
      setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not release results.') }
    finally { setBusy(false) }
  }

  const changeBand = (index: number, field: keyof GradeBand, value: string) => {
    setBands((current) => current.map((band, bandIndex) => bandIndex === index ? { ...band, [field]: field === 'label' ? value : Number(value) } : band))
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-slate-100">
      <PortalHeader schoolName={schoolInfo.name} activePortal="examination" activeSection={activeSection} sections={sections} onNavigate={setActiveSection} onLogout={onLogout} />
      <main className="portal-content flex-1 space-y-5">
        {error && <p className="portal-form-status" role="alert">{error}</p>}
        {status && <p className="portal-form-status" role="status">{status}</p>}

        {activeSection === 'overview' && <>
          <section className="portal-page-heading"><div><p className="portal-eyebrow">ASSESSMENT OFFICE</p><h1>Examinations dashboard</h1><p>Track submissions and release complete results.</p></div></section>
          <section className="portal-stat-grid"><article className="portal-stat"><span>Examinations</span><strong>{exams.length}</strong><small>{exams.filter((exam) => exam.status === 'collecting').length} collecting marks</small></article><article className="portal-stat"><span>Required class-subject rows</span><strong>{coverage.length}</strong><small>{completedSubjects} fully submitted</small></article><article className="portal-stat portal-stat-attention"><span>Missing marks</span><strong>{missingCount}</strong><small>{coverageComplete ? 'All active students accounted for' : 'Must be resolved before processing'}</small></article></section>
          <section className="portal-panel"><div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Exam progress</h2><p>Coverage is checked against active student registrations and required subject allocations.</p></div></div><ExamSelector exams={exams} loading={loading} selectedExamId={selectedExamId} onSelect={setSelectedExamId} /></section>
        </>}

        {activeSection === 'setup' && <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Create exam and required subject entries</h2><p>Every selected allocation becomes a required marksheet row for coverage checks.</p></div></div>
          <form onSubmit={createExam} className="portal-form-stack">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="portal-field">Exam name<input value={examName} onChange={(event) => setExamName(event.target.value)} required placeholder="End of term examination" /></label><label className="portal-field">Term<input value={term} onChange={(event) => setTerm(event.target.value)} required placeholder="Term 1 2027" /></label></div>
            <div className="portal-exam-allocations"><p className="portal-field-label">Select required teacher allocations</p>{allocations.map((item) => <label key={item.id} className="portal-exam-allocation"><input type="checkbox" checked={selectedAllocationIds.includes(item.id)} onChange={(event) => setSelectedAllocationIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /><span><strong>{item.classes.name} · {item.subjects.name}</strong><small>{item.teacher_email}</small></span><small>Max 100</small></label>)}{!allocations.length && <p className="portal-empty-state">No active teacher allocations are configured in the database.</p>}</div>
            <button type="submit" className="portal-primary-button" disabled={busy || !allocations.length}>{busy ? 'Creating…' : 'Create exam and apply grading scale'}</button>
          </form>
        </section>}

        {activeSection === 'coverage' && <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Marks submission coverage</h2><p>Missing entries are calculated from each active class roster.</p></div></div>
          <ExamSelector exams={exams} loading={loading} selectedExamId={selectedExamId} onSelect={setSelectedExamId} />
          <div className="portal-data-table-wrap mt-4"><table className="portal-data-table"><thead><tr><th>Class</th><th>Subject</th><th>Teacher</th><th>Submitted</th><th>Missing</th></tr></thead><tbody>{coverage.map((item) => <tr key={`${item.classId}:${item.subjectId}`}><td>{item.className}</td><td>{item.subjectName}</td><td>{item.teacherEmail}</td><td>{item.submittedCount} / {item.registeredCount}</td><td>{item.missingStudents.length ? <span className="portal-attendance-absent">{item.missingStudents.length}: {item.missingStudents.map((student) => student.student_number).join(', ')}</span> : <span className="portal-attendance-present">Complete</span>}</td></tr>)}</tbody></table>{!coverage.length && <p className="portal-empty-state">Choose an exam with configured class-subject requirements.</p>}</div>
        </section>}

        {activeSection === 'grading' && <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon"><CalendarCheck size={18} /></div><div><h2>Grading, processing, and release</h2><p>Processing is blocked until every current student has every required mark.</p></div></div>
          <ExamSelector exams={exams} loading={loading} selectedExamId={selectedExamId} onSelect={setSelectedExamId} />
          <div className="portal-grading-table"><div className="portal-grading-row portal-grading-heading"><span>Grade</span><span>Minimum</span><span>Maximum</span><span>Points</span></div>{bands.map((band, index) => <div className="portal-grading-row" key={band.label}><input aria-label={`Grade label ${index + 1}`} value={band.label} onChange={(event) => changeBand(index, 'label', event.target.value)} /><input aria-label={`Grade minimum ${index + 1}`} type="number" min="0" max="100" value={band.min} onChange={(event) => changeBand(index, 'min', event.target.value)} /><input aria-label={`Grade maximum ${index + 1}`} type="number" min="0" max="100" value={band.max} onChange={(event) => changeBand(index, 'max', event.target.value)} /><input aria-label={`Grade points ${index + 1}`} type="number" min="0" value={band.points} onChange={(event) => changeBand(index, 'points', event.target.value)} /></div>)}</div>
          <div className="portal-action-row"><button className="portal-secondary-button" onClick={() => void saveGrading()} disabled={busy || !selectedExamId}>Save grading scale</button><button className="portal-primary-button" onClick={() => void process()} disabled={busy || !selectedExamId || selectedExam?.status !== 'collecting' || !coverageComplete}>Process all results</button><button className="portal-primary-button" onClick={() => void release()} disabled={busy || selectedExam?.status !== 'processed'}>Release to students</button></div>
          <p className="portal-helper-text">Current status: {selectedExam?.status ?? 'No exam selected'}{selectedExam?.status === 'collecting' && !coverageComplete ? ` · ${missingCount} marks missing` : ''}</p>
        </section>}

        {activeSection === 'documents' && <DocumentsPanel role="examination" />}
        {activeSection === 'settings' && <SettingsPanel role="examination" />}
      </main>
      <Footer schoolInfo={{ name: schoolInfo.name, motto: '', mission: '', vision: '' }} />
    </div>
  )
}

function ExamSelector({ exams, loading, selectedExamId, onSelect }: { exams: ExamRecord[]; loading: boolean; selectedExamId: string; onSelect: (id: string) => void }) {
  return <label className="portal-field">Examination<select value={selectedExamId} onChange={(event) => onSelect(event.target.value)} disabled={loading}><option value="">Select an exam</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.name} · {exam.term} · {exam.status}</option>)}</select></label>
}