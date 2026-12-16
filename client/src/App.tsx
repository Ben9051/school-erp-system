import { useState } from 'react'
import {
  Plus,
  Menu,
  X,
  ArrowRight,
  BookOpen,
  CalendarDays,
  GraduationCap,
  LibraryBig,
  ShieldCheck,
  WalletCards,
} from 'lucide-react'
import Sidebar from './components/Sidebar'
import Footer from './components/Footer'
import OverviewDashboard from './modules/OverviewDashboard'
import UserRegistries from './modules/UserRegistries'
import TermDatesScheduling from './modules/TermDatesScheduling'
import GlobalInfoBroadcaster from './modules/GlobalInfoBroadcaster'
import AcademicReportCenter from './modules/AcademicReportCenter'
import ClearoutsTransfers from './modules/ClearoutsTransfers'
import SchoolSettings from './modules/SchoolSettings'
import ReportGenerator from './modules/ReportGenerator'
import AddUserModal from './components/AddUserModal'
import TeachersPortal from './components/TeachersPortal'
import ExaminationPortal from './components/ExaminationPortal'
import FinancePortal from './components/FinancePortal'
import LibrarianPortal from './components/LibrarianPortal'
import StudentPortal from './components/StudentPortal'
import { PortalProvider } from './context/PortalContext'
import PortalHeader from './components/PortalHeader'
import { DocumentsPanel, SettingsPanel } from './components/PortalTools'
import CommunicationsPortal from './components/CommunicationsPortal'
import SchoolWebsite from './components/SchoolWebsite'
import SchoolWebsiteManager from './components/SchoolWebsiteManager'
import Login from './Login'
import { authService, LoginResponse } from './services/authService'

interface SchoolInfo {
  name: string
  motto: string
  mission: string
  vision: string
}

type ModuleType =
  | 'overview'
  | 'users'
  | 'terms'
  | 'broadcast'
  | 'reports'
  | 'clearouts'
  | 'advanced-reports'
  | 'settings'
  | 'documents'
  | 'website'

type DashboardPage = 'admin' | 'students' | 'teachers' | 'finance' | 'librarian' | 'examination'
type PageType = 'landing' | 'portal-selection' | 'login' | DashboardPage

const adminSections = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Registries' },
  { id: 'terms', label: 'Term dates' },
  { id: 'broadcast', label: 'Communications' },
  { id: 'reports', label: 'Reports' },
  { id: 'documents', label: 'Documents' },
  { id: 'website', label: 'Website' },
  { id: 'settings', label: 'Settings' },
]

export default function App() {
  return <PortalProvider><SchoolApp /></PortalProvider>
}

