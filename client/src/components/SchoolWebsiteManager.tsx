import React, { useEffect, useState } from 'react'
import { ImagePlus, Save, Trash2 } from 'lucide-react'
import { fileAsBase64, portalApi, SchoolWebsiteContent, SchoolWebsitePhoto } from '../services/portalApi'

interface SchoolInfo { name: string; motto: string; mission: string; vision: string }
interface EditorState {
  heroHeading: string
  heroCopy: string
  aboutCopy: string
  contactEmail: string
  contactPhone: string
  contactAddress: string
  mapLocation: string
  subjectsText: string
  activitiesText: string
}

const linesToList = (value: string) => value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean)

export default function SchoolWebsiteManager({ schoolInfo }: { schoolInfo: SchoolInfo }) {
  const [content, setContent] = useState<EditorState>({
    heroHeading: `Welcome to ${schoolInfo.name}`,
    heroCopy: schoolInfo.motto,
    aboutCopy: schoolInfo.mission,
    contactEmail: '',
    contactPhone: '',
    contactAddress: '',
    mapLocation: '',
    subjectsText: '',
    activitiesText: '',
  })
  const [photos, setPhotos] = useState<SchoolWebsitePhoto[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [altText, setAltText] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const applyContent = (saved: SchoolWebsiteContent | null) => {
    if (!saved) return
    setContent({
      heroHeading: saved.hero_heading,
      heroCopy: saved.hero_copy,
      aboutCopy: saved.about_copy,
      contactEmail: saved.contact_email,
      contactPhone: saved.contact_phone,
      contactAddress: saved.contact_address,
      mapLocation: saved.map_location,
      subjectsText: saved.subjects.join('\n'),
      activitiesText: saved.activities.join('\n'),
    })
  }

  const refresh = async () => {
    const response = await portalApi.adminWebsite()
    applyContent(response.content)
    setPhotos(response.photos)
  }

  useEffect(() => {
    let active = true
    portalApi.adminWebsite()
      .then((response) => {
        if (!active) return
        applyContent(response.content)
        setPhotos(response.photos)
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load website settings.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const saveContent = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setStatus('')
    const data: SchoolWebsiteContent = {
      hero_heading: content.heroHeading,
      hero_copy: content.heroCopy,
      about_copy: content.aboutCopy,
      contact_email: content.contactEmail,
      contact_phone: content.contactPhone,
      contact_address: content.contactAddress,
      map_location: content.mapLocation,
      subjects: linesToList(content.subjectsText),
      activities: linesToList(content.activitiesText),
    }
    try {
      const response = await portalApi.saveWebsite(data)
      applyContent(response.content)
      setStatus('School website content saved and published.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save website content.')
    } finally { setBusy(false) }
  }

  const uploadPhoto = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!file) return
    if (file.size > 10 * 1024 * 1024) { setError('Website images must be smaller than 10 MB.'); return }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await portalApi.uploadWebsitePhoto({ fileBase64: await fileAsBase64(file), fileName: file.name, contentType: file.type, altText, description })
      await refresh()
      setFile(null)
      setAltText('')
      setDescription('')
      setStatus('Photo added to the public school website.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload this photo.')
    } finally { setBusy(false) }
  }

  const deletePhoto = async (photo: SchoolWebsitePhoto) => {
    if (!window.confirm(`Remove "${photo.description}" from the school website?`)) return
    try {
      await portalApi.deleteWebsitePhoto(photo.id)
      setPhotos((current) => current.filter((item) => item.id !== photo.id))
      setStatus('Photo removed from the public school website.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove this photo.')
    }
  }

  return (
    <div className="portal-tools-page">
      <section className="portal-page-heading"><div><p className="portal-eyebrow">PUBLIC WEBSITE</p><h1>School website</h1><p>Manage the public homepage, school details, subjects, activities, and photos.</p></div></section>
      {error && <p className="portal-form-status" role="alert">{error}</p>}
      {status && <p className="portal-form-status" role="status">{status}</p>}
      {loading ? <p className="portal-empty-state">Loading website settings…</p> : <>
        <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon"><Save size={18} /></div><div><h2>Homepage content</h2><p>Changes are published immediately on the school website.</p></div></div>
          <form onSubmit={saveContent} className="portal-form-stack">
            <label className="portal-field">Hero heading<input value={content.heroHeading} onChange={(event) => setContent({ ...content, heroHeading: event.target.value })} maxLength={100} required /></label>
            <label className="portal-field">Introduction<textarea rows={3} value={content.heroCopy} onChange={(event) => setContent({ ...content, heroCopy: event.target.value })} maxLength={600} required /></label>
            <label className="portal-field">About the school<textarea rows={4} value={content.aboutCopy} onChange={(event) => setContent({ ...content, aboutCopy: event.target.value })} maxLength={1500} required /></label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="portal-field">Contact email<input type="email" value={content.contactEmail} onChange={(event) => setContent({ ...content, contactEmail: event.target.value })} /></label><label className="portal-field">Contact phone<input type="tel" value={content.contactPhone} onChange={(event) => setContent({ ...content, contactPhone: event.target.value })} /></label></div>
            <label className="portal-field">School address<input value={content.contactAddress} onChange={(event) => setContent({ ...content, contactAddress: event.target.value })} /></label>
            <label className="portal-field">Map location search<input value={content.mapLocation} onChange={(event) => setContent({ ...content, mapLocation: event.target.value })} placeholder="School name and town for the embedded Google Map" /></label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="portal-field">Subjects offered<textarea rows={5} value={content.subjectsText} onChange={(event) => setContent({ ...content, subjectsText: event.target.value })} placeholder="One subject per line" /></label><label className="portal-field">Co-curricular activities<textarea rows={5} value={content.activitiesText} onChange={(event) => setContent({ ...content, activitiesText: event.target.value })} placeholder="One activity per line" /></label></div>
            <button type="submit" className="portal-primary-button" disabled={busy}>Save and publish website</button>
          </form>
        </section>

        <section className="portal-panel">
          <div className="portal-panel-heading"><div className="portal-section-icon portal-section-icon-green"><ImagePlus size={18} /></div><div><h2>School photos</h2><p>Upload photos with captions and accessible descriptions for the public gallery.</p></div></div>
          <form onSubmit={uploadPhoto} className="portal-form-stack">
            <label className="portal-field">Photo (JPG, PNG, or WebP; max 10 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required /></label>
            <label className="portal-field">Image description<input value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={180} required /></label>
            <label className="portal-field">Caption<input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={180} required /></label>
            <button type="submit" className="portal-primary-button" disabled={busy || !file}>Upload photo</button>
          </form>
          <div className="school-admin-photo-grid">{photos.map((photo) => <article key={photo.id}><img src={photo.image_url ?? ''} alt={photo.alt_text} /><div><strong>{photo.description}</strong><button type="button" className="portal-icon-button" onClick={() => void deletePhoto(photo)} aria-label={`Remove ${photo.description}`} title="Remove photo"><Trash2 size={16} /></button></div></article>)}{!photos.length && <p className="portal-empty-state">No school photos have been uploaded yet.</p>}</div>
        </section>
      </>}
    </div>
  )
}
