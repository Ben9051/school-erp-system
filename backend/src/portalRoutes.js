import express from 'express'
import { basename } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const MAX_HOMEWORK_BYTES = 10 * 1024 * 1024
const ALLOWED_HOMEWORK_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

const normalizeRole = (role = '') => role.toLowerCase().replace(/[\s-]+/g, '_')
const roleIs = (role, ...allowed) => allowed.includes(normalizeRole(role))
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)
const httpError = (status, message, details) => Object.assign(new Error(message), { status, details })
const sendDbError = (res, error) => res.status(400).json({ error: error.message || 'Database request failed' })

export function createPortalRouter({ supabase, serviceSupabase }) {
  const router = express.Router()

  router.use(wrap(async (req, res, next) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')
    if (!token) throw httpError(401, 'Sign in to access school records.')

    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData.user?.email) throw httpError(401, 'Your session has expired. Sign in again.')

    const userDb = createUserClient(supabase, token)
    const profileDb = serviceSupabase || userDb
    const { data: profile, error: profileError } = await profileDb
      .from('profiles')
      .select('email, role, title, can_login')
      .eq('email', authData.user.email)
      .single()

    if (profileError || !profile || profile.can_login === false) throw httpError(403, 'This account does not have school portal access.')

    req.schoolUser = authData.user
    req.schoolProfile = profile
    req.db = serviceSupabase || userDb
    req.storage = serviceSupabase || userDb
    next()
  }))

  router.get('/me', wrap(async (req, res) => {
    res.json({ user: req.schoolProfile, userId: req.schoolUser.id })
  }))

  router.get('/teacher/assignments', requireRole('teacher'), wrap(async (req, res) => {
    const { data, error } = await req.db
      .from('teacher_assignments')
      .select('class_id, subject_id, classes(id, name, grade_level), subjects(id, name)')
      .eq('teacher_email', req.schoolProfile.email)
      .eq('active', true)
      .order('class_id')
    if (error) return sendDbError(res, error)
    res.json({ assignments: data ?? [] })
  }))

  router.get('/teacher/homework', requireRole('teacher'), wrap(async (req, res) => {
    const { data, error } = await req.db
      .from('homework')
      .select('id, title, instructions, active_from, deadline, status, original_file_name, class_id, subject_id, classes(name), subjects(name)')
      .eq('teacher_email', req.schoolProfile.email)
      .order('created_at', { ascending: false })
    if (error) return sendDbError(res, error)
    res.json({ homework: data ?? [] })
  }))

  router.get('/teacher/exams', requireRole('teacher'), wrap(async (req, res) => {
    const { data: assignments, error: assignmentError } = await req.db
      .from('teacher_assignments')
      .select('class_id, subject_id')
      .eq('teacher_email', req.schoolProfile.email)
      .eq('active', true)
    if (assignmentError) return sendDbError(res, assignmentError)
    const classIds = [...new Set((assignments ?? []).map((item) => item.class_id))]
    if (!classIds.length) return res.json({ exams: [] })
    const { data, error } = await req.db
      .from('exam_subjects')
      .select('exam_id, class_id, subject_id, max_score, exams(id, name, term, status), classes(name), subjects(name)')
      .in('class_id', classIds)
      .eq('teacher_email', req.schoolProfile.email)
    if (error) return sendDbError(res, error)
    res.json({ exams: data ?? [] })
  }))

  router.post('/teacher/homework', requireRole('teacher'), wrap(async (req, res) => {
    const { classId, subjectId, title, instructions, activeMode, activeFrom, deadline, fileBase64, fileName, contentType } = req.body
    if (!classId || !subjectId || !title?.trim() || !instructions?.trim() || !deadline) throw httpError(400, 'Complete the class, subject, assignment details, and deadline.')
    await assertTeachingAssignment(req.db, req.schoolProfile.email, classId, subjectId)

    const startsAt = activeMode === 'custom' ? new Date(activeFrom) : new Date()
    const dueAt = new Date(deadline)
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(dueAt.getTime()) || dueAt <= startsAt) throw httpError(400, 'The deadline must be later than the activation time.')
    if (!fileBase64 || !fileName || !ALLOWED_HOMEWORK_TYPES.has(contentType)) throw httpError(400, 'Attach a PDF or Word document to the assignment.')

    const safeName = basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_')
    const file = Buffer.from(String(fileBase64).replace(/^data:[^;]+;base64,/, ''), 'base64')
    if (!file.length || file.length > MAX_HOMEWORK_BYTES) throw httpError(413, 'Homework attachments must be smaller than 10 MB.')

    const storagePath = `${req.schoolUser.id}/${Date.now()}-${safeName}`
    const { error: uploadError } = await req.storage.storage
      .from('homework-files')
      .upload(storagePath, file, { contentType, upsert: false })
    if (uploadError) return sendDbError(res, uploadError)

    const { data, error } = await req.db.from('homework').insert({
      teacher_email: req.schoolProfile.email,
      teacher_name: req.schoolProfile.title || req.schoolProfile.email,
      class_id: classId,
      subject_id: subjectId,
      title: title.trim(),
      instructions: instructions.trim(),
      storage_path: storagePath,
      original_file_name: safeName,
      mime_type: contentType,
      active_from: startsAt.toISOString(),
      deadline: dueAt.toISOString(),
      status: 'published',
    }).select('id, title, instructions, active_from, deadline, original_file_name, class_id, subject_id').single()

    if (error) {
      await req.storage.storage.from('homework-files').remove([storagePath])
      return sendDbError(res, error)
    }
    res.status(201).json({ assignment: data })
  }))

  router.get('/teacher/marksheet', requireRole('teacher'), wrap(async (req, res) => {
    const { examId, classId, subjectId } = req.query
    if (!examId || !classId || !subjectId) throw httpError(400, 'Select an exam, class, and subject.')
    await assertTeachingAssignment(req.db, req.schoolProfile.email, classId, subjectId)
    const { data: examSubject, error: examSubjectError } = await req.db
      .from('exam_subjects')
      .select('max_score, exams!inner(id, name, term, status), subjects(name), classes(name)')
      .eq('exam_id', examId)
      .eq('class_id', classId)
      .eq('subject_id', subjectId)
      .eq('teacher_email', req.schoolProfile.email)
      .maybeSingle()
    if (examSubjectError) return sendDbError(res, examSubjectError)
    if (!examSubject || examSubject.exams.status !== 'collecting') throw httpError(409, 'This exam is not accepting marks for your class and subject.')

    const { data: students, error: studentError } = await req.db
      .from('students')
      .select('id, student_number, full_name')
      .eq('class_id', classId)
      .eq('status', 'active')
      .order('full_name')
    if (studentError) return sendDbError(res, studentError)
    const studentIds = (students ?? []).map((student) => student.id)
    const { data: marks, error: marksError } = studentIds.length
      ? await req.db.from('exam_marks').select('student_id, score').eq('exam_id', examId).eq('subject_id', subjectId).in('student_id', studentIds)
      : { data: [], error: null }
    if (marksError) return sendDbError(res, marksError)
    const scoreByStudent = new Map((marks ?? []).map((mark) => [mark.student_id, mark.score]))
    res.json({
      exam: examSubject.exams,
      class: examSubject.classes,
      subject: examSubject.subjects,
      maxScore: examSubject.max_score,
      students: (students ?? []).map((student) => ({ ...student, score: scoreByStudent.get(student.id) ?? null })),
    })
  }))

  router.post('/teacher/marks', requireRole('teacher'), wrap(async (req, res) => {
    const { examId, classId, subjectId, marks } = req.body
    if (!examId || !classId || !subjectId || !Array.isArray(marks) || !marks.length) throw httpError(400, 'Submit marks with an exam, class, and subject.')
    await assertTeachingAssignment(req.db, req.schoolProfile.email, classId, subjectId)

    const { data: examSubject, error: examSubjectError } = await req.db
      .from('exam_subjects')
      .select('max_score, exams!inner(status)')
      .eq('exam_id', examId)
      .eq('class_id', classId)
      .eq('subject_id', subjectId)
      .eq('teacher_email', req.schoolProfile.email)
      .maybeSingle()
    if (examSubjectError) return sendDbError(res, examSubjectError)
    if (!examSubject || examSubject.exams.status !== 'collecting') throw httpError(409, 'This exam is not collecting marks for this teacher assignment.')

    const ids = [...new Set(marks.map((mark) => mark.studentId))]
    if (ids.length !== marks.length) throw httpError(400, 'A student may only appear once in a marks submission.')
    const { data: students, error: studentsError } = await req.db
      .from('students')
      .select('id')
      .eq('class_id', classId)
      .eq('status', 'active')
      .in('id', ids)
    if (studentsError) return sendDbError(res, studentsError)
    if ((students ?? []).length !== ids.length) throw httpError(403, 'One or more students are not currently registered in this assigned class.')

    const rows = marks.map((mark) => {
      const score = Number(mark.score)
      if (!Number.isFinite(score) || score < 0 || score > Number(examSubject.max_score)) throw httpError(400, `Marks must be between 0 and ${examSubject.max_score}.`)
      return { exam_id: examId, student_id: mark.studentId, subject_id: subjectId, teacher_email: req.schoolProfile.email, score, submitted_at: new Date().toISOString() }
    })
    const { data, error } = await req.db.from('exam_marks').upsert(rows, { onConflict: 'exam_id,student_id,subject_id' }).select('student_id, subject_id, score, submitted_at')
    if (error) return sendDbError(res, error)
    res.json({ saved: data?.length ?? rows.length })
  }))

  router.get('/teacher/performance', requireRole('teacher'), wrap(async (req, res) => {
    const { examId } = req.query
    if (!examId) throw httpError(400, 'Select an exam to review subject performance.')
    const { data: assignments, error: assignmentError } = await req.db
      .from('teacher_assignments')
      .select('subject_id')
      .eq('teacher_email', req.schoolProfile.email)
      .eq('active', true)
    if (assignmentError) return sendDbError(res, assignmentError)
    const subjectIds = [...new Set((assignments ?? []).map((item) => item.subject_id))]
    if (!subjectIds.length) return res.json({ performance: [] })
    const { data, error } = await req.db
      .from('exam_marks')
      .select('score, subject_id, students!inner(class_id, classes(name)), subjects(name)')
      .eq('exam_id', examId)
      .in('subject_id', subjectIds)
    if (error) return sendDbError(res, error)
    const groups = new Map()
    for (const mark of data ?? []) {
      const className = mark.students?.classes?.name ?? 'Unknown class'
      const subjectName = mark.subjects?.name ?? 'Unknown subject'
      const key = `${subjectName}:${className}`
      const group = groups.get(key) ?? { subject: subjectName, className, total: 0, count: 0 }
      group.total += Number(mark.score)
      group.count += 1
      groups.set(key, group)
    }
    res.json({ performance: [...groups.values()].map((item) => ({ ...item, average: item.count ? +(item.total / item.count).toFixed(2) : 0 })) })
  }))

  router.get('/student/homework', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    const now = new Date().toISOString()
      const { data, error } = await req.db
        .from('homework')
        .select('id, title, instructions, active_from, deadline, storage_path, original_file_name, mime_type, teacher_name, classes(name), subjects(name)')
        .eq('class_id', student.class_id)
        .eq('status', 'published')
        .lte('active_from', now)
        .gt('deadline', now)
        .order('deadline')
    if (error) return sendDbError(res, error)
    const homework = await Promise.all((data ?? []).map(async (item) => {
      const { data: signed, error: signedError } = await req.storage.storage.from('homework-files').createSignedUrl(item.storage_path, 3600)
      return { ...item, downloadUrl: signedError ? null : signed?.signedUrl ?? null }
    }))
    const homeworkIds = homework.map((item) => item.id)
    const { data: completions, error: completionsError } = homeworkIds.length
      ? await req.db.from('homework_completions').select('homework_id').eq('student_id', student.id).in('homework_id', homeworkIds)
      : { data: [], error: null }
    if (completionsError) return sendDbError(res, completionsError)
    const completed = new Set((completions ?? []).map((item) => item.homework_id))
    res.json({ homework: homework.map((item) => ({ ...item, isCompleted: completed.has(item.id) })) })
  }))

  router.get('/student/profile', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    res.json({ student })
  }))

  router.get('/communications/notices', wrap(async (req, res) => {
    const role = normalizeRole(req.schoolProfile.role)
    let query = req.db.from('school_notices').select('id, title, message, audience, class_id, published_by, published_at').eq('active', true).order('published_at', { ascending: false })
    if (roleIs(role, 'student', 'parent', 'guardian')) {
      const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
      query = query.or(`class_id.is.null,class_id.eq.${student.class_id}`)
      query = query.in('audience', roleIs(role, 'student') ? ['students', 'families'] : ['parents', 'families'])
    }
    const { data, error } = await query
    if (error) return sendDbError(res, error)
    res.json({ notices: data ?? [] })
  }))

  router.post('/communications/notices', requireRole('admin'), wrap(async (req, res) => {
    const { title, message, audience, classId } = req.body
    if (!title?.trim() || !message?.trim() || !['students', 'parents', 'families', 'staff'].includes(audience)) throw httpError(400, 'Enter a notice title, message, and valid audience.')
    const { data, error } = await req.db.from('school_notices').insert({ title: title.trim(), message: message.trim(), audience, class_id: classId || null, published_by: req.schoolProfile.email }).select('id, title, message, audience, class_id, published_by, published_at').single()
    if (error) return sendDbError(res, error)
    res.status(201).json({ notice: data })
  }))

  router.get('/communications/students', requireRole('admin', 'teacher'), wrap(async (req, res) => {
    const { data, error } = await req.db.from('students').select('id, student_number, full_name, class_id, classes(name)').eq('status', 'active').order('full_name')
    if (error) return sendDbError(res, error)
    res.json({ students: data ?? [] })
  }))

  router.get('/communications/messages', wrap(async (req, res) => {
    const studentId = String(req.query.studentId ?? '')
    if (!studentId) throw httpError(400, 'Select a student conversation.')
    if (roleIs(req.schoolProfile.role, 'student', 'parent', 'guardian')) {
      const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
      if (student.id !== studentId) throw httpError(403, 'You may only access your own family conversation.')
    } else if (!roleIs(req.schoolProfile.role, 'admin', 'teacher')) {
      throw httpError(403, 'Your school role cannot access family messages.')
    }
    const { data, error } = await req.db.from('family_messages').select('id, student_id, sender_email, sender_display, sender_role, message, created_at').eq('student_id', studentId).order('created_at')
    if (error) return sendDbError(res, error)
    res.json({ messages: data ?? [] })
  }))

  router.post('/communications/messages', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    const message = String(req.body.message ?? '').trim()
    if (!message || message.length > 1000) throw httpError(400, 'Enter a message of 1,000 characters or fewer.')
    const senderRole = roleIs(req.schoolProfile.role, 'student') ? 'student' : 'parent'
    const { data, error } = await req.db.from('family_messages').insert({ student_id: student.id, sender_email: req.schoolProfile.email, sender_display: senderRole === 'student' ? student.full_name : req.schoolProfile.title || 'Parent/Guardian', sender_role: senderRole, message }).select('id, student_id, sender_email, sender_display, sender_role, message, created_at').single()
    if (error) return sendDbError(res, error)
    res.status(201).json({ message: data })
  }))

  router.post('/communications/messages/:studentId/reply', requireRole('admin', 'teacher'), wrap(async (req, res) => {
    const message = String(req.body.message ?? '').trim()
    if (!message || message.length > 1000) throw httpError(400, 'Enter a message of 1,000 characters or fewer.')
    const { data: student, error: studentError } = await req.db.from('students').select('id').eq('id', req.params.studentId).maybeSingle()
    if (studentError) return sendDbError(res, studentError)
    if (!student) throw httpError(404, 'Student not found.')
    const { data, error } = await req.db.from('family_messages').insert({ student_id: student.id, sender_email: req.schoolProfile.email, sender_display: req.schoolProfile.title || 'School Office', sender_role: 'school', message }).select('id, student_id, sender_email, sender_display, sender_role, message, created_at').single()
    if (error) return sendDbError(res, error)
    res.status(201).json({ message: data })
  }))

  router.patch('/student/profile', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    const { studentEmail, guardianName, guardianEmail } = req.body
    const updates = {
      student_email: String(studentEmail ?? '').trim(),
      guardian_name: String(guardianName ?? '').trim(),
      guardian_email: String(guardianEmail ?? '').trim(),
    }
    if (!updates.student_email || !updates.guardian_name || !updates.guardian_email) throw httpError(400, 'Student and guardian contact details are required.')
    const { data, error } = await req.db.from('students').update(updates).eq('id', student.id).select('id, student_number, full_name, student_email, guardian_name, guardian_email, class_id, classes(name)').single()
    if (error) return sendDbError(res, error)
    res.json({ student: data })
  }))

  router.post('/student/homework/:homeworkId/complete', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    const { data: assignment, error: assignmentError } = await req.db
      .from('homework')
      .select('id, class_id, active_from, deadline, status')
      .eq('id', req.params.homeworkId)
      .maybeSingle()
    if (assignmentError) return sendDbError(res, assignmentError)
    const now = new Date().toISOString()
    if (!assignment || assignment.class_id !== student.class_id || assignment.status !== 'published' || assignment.active_from > now || assignment.deadline <= now) throw httpError(404, 'This active assignment is not available to the student.')
    const { error } = await req.db.from('homework_completions').upsert({ homework_id: assignment.id, student_id: student.id, completed_at: now }, { onConflict: 'homework_id,student_id' })
    if (error) return sendDbError(res, error)
    res.json({ completed: true })
  }))

  router.get('/student/results', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    const { data, error } = await req.db
        .from('exam_results')
        .select('total_score, average_score, overall_grade, class_rank, exams!inner(id, name, term, status, released_at)')
      .eq('student_id', student.id)
      .eq('exams.status', 'released')
      .order('released_at', { foreignTable: 'exams', ascending: false })
    if (error) return sendDbError(res, error)
    const examIds = [...new Set((data ?? []).map((item) => item.exams.id))]
    const { data: subjectMarks, error: subjectMarksError } = examIds.length
      ? await req.db.from('exam_marks').select('exam_id, score, subjects(name)').eq('student_id', student.id).in('exam_id', examIds)
      : { data: [], error: null }
    if (subjectMarksError) return sendDbError(res, subjectMarksError)
    res.json({ results: (data ?? []).map((item) => ({ ...item, subjects: (subjectMarks ?? []).filter((mark) => mark.exam_id === item.exams.id) })) })
  }))

  router.get('/student/fees', requireRole('student', 'parent', 'guardian'), wrap(async (req, res) => {
    const student = await getStudentForProfile(req.db, req.schoolUser, req.schoolProfile)
    const { data, error } = await req.db.from('fee_accounts').select('id, term, total_due, amount_paid, balance, updated_at').eq('student_id', student.id).order('updated_at', { ascending: false })
    if (error) return sendDbError(res, error)
    const terms = [...new Set((data ?? []).map((account) => account.term))]
    const { data: payments, error: paymentsError } = terms.length
      ? await req.db.from('fee_payments').select('id, receipt_number, term, amount, method, reference, paid_at').eq('student_id', student.id).in('term', terms).order('paid_at', { ascending: false })
      : { data: [], error: null }
    if (paymentsError) return sendDbError(res, paymentsError)
    res.json({ accounts: data ?? [], payments: payments ?? [] })
  }))

  router.get('/exams', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const { data, error } = await req.db.from('exams').select('id, name, term, status, grading_system, created_at, released_at').order('created_at', { ascending: false })
    if (error) return sendDbError(res, error)
    res.json({ exams: data ?? [] })
  }))

  router.get('/exams/allocations', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const { data, error } = await req.db
      .from('teacher_assignments')
      .select('id, teacher_email, class_id, subject_id, classes(name, grade_level), subjects(name)')
      .eq('active', true)
      .order('teacher_email')
    if (error) return sendDbError(res, error)
    res.json({ allocations: data ?? [] })
  }))

  router.post('/exams', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const { name, term, subjects } = req.body
    if (!name?.trim() || !term?.trim() || !Array.isArray(subjects) || !subjects.length) throw httpError(400, 'Provide an exam name, term, and at least one class-subject-teacher allocation.')
    const teacherEmails = [...new Set(subjects.map((item) => item.teacherEmail))]
    const { data: allocations, error: allocationError } = await req.db.from('teacher_assignments').select('teacher_email, class_id, subject_id').eq('active', true).in('teacher_email', teacherEmails)
    if (allocationError) return sendDbError(res, allocationError)
    const validAllocations = new Set((allocations ?? []).map((item) => `${item.teacher_email}:${item.class_id}:${item.subject_id}`))
    for (const item of subjects) {
      if (!validAllocations.has(`${item.teacherEmail}:${item.classId}:${item.subjectId}`)) throw httpError(400, 'Every exam subject must be assigned to a teacher who teaches that class and subject.')
      if (!Number.isFinite(Number(item.maxScore)) || Number(item.maxScore) <= 0) throw httpError(400, 'Each subject requires a positive maximum score.')
    }
    const { data: exam, error } = await req.db.from('exams').insert({ name: name.trim(), term: term.trim(), status: 'collecting' }).select('id, name, term, status').single()
    if (error) return sendDbError(res, error)
    const rows = subjects.map((item) => ({ exam_id: exam.id, class_id: item.classId, subject_id: item.subjectId, teacher_email: item.teacherEmail, max_score: Number(item.maxScore) }))
    const { error: subjectsError } = await req.db.from('exam_subjects').insert(rows)
    if (subjectsError) {
      await req.db.from('exams').delete().eq('id', exam.id)
      return sendDbError(res, subjectsError)
    }
    res.status(201).json({ exam })
  }))

  router.put('/exams/:examId/grading', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const bands = req.body.gradingSystem
    validateGradeBands(bands)
    const { data: exam, error: examError } = await req.db.from('exams').select('status').eq('id', req.params.examId).maybeSingle()
    if (examError) return sendDbError(res, examError)
    if (!exam || exam.status !== 'collecting') throw httpError(409, 'Grading can only be changed before results are processed.')
    const { error } = await req.db.from('exams').update({ grading_system: bands }).eq('id', req.params.examId)
    if (error) return sendDbError(res, error)
    res.json({ saved: true })
  }))

  router.get('/exams/:examId/coverage', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const { data: requirements, error: requirementsError } = await req.db
      .from('exam_subjects')
      .select('class_id, subject_id, teacher_email, max_score, classes(name), subjects(name)')
      .eq('exam_id', req.params.examId)
    if (requirementsError) return sendDbError(res, requirementsError)
    const coverage = []
    for (const requirement of requirements ?? []) {
      const { data: students, error: studentsError } = await req.db.from('students').select('id, student_number, full_name').eq('class_id', requirement.class_id).eq('status', 'active')
      if (studentsError) return sendDbError(res, studentsError)
      const ids = (students ?? []).map((student) => student.id)
      const { data: marks, error: marksError } = ids.length
        ? await req.db.from('exam_marks').select('student_id').eq('exam_id', req.params.examId).eq('subject_id', requirement.subject_id).in('student_id', ids)
        : { data: [], error: null }
      if (marksError) return sendDbError(res, marksError)
      const submitted = new Set((marks ?? []).map((item) => item.student_id))
      const missing = (students ?? []).filter((student) => !submitted.has(student.id))
      coverage.push({ classId: requirement.class_id, className: requirement.classes?.name, subjectId: requirement.subject_id, subjectName: requirement.subjects?.name, teacherEmail: requirement.teacher_email, registeredCount: ids.length, submittedCount: submitted.size, missingStudents: missing })
    }
    res.json({ complete: coverage.length > 0 && coverage.every((item) => item.missingStudents.length === 0), coverage })
  }))

  router.post('/exams/:examId/process', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const { data: exam, error: examError } = await req.db.from('exams').select('id, status, grading_system').eq('id', req.params.examId).maybeSingle()
    if (examError) return sendDbError(res, examError)
    if (!exam || exam.status !== 'collecting') throw httpError(409, 'Only an exam collecting marks can be processed.')
    const { data: requirements, error: requirementsError } = await req.db.from('exam_subjects').select('class_id, subject_id, max_score').eq('exam_id', exam.id)
    if (requirementsError) return sendDbError(res, requirementsError)
    if (!requirements?.length) throw httpError(409, 'Add required class subjects before processing results.')

    const marksByStudent = new Map()
    const missingEntries = []
    for (const requirement of requirements) {
      const { data: students, error: studentsError } = await req.db.from('students').select('id, student_number, full_name').eq('class_id', requirement.class_id).eq('status', 'active')
      if (studentsError) return sendDbError(res, studentsError)
      const ids = (students ?? []).map((student) => student.id)
      const { data: marks, error: marksError } = ids.length
        ? await req.db.from('exam_marks').select('student_id, score').eq('exam_id', exam.id).eq('subject_id', requirement.subject_id).in('student_id', ids)
        : { data: [], error: null }
      if (marksError) return sendDbError(res, marksError)
      const markByStudent = new Map((marks ?? []).map((mark) => [mark.student_id, Number(mark.score)]))
      for (const student of students ?? []) {
        if (!markByStudent.has(student.id)) {
          missingEntries.push({ studentId: student.id, studentNumber: student.student_number, studentName: student.full_name, classId: requirement.class_id, subjectId: requirement.subject_id })
          continue
        }
        const row = marksByStudent.get(student.id) ?? { student, total: 0, normalizedTotal: 0, subjects: 0 }
        row.total += markByStudent.get(student.id)
        row.normalizedTotal += markByStudent.get(student.id) / Number(requirement.max_score) * 100
        row.subjects += 1
        marksByStudent.set(student.id, row)
      }
    }
    if (missingEntries.length) throw Object.assign(httpError(409, 'Results cannot be processed until every registered student has a mark for every required subject.'), { details: { missingEntries } })

    const bands = exam.grading_system
    validateGradeBands(bands)
    const rows = [...marksByStudent.values()].map((item) => ({
      exam_id: exam.id,
      student_id: item.student.id,
      class_id: item.student.class_id,
      total_score: item.total,
      average_score: item.subjects ? item.normalizedTotal / item.subjects : 0,
      overall_grade: gradeForScore(item.subjects ? item.normalizedTotal / item.subjects : 0, bands),
    }))
    const byClass = new Map()
    for (const row of rows) {
      const current = byClass.get(row.class_id) ?? []
      current.push(row)
      byClass.set(row.class_id, current)
    }
    for (const classRows of byClass.values()) {
      classRows.sort((left, right) => right.average_score - left.average_score)
      let previousScore = null
      let rank = 0
      classRows.forEach((row, index) => {
        if (row.average_score !== previousScore) rank = index + 1
        row.class_rank = rank
        previousScore = row.average_score
      })
    }
    const { error: resultError } = await req.db.from('exam_results').upsert(rows, { onConflict: 'exam_id,student_id' })
    if (resultError) return sendDbError(res, resultError)
    const { error: updateError } = await req.db.from('exams').update({ status: 'processed' }).eq('id', exam.id)
    if (updateError) return sendDbError(res, updateError)
    res.json({ processed: rows.length, results: rows })
  }))

  router.post('/exams/:examId/release', requireRole('examination_officer', 'exam_officer', 'admin'), wrap(async (req, res) => {
    const { data: exam, error } = await req.db.from('exams').select('id, status').eq('id', req.params.examId).maybeSingle()
    if (error) return sendDbError(res, error)
    if (!exam || exam.status !== 'processed') throw httpError(409, 'Process a complete exam before releasing results.')
    const { error: releaseError } = await req.db.from('exams').update({ status: 'released', released_at: new Date().toISOString() }).eq('id', exam.id)
    if (releaseError) return sendDbError(res, releaseError)
    res.json({ released: true })
  }))

  router.put('/finance/students/:studentId/fees', requireRole('finance', 'finance_officer', 'admin'), wrap(async (req, res) => {
    const { term, totalDue, amountPaid } = req.body
    const due = Number(totalDue)
    const paid = Number(amountPaid)
    if (!term?.trim() || !Number.isFinite(due) || due < 0 || !Number.isFinite(paid) || paid < 0) throw httpError(400, 'Provide a term and valid non-negative charge and paid amounts.')
    const { data: student, error: studentError } = await req.db.from('students').select('id').eq('id', req.params.studentId).maybeSingle()
    if (studentError) return sendDbError(res, studentError)
    if (!student) throw httpError(404, 'Student not found.')
      const { data, error } = await req.db.from('fee_accounts').upsert({ student_id: student.id, term: term.trim(), total_due: due, amount_paid: paid, updated_at: new Date().toISOString() }, { onConflict: 'student_id,term' }).select('id, student_id, term, total_due, amount_paid, balance, updated_at').single()
    if (error) return sendDbError(res, error)
    res.json({ account: data })
  }))

  router.get('/finance/students', requireRole('finance', 'finance_officer', 'admin'), wrap(async (req, res) => {
    const { data, error } = await req.db
      .from('students')
      .select('id, student_number, full_name, class_id, classes(name), fee_accounts(id, term, total_due, amount_paid, balance, updated_at)')
      .eq('status', 'active')
      .order('full_name')
    if (error) return sendDbError(res, error)
    res.json({ students: data ?? [] })
  }))

  router.get('/finance/payments', requireRole('finance', 'finance_officer', 'admin'), wrap(async (req, res) => {
    const { data, error } = await req.db
      .from('fee_payments')
      .select('id, receipt_number, student_id, term, amount, method, reference, paid_at, students!inner(student_number, full_name, classes(name))')
      .order('paid_at', { ascending: false })
    if (error) return sendDbError(res, error)
    res.json({ payments: data ?? [] })
  }))

  router.post('/finance/payments', requireRole('finance', 'finance_officer', 'admin'), wrap(async (req, res) => {
    const { studentId, term, amount, method, reference } = req.body
    const paymentAmount = Number(amount)
    if (!studentId || !term?.trim() || !Number.isFinite(paymentAmount) || paymentAmount <= 0) throw httpError(400, 'Choose a student and term and enter a positive payment amount.')
    if (!['mobile_money', 'bank_slip', 'cash_receipt'].includes(method)) throw httpError(400, 'Select a supported payment method.')
    const { data, error } = await req.db.rpc('record_fee_payment', {
      p_student_id: studentId,
      p_term: term.trim(),
      p_amount: paymentAmount,
      p_method: method,
      p_reference: reference ?? '',
      p_recorded_by: req.schoolProfile.email,
    })
    if (error) return sendDbError(res, error)
    res.status(201).json({ payment: Array.isArray(data) ? data[0] : data })
  }))

  router.get('/finance/accounts', requireRole('finance', 'finance_officer', 'admin'), wrap(async (req, res) => {
    const { data, error } = await req.db
      .from('fee_accounts')
      .select('id, student_id, term, total_due, amount_paid, balance, updated_at, students!inner(student_number, full_name, class_id, classes(name))')
      .order('updated_at', { ascending: false })
    if (error) return sendDbError(res, error)
    res.json({ accounts: data ?? [] })
  }))

  router.get('/admin/site-content', requireRole('admin'), wrap(async (req, res) => {
    const [{ data: content, error: contentError }, { data: photos, error: photosError }] = await Promise.all([
      req.db.from('school_site_content').select('*').eq('id', 'main').maybeSingle(),
      req.db.from('school_site_photos').select('id, storage_path, original_file_name, alt_text, description, sort_order, created_at').eq('active', true).order('sort_order').order('created_at', { ascending: false }),
    ])
    if (contentError) return sendDbError(res, contentError)
    if (photosError) return sendDbError(res, photosError)
    const withUrls = await Promise.all((photos ?? []).map(async (photo) => {
      const { data } = await req.storage.storage.from('school-site-media').createSignedUrl(photo.storage_path, 86400)
      return { ...photo, image_url: data?.signedUrl ?? null }
    }))
    res.json({ content, photos: withUrls })
  }))

  router.put('/admin/site-content', requireRole('admin'), wrap(async (req, res) => {
    const { heroHeading, heroCopy, aboutCopy, contactEmail, contactPhone, contactAddress, mapLocation, subjects, activities } = req.body
    if (!heroHeading?.trim() || !heroCopy?.trim() || !aboutCopy?.trim()) throw httpError(400, 'Add a heading, introduction, and about-school description.')
    if (!Array.isArray(subjects) || !Array.isArray(activities)) throw httpError(400, 'Subjects and activities must be lists.')
    const { data, error } = await req.db.from('school_site_content').upsert({
      id: 'main', hero_heading: heroHeading.trim(), hero_copy: heroCopy.trim(), about_copy: aboutCopy.trim(),
      contact_email: String(contactEmail ?? '').trim(), contact_phone: String(contactPhone ?? '').trim(),
      contact_address: String(contactAddress ?? '').trim(), map_location: String(mapLocation ?? '').trim(),
      subjects: subjects.map((item) => String(item).trim()).filter(Boolean),
      activities: activities.map((item) => String(item).trim()).filter(Boolean),
      updated_at: new Date().toISOString(), updated_by: req.schoolProfile.email,
    }).select('*').single()
    if (error) return sendDbError(res, error)
    res.json({ content: data })
  }))

  router.post('/admin/site-photos', requireRole('admin'), wrap(async (req, res) => {
    const { fileBase64, fileName, contentType, altText, description } = req.body
    if (!fileBase64 || !fileName || !['image/jpeg', 'image/png', 'image/webp'].includes(contentType) || !altText?.trim() || !description?.trim()) throw httpError(400, 'Provide a JPG, PNG, or WebP photo with descriptive alt text and a caption.')
    const file = Buffer.from(String(fileBase64).replace(/^data:[^;]+;base64,/, ''), 'base64')
    if (!file.length || file.length > MAX_HOMEWORK_BYTES) throw httpError(413, 'Website photos must be smaller than 10 MB.')
    const safeName = basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${req.schoolUser.id}/${Date.now()}-${safeName}`
    const { error: uploadError } = await req.storage.storage.from('school-site-media').upload(storagePath, file, { contentType, upsert: false })
    if (uploadError) return sendDbError(res, uploadError)
    const { data, error } = await req.db.from('school_site_photos').insert({
      storage_path: storagePath, original_file_name: safeName, mime_type: contentType,
      alt_text: altText.trim(), description: description.trim(), created_by: req.schoolProfile.email,
    }).select('id, storage_path, original_file_name, alt_text, description, sort_order, created_at').single()
    if (error) {
      await req.storage.storage.from('school-site-media').remove([storagePath])
      return sendDbError(res, error)
    }
    const { data: signed } = await req.storage.storage.from('school-site-media').createSignedUrl(storagePath, 86400)
    res.status(201).json({ photo: { ...data, image_url: signed?.signedUrl ?? null } })
  }))

  router.delete('/admin/site-photos/:photoId', requireRole('admin'), wrap(async (req, res) => {
    const { data: photo, error: photoError } = await req.db.from('school_site_photos').select('id, storage_path').eq('id', req.params.photoId).maybeSingle()
    if (photoError) return sendDbError(res, photoError)
    if (!photo) throw httpError(404, 'Photo not found.')
    const { error: deleteError } = await req.db.from('school_site_photos').delete().eq('id', photo.id)
    if (deleteError) return sendDbError(res, deleteError)
    await req.storage.storage.from('school-site-media').remove([photo.storage_path])
    res.json({ deleted: true })
  }))

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    res.status(error.status || 500).json({ error: error.message || 'Portal request failed', ...(error.details ? { details: error.details } : {}) })
  })

  return router
}

export function createPublicSiteRouter({ supabase, serviceSupabase }) {
  const router = express.Router()
  const db = serviceSupabase || supabase
  const storage = serviceSupabase || supabase
  router.get('/site', wrap(async (req, res) => {
    const [{ data: content, error: contentError }, { data: photos, error: photosError }, { data: notices, error: noticesError }] = await Promise.all([
      db.from('school_site_content').select('hero_heading, hero_copy, about_copy, contact_email, contact_phone, contact_address, map_location, subjects, activities').eq('id', 'main').maybeSingle(),
      db.from('school_site_photos').select('id, storage_path, original_file_name, alt_text, description, sort_order, created_at').eq('active', true).order('sort_order').order('created_at', { ascending: false }),
      db.from('school_notices').select('id, title, message, audience, published_at').eq('active', true).in('audience', ['students', 'parents', 'families']).order('published_at', { ascending: false }).limit(6),
    ])
    if (contentError) return sendDbError(res, contentError)
    if (photosError) return sendDbError(res, photosError)
    if (noticesError) return sendDbError(res, noticesError)
    const publicPhotos = await Promise.all((photos ?? []).map(async (photo) => {
      const { data } = await storage.storage.from('school-site-media').createSignedUrl(photo.storage_path, 86400)
      return { ...photo, image_url: data?.signedUrl ?? null }
    }))
    res.set('Cache-Control', 'public, max-age=60')
    res.json({ content, photos: publicPhotos, notices: notices ?? [] })
  }))
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    res.status(error.status || 500).json({ error: error.message || 'Website content request failed' })
  })
  return router
}

function createUserClient(_supabase, token) {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } } })
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(normalizeRole(req.schoolProfile?.role))) return next(httpError(403, 'Your school role cannot perform this action.'))
    next()
  }
}

async function assertTeachingAssignment(db, email, classId, subjectId) {
  const { data, error } = await db.from('teacher_assignments').select('id').eq('teacher_email', email).eq('class_id', classId).eq('subject_id', subjectId).eq('active', true).maybeSingle()
  if (error) throw error
  if (!data) throw httpError(403, 'You are not assigned to teach this class and subject.')
}

async function getStudentForProfile(db, user, profile) {
  let query = db.from('students').select('id, class_id, student_number, full_name, student_email, guardian_name, guardian_email, status, classes(name)').eq('status', 'active')
  if (roleIs(profile.role, 'student')) query = query.eq('auth_user_id', user.id)
  else query = query.eq('guardian_email', profile.email)
  const { data, error } = await query.maybeSingle()
  if (error) throw error
  if (!data) throw httpError(404, 'No active student record is linked to this account.')
  return data
}

function validateGradeBands(bands) {
  if (!Array.isArray(bands) || !bands.length) throw httpError(400, 'Configure the grading scale before processing results.')
  const sorted = [...bands].sort((a, b) => Number(a.min) - Number(b.min))
  if (Number(sorted[0].min) !== 0 || Number(sorted.at(-1).max) !== 100) throw httpError(400, 'The grading scale must cover every mark from 0 to 100.')
  for (let index = 0; index < sorted.length; index += 1) {
    const min = Number(sorted[index].min)
    const max = Number(sorted[index].max)
    if (!sorted[index].label || !Number.isFinite(min) || !Number.isFinite(max) || max < min) throw httpError(400, 'Each grade band needs a label and valid score range.')
    if (index && min !== Number(sorted[index - 1].max) + 1) throw httpError(400, 'Grade ranges must be continuous and must not overlap.')
  }
}

function gradeForScore(score, bands) {
  return bands.find((band) => score >= Number(band.min) && score <= Number(band.max))?.label ?? null
}
