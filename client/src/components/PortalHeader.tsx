import React from 'react'
import { BookOpen, LogOut, Moon, Sun } from 'lucide-react'
import { usePortal } from '../context/PortalContext'

type PortalPage = 'admin' | 'students' | 'teachers' | 'finance' | 'librarian' | 'examination' | 'communications' | 'landing'
type PortalSection = { id: string; label: string }

interface PortalHeaderProps {
  schoolName: string
  activePortal: PortalPage | 'landing'
  onNavigate: (page: string) => void
  onLogout: () => void
  activeSection?: string
  sections?: PortalSection[]
  children?: React.ReactNode
}

export default function PortalHeader({ schoolName, activePortal, onNavigate, onLogout, activeSection, sections = [], children }: PortalHeaderProps) {
  const { theme, toggleTheme } = usePortal()

  return (
    <header className="portal-header">
      <div className="portal-header-main">
        <button className="portal-brand" onClick={() => onNavigate(activePortal === 'landing' ? 'landing' : 'overview')} aria-label={activePortal === 'landing' ? 'School home' : 'Return to dashboard overview'}>
          <span className="portal-brand-mark"><BookOpen size={20} /></span>
          <span>
            <strong>{schoolName}</strong>
            <small>School information system</small>
          </span>
        </button>
        <div className="portal-header-actions">
          {children}
          <button className="portal-icon-button" onClick={toggleTheme} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          {activePortal !== 'landing' && (
            <button className="portal-logout" onClick={onLogout} aria-label="Sign out">
              <LogOut size={16} /> <span>Sign out</span>
            </button>
          )}
        </div>
      </div>
      {sections.length > 0 && (
        <nav className="portal-navigation" aria-label={`${activePortal} dashboard sections`}>
          {sections.map(({ id, label }) => (
            <button key={id} onClick={() => onNavigate(id)} className={`portal-nav-link${activeSection === id ? ' is-active' : ''}`} aria-current={activeSection === id ? 'page' : undefined}>
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </header>
  )
}
