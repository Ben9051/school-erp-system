import { useState } from 'react'
import Footer from './Footer'
import { usePortal } from '../context/PortalContext'
import PortalHeader from './PortalHeader'
import { DocumentsPanel, SettingsPanel } from './PortalTools'

interface SchoolInfo { name: string }

export default function LibrarianPortal({ schoolInfo, onLogout }: { schoolInfo: SchoolInfo; onLogout: () => void }) {
  const { catalog, circulation, addBook, checkout, checkin } = usePortal()
  const [activeSection, setActiveSection] = useState('overview')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const overdue = circulation.filter((c) => !c.returned && new Date(c.due) < new Date())
  const visibleCatalog = catalog.filter((book) => `${book.title} ${book.author} ${book.category}`.toLowerCase().includes(search.toLowerCase()))
  const sections = [
    { id: 'overview', label: 'Dashboard' },
    { id: 'catalog', label: 'Catalog' },
    { id: 'circulation', label: 'Circulation' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'documents', label: 'Documents' },
    { id: 'settings', label: 'Settings' },
  ]
  const handleCheckout = (itemId: string, userId: string) => {
    setStatus(checkout(itemId, userId) ? 'Loan recorded. Available stock has been updated.' : 'Select an available title and enter a student or staff ID.')
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-slate-100">
      <PortalHeader schoolName={schoolInfo.name} activePortal="librarian" activeSection={activeSection} sections={sections} onNavigate={setActiveSection} onLogout={onLogout} />

      <main className="portal-content flex-1 space-y-5">
        {activeSection === 'overview' && <section className="portal-panel">
          <div className="portal-page-heading"><div><p className="portal-eyebrow">LIBRARY SERVICES</p><h1>Library dashboard</h1><p>Catalog and circulation activity at a glance.</p></div></div>
          <div className="portal-stat-grid mt-5"><article className="portal-stat"><span>Catalog titles</span><strong>{catalog.length}</strong><small>{catalog.reduce((sum, item) => sum + item.stock, 0)} available copies</small></article><article className="portal-stat"><span>Active loans</span><strong>{circulation.filter((item) => !item.returned).length}</strong></article><article className="portal-stat portal-stat-attention"><span>Overdue items</span><strong>{overdue.length}</strong></article></div>
        </section>}

        {activeSection === 'catalog' && <section className="portal-panel">
          <h2 className="font-semibold mb-2">Catalog Management</h2>
          <AddBookForm onAdd={addBook} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, author or category" className="mt-3 w-full px-3 py-2 rounded bg-slate-700" />
          <ul className="text-sm text-slate-300 mt-3">
            {visibleCatalog.map((b) => (
              <li key={b.id} className="flex justify-between gap-3 border-b border-slate-700 py-2"><span>{b.title}<small className="ml-2 text-slate-400">{b.author} · {b.category}</small></span><strong>{b.stock} available</strong></li>
            ))}
          </ul>
        </section>}

        {activeSection === 'circulation' && <section className="portal-panel">
          <h2 className="font-semibold mb-2">Circulation Engine</h2>
          <CheckoutForm catalog={catalog} onCheckout={handleCheckout} />
          {status && <p className="mt-2 text-xs text-slate-400" role="status">{status}</p>}
          <ul className="text-sm text-slate-300 mt-3">
            {circulation.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-b border-slate-700 py-2"><span>{catalog.find((book) => book.id === c.itemId)?.title ?? c.itemId} · {c.userId}</span>{c.returned ? <span className="text-green-500">Returned</span> : <button onClick={() => { checkin(c.id); setStatus('Return recorded. Available stock has been restored.') }} className="px-3 py-1 bg-blue-600 rounded text-white">Check in</button>}</li>
            ))}
          </ul>
        </section>}

        {activeSection === 'overdue' && <section className="portal-panel">
          <h2 className="font-semibold mb-2">Overdue Flagging</h2>
          {overdue.length === 0 ? (
            <p className="text-slate-400">No overdue items.</p>
          ) : (
            <ul className="text-sm text-red-400">
              {overdue.map((o) => (
                <li key={o.id}>{o.itemId} • {o.userId} • Due: {new Date(o.due).toLocaleDateString()}</li>
              ))}
            </ul>
          )}
        </section>}
        {activeSection === 'documents' && <DocumentsPanel role="librarian" />}
        {activeSection === 'settings' && <SettingsPanel role="librarian" />}
      </main>

      <Footer schoolInfo={{ name: schoolInfo.name, motto: '', mission: '', vision: '' }} />
    </div>
  )
}

function AddBookForm({ onAdd }: { onAdd: (title: string, author: string, category: string, stock: number) => void }) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [category, setCategory] = useState('')
  const [stock, setStock] = useState('')
  return (
    <form className="grid grid-cols-2 gap-2" onSubmit={(event) => { event.preventDefault(); if (!title.trim() || !author.trim() || !category.trim() || Number(stock) < 1) return; onAdd(title.trim(), author.trim(), category.trim(), Number(stock)); setTitle(''); setAuthor(''); setCategory(''); setStock('') }}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="min-w-0 px-2 py-2 rounded bg-slate-700" required />
      <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" className="min-w-0 px-2 py-2 rounded bg-slate-700" required />
      <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="min-w-0 px-2 py-2 rounded bg-slate-700" required />
      <input value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Copies" type="number" min="1" className="min-w-0 px-2 py-2 rounded bg-slate-700" required />
      <button type="submit" className="col-span-2 px-3 py-2 bg-blue-600 rounded text-white">Add title</button>
    </form>
  )
}

function CheckoutForm({ catalog, onCheckout }: { catalog: { id: string; title: string; stock: number }[]; onCheckout: (itemId: string, userId: string) => void }) {
  const [itemId, setItemId] = useState('')
  const [userId, setUserId] = useState('')
  return (
    <form className="grid grid-cols-1 gap-2" onSubmit={(event) => { event.preventDefault(); onCheckout(itemId, userId); setItemId(''); setUserId('') }}>
      <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="px-2 py-2 rounded bg-slate-700" required>
        <option value="">Select item</option>
        {catalog.filter((book) => book.stock > 0).map((c) => <option key={c.id} value={c.id}>{c.title} · {c.stock} available</option>)}
      </select>
      <input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Student/Staff ID" className="px-2 py-2 rounded bg-slate-700" required />
      <button type="submit" className="px-3 py-2 bg-blue-600 rounded text-white">Check out title</button>
    </form>
  )
}
