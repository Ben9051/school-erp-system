import React, { useState } from 'react'
import { Send, CheckCircle } from 'lucide-react'
import { portalApi, SchoolNotice } from '../services/portalApi'

export default function GlobalInfoBroadcaster() {
  const [audience, setAudience] = useState<SchoolNotice['audience']>('families')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const audienceOptions = [
    { value: 'families', label: 'Students and families' },
    { value: 'students', label: 'Students' },
    { value: 'parents', label: 'Parents and guardians' },
    { value: 'staff', label: 'School staff' },
  ]

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim() || !message.trim()) {
      setError('Enter both a title and a message.')
      return
    }

    setLoading(true)
    try {
      await portalApi.publishNotice({ title: title.trim(), message: message.trim(), audience })
      setSubmitted(true)
      setTitle('')
      setMessage('')
      setTimeout(() => setSubmitted(false), 4000)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish the notice.')
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-6">
      {/* Success Message */}
      {submitted && (
        <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-green-400 font-semibold">Notice published to school portals</p>
            <p className="text-sm text-green-400/80">Students and families can now see this update in their portal.</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSend} className="space-y-6">
        {/* Audience Selection */}
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold text-white mb-4">Target audience</h2>
          
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as SchoolNotice['audience'])}
            className="w-full bg-slate-900 text-white px-4 py-3 rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
          >
            {audienceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>

          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-sm text-blue-400">
            This notice is saved to the database for {audienceOptions.find((option) => option.value === audience)?.label.toLowerCase()}.
          </div>
        </div>

        {/* Message Composition */}
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold text-white mb-4">Compose Message</h2>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Notice title"
            maxLength={90}
            className="w-full bg-slate-900 text-white px-4 py-3 rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3"
          />
          
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type your message here. It will be sent to all selected recipients..."
            rows={6}
            maxLength={1000}
            className="w-full bg-slate-900 text-white px-4 py-3 rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
          
          <div className="mt-2 text-slate-400 text-sm">
            {message.length} / 1,000 characters
          </div>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold text-white mb-2">Delivery status</h2>
          <p className="text-slate-400 text-sm">Portal notices are available immediately. Email and SMS delivery need school gateway credentials before they can be enabled.</p>
        </div>

        {/* Send Button */}
        <button
          type="submit"
          disabled={loading || !title.trim() || !message.trim()}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2"
        >
          <Send className="w-5 h-5" />
          {loading ? 'Publishing…' : 'Publish to portals'}
        </button>
        {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      </form>
    </div>
  )
}