function SchoolApp() {
  const [user, setUser] = useState<LoginResponse['user'] | null>(null)

  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>({
    name: 'Nairobi High School',
    motto: 'Excellence Through Education',
    mission: 'To provide quality education that empowers students with knowledge, skills, and values for national development.',
    vision: 'A centre of academic excellence producing globally competitive graduates.',
  })

  const [activeModule, setActiveModule] = useState<ModuleType>('overview')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [showAddUserModal, setShowAddUserModal] = useState(false)
  const [page, setPage] = useState<PageType>('landing')
  const [selectedRole, setSelectedRole] = useState<DashboardPage | null>(null)

  const selectPortal = (role: DashboardPage) => {
    setSelectedRole(role)
    setPage('login')
  }

  const openPortalSelection = () => setPage('portal-selection')

  const handleLogout = () => {
    authService.clearAuth()
    setUser(null)
    setSelectedRole(null)
    setPage('landing')
    setSidebarOpen(false)
  }

  function Landing() {
    return <SchoolWebsite schoolInfo={schoolInfo} onSignIn={openPortalSelection} />
  }

  function PortalSelection() {
    const portals: { id: DashboardPage; label: string; description: string; icon: typeof BookOpen }[] = [
      { id: 'admin', label: 'Admin dashboard', description: 'School operations and records', icon: ShieldCheck },
      { id: 'students', label: 'Students portal', description: 'Homework, results, and school updates', icon: GraduationCap },
      { id: 'teachers', label: 'Teachers portal', description: 'Classes, assignments, and marks', icon: BookOpen },
      { id: 'finance', label: 'Finance office portal', description: 'Fee accounts and receipts', icon: WalletCards },
      { id: 'librarian', label: 'Librarian portal', description: 'Catalog and circulation', icon: LibraryBig },
      { id: 'examination', label: 'Examination officer portal', description: 'Marks, grading, and releases', icon: CalendarDays },
    ]

    return (
      <div className="school-portal-selection min-h-screen flex flex-col">
        <PortalHeader schoolName={schoolInfo.name} activePortal="landing" onNavigate={() => setPage('landing')} onLogout={handleLogout}>
          <button onClick={() => setPage('landing')} className="school-back-link">School website</button>
        </PortalHeader>
        <main className="school-selection-main">
          <div className="school-selection-heading"><p className="school-section-label">SECURE PORTAL ACCESS</p><h1>Choose your portal</h1><p>Select the portal assigned to your school account. You’ll sign in before entering.</p></div>
          <div className="school-portal-grid">{portals.map(({ id, label, description, icon: Icon }) => <button key={id} onClick={() => selectPortal(id)} className="school-portal-option"><span className="school-portal-option-icon"><Icon size={20} /></span><span className="school-portal-option-copy"><strong>{label}</strong><small>{description}</small></span><ArrowRight className="school-portal-option-arrow" size={17} /></button>)}</div>
          <button onClick={() => setPage('landing')} className="school-selection-back">Back to school website</button>
        </main>
        <Footer schoolInfo={schoolInfo} />
      </div>
    )
  }

  if (page === 'landing') return <Landing />
  if (page === 'portal-selection') return <PortalSelection />
  if (page === 'login' && selectedRole) {
    const expectedRole = selectedRole === 'students' ? 'student' : selectedRole === 'teachers' ? 'teacher' : selectedRole === 'examination' ? 'examination_officer' : selectedRole
    return <Login expectedRole={expectedRole} onCancel={() => setPage('portal-selection')} onAuthenticated={(authenticatedUser) => { setUser(authenticatedUser); setPage(selectedRole) }} />
  }

  if (page === 'admin') {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col">
        {/* Sidebar */}
        <div className="flex flex-1 overflow-hidden">
          <Sidebar
            activeModule={activeModule}
            onModuleChange={setActiveModule}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Top Header */}
            <PortalHeader schoolName={schoolInfo.name} activePortal="admin" activeSection={activeModule} sections={adminSections} onNavigate={(next) => setActiveModule(next as ModuleType)} onLogout={handleLogout}>
                <button
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className="text-slate-400 hover:text-white p-2 lg:hidden"
                >
                  {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
                <button
                  onClick={() => setShowAddUserModal(true)}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg transition"
                >
                  <Plus className="w-4 h-4" />
                  Add New User
                </button>
                <span className="portal-user-role">{user?.email} · {user?.role.toUpperCase()}</span>
            </PortalHeader>

            {/* Dynamic Module Content */}
            <div className="flex-1 overflow-auto p-6">
              {activeModule === 'overview' && <OverviewDashboard />}
              {activeModule === 'users' && <UserRegistries />}
              {activeModule === 'terms' && <TermDatesScheduling />}
              {activeModule === 'broadcast' && <><GlobalInfoBroadcaster /><CommunicationsPortal schoolInfo={schoolInfo} /></>}
              {activeModule === 'reports' && <AcademicReportCenter />}
              {activeModule === 'clearouts' && <ClearoutsTransfers />}
              {activeModule === 'advanced-reports' && <ReportGenerator />}
              {activeModule === 'settings' && <SchoolSettings onSchoolInfoChange={setSchoolInfo} />}
              {activeModule === 'settings' && <SettingsPanel role="admin" />}
              {activeModule === 'documents' && <DocumentsPanel role="admin" />}
              {activeModule === 'website' && <SchoolWebsiteManager schoolInfo={schoolInfo} />}
            </div>
          </div>
        </div>

        {/* Footer */}
        <Footer schoolInfo={schoolInfo} />

        {/* Add User Modal */}
        {showAddUserModal && (
          <AddUserModal onClose={() => setShowAddUserModal(false)} />
        )}
      </div>
    )
  }

  const portalProps = { schoolInfo, onLogout: handleLogout }
  if (page === 'students') return <StudentPortal {...portalProps} />
  if (page === 'teachers') return <TeachersPortal {...portalProps} />
  if (page === 'finance') return <FinancePortal {...portalProps} />
  if (page === 'librarian') return <LibrarianPortal {...portalProps} />
  if (page === 'examination') return <ExaminationPortal {...portalProps} />
  return <Landing />
}
