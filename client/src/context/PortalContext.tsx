import React, { createContext, useContext, useEffect, useState } from 'react'

type Student = { id: string; name: string; stream: string; email: string; guardianName: string; guardianEmail: string }
type Mark = { studentId: string; subject: string; assessment: string; score: number }
type Assignment = { id: string; stream: string; subject: string; title: string; instructions: string; dueDate: string; postedBy: string; postedAt: string }
type Transaction = { id: string; studentId: string; amount: number; method: string; date: string }
type FeeStructure = { id: string; name: string; amount: number; classification: 'Day scholar' | 'Boarding' | 'All' }
type Book = { id: string; title: string; author: string; category: string; stock: number }
type Circulation = { id: string; itemId: string; userId: string; due: string; returned?: string }
type Announcement = { id: string; title: string; message: string; audience: 'students' | 'parents' | 'families' | 'staff'; createdAt: string }
type FamilyMessage = { id: string; studentId: string; sender: string; senderRole: 'school' | 'student' | 'parent'; message: string; createdAt: string }

interface PortalContextValue {
  students: Student[]
  marks: Mark[]
  assignments: Assignment[]
  completedAssignments: Record<string, string[]>
  transactions: Transaction[]
  feeStructures: FeeStructure[]
  catalog: Book[]
  circulation: Circulation[]
  announcements: Announcement[]
  familyMessages: FamilyMessage[]
  theme: 'light' | 'dark'
  toggleTheme: () => void
  submitMarks: (entries: Mark[]) => void
  postAssignment: (assignment: Omit<Assignment, 'id' | 'postedAt'>) => void
  markAssignmentComplete: (studentId: string, assignmentId: string) => void
  updateStudentProfile: (studentId: string, details: Pick<Student, 'email' | 'guardianName' | 'guardianEmail'>) => void
  addTransaction: (studentId: string, amount: number, method: string) => void
  addFeeStructure: (name: string, amount: number, classification: FeeStructure['classification']) => void
  addBook: (title: string, author: string, category: string, stock: number) => void
  checkout: (itemId: string, userId: string) => boolean
  checkin: (id: string) => void
  publishAnnouncement: (title: string, message: string, audience: Announcement['audience']) => void
  sendFamilyMessage: (studentId: string, sender: string, senderRole: FamilyMessage['senderRole'], message: string) => void
}

