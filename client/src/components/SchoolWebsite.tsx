import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, GraduationCap, LibraryBig, ShieldCheck, Trophy } from 'lucide-react'
import Footer from './Footer'
import PortalHeader from './PortalHeader'
import { portalApi, SchoolNotice, SchoolWebsiteContent, SchoolWebsitePhoto } from '../services/portalApi'

interface SchoolInfo { name: string; motto: string; mission: string; vision: string }
interface WebsiteData { content: SchoolWebsiteContent | null; photos: SchoolWebsitePhoto[]; notices: SchoolNotice[] }

export default function SchoolWebsite({ schoolInfo, onSignIn }: { schoolInfo: SchoolInfo; onSignIn: () => void }) {
  const [site, setSite] = useState<WebsiteData>({ content: null, photos: [], notices: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    portalApi.publicWebsite()
      .then((response) => { if (active) setSite(response) })
      .catch(() => { if (active) setSite({ content: null, photos: [], notices: [] }) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const content = site.content
  const heroPhoto = site.photos[0]
  const heroImage = heroPhoto?.image_url ?? 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=2200&q=85'
  const subjects = content?.subjects ?? []
  const activities = content?.activities ?? []
  const mapQuery = content?.map_location || content?.contact_address

  return (
    <div className="school-site">
      <PortalHeader schoolName={schoolInfo.name} activePortal="landing" onNavigate={() => window.scrollTo({ top: 0, behavior: 'smooth' })} onLogout={() => undefined}>
        <nav className="school-site-nav" aria-label="School website">
          <a href="#about">About</a>
          <a href="#academics">Academics</a>
          <a href="#activities">Activities</a>
          <a href="#updates">Updates</a>
          <a href="#contact">Contact</a>
        </nav>
        <button onClick={onSignIn} className="school-sign-in">Sign in <ArrowRight size={15} /></button>
      </PortalHeader>

      <main>
        <section className="school-hero" id="top">
          <img className="school-hero-image" src={heroImage} alt={heroPhoto?.alt_text ?? 'Students learning together in a classroom'} />
          <div className="school-hero-shade" />
          <div className="school-hero-copy">
            <p className="school-hero-kicker">LEARN · LEAD · SERVE</p>
            <h1>{content?.hero_heading || schoolInfo.name}</h1>
            <p className="school-hero-motto">{content?.hero_copy || schoolInfo.motto}</p>
            <div className="school-hero-actions">
              <a className="school-hero-primary" href="#about">Discover our school <ArrowRight size={16} /></a>
              <button className="school-hero-secondary" onClick={onSignIn}>School portal sign in</button>
            </div>
          </div>
          <div className="school-hero-caption">{heroPhoto?.description ?? 'A community shaped by curiosity and purpose'}</div>
        </section>

        <section id="about" className="school-intro-section">
          <div className="school-section-label">A SCHOOL WITH PURPOSE</div>
          <div className="school-intro-grid"><h2>Knowledge with character.<br />Opportunity with purpose.</h2><p>{content?.about_copy || schoolInfo.mission}</p></div>
          <div className="school-vision-line"><span>Our vision</span><p>{schoolInfo.vision}</p></div>
          <a className="school-back-to-top" href="#top">Back to top ↑</a>
        </section>

        <section id="academics" className="school-life-section">
          <div className="school-section-label">ACADEMIC LIFE</div>
          <div className="school-section-heading-row"><div><h2>Build a strong foundation</h2><p>Explore subjects taught at {schoolInfo.name}.</p></div><GraduationCap size={30} /></div>
          {subjects.length ? <div className="school-subject-list">{subjects.map((subject) => <span key={subject}>{subject}</span>)}</div> : <p className="school-section-note">Subject information is being prepared by the school.</p>}
          <a className="school-back-to-top" href="#top">Back to top ↑</a>
        </section>

        <section id="activities" className="school-activities-section">
          <div className="school-section-label">LIFE BEYOND LESSONS</div>
          <div className="school-section-heading-row"><div><h2>Find your place to shine</h2><p>Co-curricular activities bring students together through practice, teamwork, and discovery.</p></div><Trophy size={28} /></div>
          {activities.length ? <div className="school-activity-list">{activities.map((activity) => <article key={activity}><span><BookOpen size={17} /></span><h3>{activity}</h3></article>)}</div> : <p className="school-section-note">Ask the school office about current clubs, sports, and activities.</p>}
          <a className="school-back-to-top" href="#top">Back to top ↑</a>
        </section>

        {site.photos.length > 1 && <section className="school-gallery-section">
          <div className="school-section-label">AROUND OUR SCHOOL</div><h2>Learning, together</h2>
          <div className="school-gallery-grid">{site.photos.slice(1).map((photo) => <figure key={photo.id}><img src={photo.image_url ?? ''} alt={photo.alt_text} /><figcaption>{photo.description}</figcaption></figure>)}</div>
          <a className="school-back-to-top" href="#top">Back to top ↑</a>
        </section>}

        <section id="updates" className="school-updates-section">
          <div><div className="school-section-label">SCHOOL NOTICEBOARD</div><h2>Stay connected</h2><p>School notices and family updates from the school office.</p></div>
          <div className="school-public-notices">{site.notices.slice(0, 4).map((notice) => <article key={notice.id}><time>{new Date(notice.published_at).toLocaleDateString()}</time><h3>{notice.title}</h3><p>{notice.message}</p></article>)}{!site.notices.length && <p className="school-section-note">{loading ? 'Loading school notices…' : 'New updates will appear here.'}</p>}</div>
        </section>

        <section id="contact" className="school-contact-section">
          <div className="school-contact-copy"><div className="school-section-label">CONTACT THE SCHOOL</div><h2>We’re here to help</h2><p>Contact the school office for admissions, visits, and general enquiries.</p>
            {content?.contact_email && <a href={`mailto:${content.contact_email}`}>{content.contact_email}</a>}
            {content?.contact_phone && <a href={`tel:${content.contact_phone.replace(/\s/g, '')}`}>{content.contact_phone}</a>}
            {content?.contact_address && <p className="school-contact-address">{content.contact_address}</p>}
          </div>
          {mapQuery ? <iframe className="school-map-frame" title={`Map showing ${schoolInfo.name}`} src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /> : <div className="school-map-placeholder"><LibraryBig size={28} /><p>School location will appear here once added by the administrator.</p></div>}
          <a className="school-back-to-top" href="#top">Back to top ↑</a>
        </section>

        <section className="school-portal-band"><div><ShieldCheck size={22} /><span>Secure access for students, families, staff, and school offices.</span></div><button onClick={onSignIn}>Sign in to your portal <ArrowRight size={15} /></button></section>
      </main>
      <Footer schoolInfo={schoolInfo} />
    </div>
  )
}