const PortalContext = createContext<PortalContextValue | null>(null)

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [students, setStudents] = useState<Student[]>([
    { id: 'S001', name: 'Alice Morgan', stream: 'Form 1 - A', email: 'alice.morgan@students.school.test', guardianName: 'Grace Morgan', guardianEmail: 'grace.morgan@example.test' },
    { id: 'S002', name: 'Bob Otieno', stream: 'Form 2 - B', email: 'bob.otieno@students.school.test', guardianName: 'Peter Otieno', guardianEmail: 'peter.otieno@example.test' },
    { id: 'S003', name: 'Charlie Njeri', stream: 'Form 1 - A', email: 'charlie.njeri@students.school.test', guardianName: 'Mary Njeri', guardianEmail: 'mary.njeri@example.test' },
  ])

  const [marks, setMarks] = useState<Mark[]>([
    { studentId: 'S001', subject: 'Mathematics', assessment: 'Mid-term', score: 78 },
    { studentId: 'S002', subject: 'Mathematics', assessment: 'Mid-term', score: 62 },
    { studentId: 'S003', subject: 'Mathematics', assessment: 'Mid-term', score: 88 },
    { studentId: 'S001', subject: 'English', assessment: 'Continuous assessment', score: 82 },
  ])
  const [assignments, setAssignments] = useState<Assignment[]>([
    { id: 'assignment-math-01', stream: 'Form 1 - A', subject: 'Mathematics', title: 'Algebra practice set', instructions: 'Complete questions 1-8 in your exercise book and bring your working to class.', dueDate: '2026-12-19', postedBy: 'Ms. Wanjiku', postedAt: new Date().toISOString() },
    { id: 'assignment-english-01', stream: 'Form 1 - A', subject: 'English', title: 'Reading response', instructions: 'Read the assigned short story and write a one-page response.', dueDate: '2026-12-21', postedBy: 'Mr. Kamau', postedAt: new Date().toISOString() },
  ])
  const [completedAssignments, setCompletedAssignments] = useState<Record<string, string[]>>({})

  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([
    { id: 'day-tuition', name: 'Term tuition', amount: 24000, classification: 'Day scholar' },
    { id: 'boarding', name: 'Boarding charges', amount: 18000, classification: 'Boarding' },
  ])
  const [catalog, setCatalog] = useState<Book[]>([])
  const [circulation, setCirculation] = useState<Circulation[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([
    { id: 'welcome', title: 'Welcome to the school portal', message: 'School updates, term notices, and family messages will appear here.', audience: 'families', createdAt: new Date().toISOString() },
  ])
  const [familyMessages, setFamilyMessages] = useState<FamilyMessage[]>([])
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return window.localStorage.getItem('school-portal-theme') === 'dark' ? 'dark' : 'light'
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('school-portal-theme', theme)
  }, [theme])

  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : 'light')

  const submitMarks = (entries: Mark[]) => {
    setMarks((current) => {
      const byAssessment = new Map(current.map((mark) => [`${mark.studentId}:${mark.subject}:${mark.assessment}`, mark]))
      entries.forEach((mark) => byAssessment.set(`${mark.studentId}:${mark.subject}:${mark.assessment}`, mark))
      return [...byAssessment.values()]
    })
  }

  const postAssignment = (assignment: Omit<Assignment, 'id' | 'postedAt'>) => {
    setAssignments((current) => [{ ...assignment, id: `${Date.now()}`, postedAt: new Date().toISOString() }, ...current])
  }

  const markAssignmentComplete = (studentId: string, assignmentId: string) => {
    setCompletedAssignments((current) => ({
      ...current,
      [studentId]: current[studentId]?.includes(assignmentId) ? current[studentId] : [...(current[studentId] ?? []), assignmentId],
    }))
  }

  const updateStudentProfile = (studentId: string, details: Pick<Student, 'email' | 'guardianName' | 'guardianEmail'>) => {
    setStudents((current) => current.map((student) => student.id === studentId ? { ...student, ...details } : student))
  }

  const addTransaction = (studentId: string, amount: number, method: string) => {
    const t: Transaction = { id: `${Date.now()}`, studentId, amount, method, date: new Date().toISOString() }
    setTransactions((s) => [t, ...s])
  }

  const addFeeStructure = (name: string, amount: number, classification: FeeStructure['classification']) => {
    setFeeStructures((items) => [{ id: `${Date.now()}`, name, amount, classification }, ...items])
  }

  const addBook = (title: string, author: string, category: string, stock: number) => {
    setCatalog((c) => [...c, { id: `${Date.now()}`, title, author, category, stock }])
  }

  const checkout = (itemId: string, userId: string) => {
    const book = catalog.find((item) => item.id === itemId)
    if (!book || book.stock < 1 || !userId.trim()) return false
    const due = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    setCirculation((s) => [...s, { id: `${Date.now()}`, itemId, userId, due }])
    setCatalog((items) => items.map((item) => item.id === itemId ? { ...item, stock: item.stock - 1 } : item))
    return true
  }

  const checkin = (id: string) => {
    const loan = circulation.find((item) => item.id === id && !item.returned)
    if (!loan) return
    setCirculation((items) => items.map((item) => item.id === id ? { ...item, returned: new Date().toISOString() } : item))
    setCatalog((items) => items.map((item) => item.id === loan.itemId ? { ...item, stock: item.stock + 1 } : item))
  }

  const publishAnnouncement = (title: string, message: string, audience: Announcement['audience']) => {
    setAnnouncements((items) => [{ id: `${Date.now()}`, title, message, audience, createdAt: new Date().toISOString() }, ...items])
  }

  const sendFamilyMessage = (studentId: string, sender: string, senderRole: FamilyMessage['senderRole'], message: string) => {
    setFamilyMessages((items) => [{ id: `${Date.now()}`, studentId, sender, senderRole, message, createdAt: new Date().toISOString() }, ...items])
  }

  return (
    <PortalContext.Provider value={{ students, marks, assignments, completedAssignments, transactions, feeStructures, catalog, circulation, announcements, familyMessages, theme, toggleTheme, submitMarks, postAssignment, markAssignmentComplete, updateStudentProfile, addTransaction, addFeeStructure, addBook, checkout, checkin, publishAnnouncement, sendFamilyMessage }}>
      {children}
    </PortalContext.Provider>
  )
}

export function usePortal() {
  const ctx = useContext(PortalContext)
  if (!ctx) throw new Error('usePortal must be used within PortalProvider')
  return ctx
}

export type { Student, Mark, Transaction, Book, Circulation }
