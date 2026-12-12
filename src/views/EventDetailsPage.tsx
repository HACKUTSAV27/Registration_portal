import React, { useEffect, useRef, useState } from 'react';
import { GlobalBackground } from '../components/EventDetailsEffects';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import '../styles/event-details.css';

export interface EventDetailsPageProps {
  embedded?: boolean;
  onBackHome?: () => void;
  onRegister?: () => void;
}

type SectionId = 'overview' | 'prizes' | 'timeline' | 'themes' | 'venue' | 'guidelines' | 'contact'

const navigation: { id: SectionId; label: string }[] = [
  { id: 'prizes', label: 'Prize Pool' },
  { id: 'timeline', label: 'Schedule' },
  { id: 'themes', label: 'Themes' },
  { id: 'venue', label: 'Venue' },
  { id: 'guidelines', label: 'Guidelines' },
  { id: 'contact', label: 'Contact' },
]

export const EventDetailsPage: React.FC<EventDetailsPageProps> = ({
  embedded = false,
  onBackHome,
  onRegister,
}) => {
  const [activeSection, setActiveSection] = useState<SectionId>('overview')
  const rootRef = useRef<HTMLElement | null>(null)
  const navRef = useRef<HTMLElement | null>(null)
  const indicatorRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    const updateIndicator = () => {
      const activeLink = navRef.current?.querySelector<HTMLButtonElement>('.nav-link.active')
      const indicator = indicatorRef.current
      if (!activeLink || !indicator) return

      indicator.style.width = `${activeLink.offsetWidth}px`
      indicator.style.transform = `translateX(${activeLink.offsetLeft}px)`
    }

    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activeSection])

  useEffect(() => {
    const updateActiveSection = () => {
      const header = rootRef.current?.querySelector<HTMLElement>('.topbar')
      const activationPoint = window.scrollY + (header?.offsetHeight ?? 0) + 12
      let currentSection: SectionId = 'overview'

      for (const item of navigation) {
        const section = document.getElementById(item.id)
        if (section && section.getBoundingClientRect().top + window.scrollY <= activationPoint) {
          currentSection = item.id
        }
      }

      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
        currentSection = 'contact'
      }

      setActiveSection((previous) =>
        previous === currentSection ? previous : currentSection,
      )
    }

    updateActiveSection()
    window.addEventListener('scroll', updateActiveSection, { passive: true })
    window.addEventListener('resize', updateActiveSection)

    return () => {
      window.removeEventListener('scroll', updateActiveSection)
      window.removeEventListener('resize', updateActiveSection)
    }
  }, [])

  const goToSection = (id: SectionId) => {
    setActiveSection(id)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <main
      ref={rootRef}
      className={embedded ? 'hu-event-details hu-event-details--embedded' : 'hu-event-details'}
    >
      {!embedded && <GlobalBackground />}

      <header className="topbar">
        <a
          className="brand"
          href="#top"
          aria-label="HACKUTSAV home"
          onClick={(e) => {
            if (onBackHome) {
              e.preventDefault()
              onBackHome()
            }
          }}
        >
          <span className="brand-mark">H<span>+</span></span>
          <span className="brand-name">HACKUTSAV<span>'27</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation" ref={navRef}>
          {navigation.map((item) => (
            <button
              className={activeSection === item.id ? 'nav-link active' : 'nav-link'}
              key={item.id}
              onClick={() => goToSection(item.id)}
              type="button"
            >
              {item.label}
            </button>
          ))}
          <span className="nav-indicator" ref={indicatorRef} aria-hidden="true" />
        </nav>
        {!embedded && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ThemeToggleButton compact />
            {onBackHome && (
              <button type="button" className="top-cta" onClick={onBackHome}>
                ← PORTAL
              </button>
            )}
            {onRegister && (
              <button type="button" className="top-cta" onClick={onRegister}>
                REGISTER <span>→</span>
              </button>
            )}
          </div>
        )}
      </header>

      <section className="page-intro" id="top">
        <div className="page-intro-main">
          <div>
            <p className="organiser-intro">Organised at Sri Chandrasekharendra Saraswathi Viswa Mahavidyalaya (Deemed to be University), in association with Sri Jayendra Saraswathi Computers.</p>
            <span className="section-index">HACKUTSAV '27 / EVENT INFORMATION</span>
            <h1>EVENT <em>DETAILS.</em></h1>
            <p>Explore the essential information for HACKUTSAV '27 — key dates, programme, venue and participant guidelines.</p>
          </div>
          <div className="page-event-stamp"><span>THE NEXT ERA</span><strong>05<span> MAR</span></strong><small>2027 · IST</small></div>
        </div>
        <div className="page-intro-rule"><span>EVENT INTELLIGENCE / 001</span><span>ALL TIMES IN IST (UTC+05:30)</span></div>
        <p className="event-tagline event-tagline-top">24HRS <span>·</span> ₹24K</p>
      </section>

      <section className="section overview-section" id="overview">
        <div className="section-heading">
          <div><span className="section-index">01 / EVENT DATA</span><h2>THE EVENT<br /><em>AT A GLANCE.</em></h2></div>
          <p className="section-intro">Everything you need to know before stepping into the HACKUTSAV experience.</p>
        </div>
        <div className="info-grid">
          <article className="info-card">
            <span className="card-number">01</span><span className="card-symbol">✳</span>
            <p className="card-label">EVENT IDENTITY</p><h3>HACKUTSAV '27</h3>
            <p>Next Era Hackathon — a collaborative event focused on ideas, technology, and building solutions.</p>
            <span className="card-foot">THE NEXT ERA STARTS HERE</span>
          </article>
          <article className="info-card">
            <span className="card-number">02</span><span className="card-symbol">⌁</span>
            <p className="card-label">EVENT CATEGORY</p><h3>HACKATHON</h3>
            <p>A team-based innovation event. Official challenge tracks and participation format will be announced by the organizers.</p>
            <span className="card-foot">FORMAT DETAILS TO BE CONFIRMED</span>
          </article>
          <article className="info-card">
            <span className="card-number">03</span><span className="card-symbol">◎</span>
            <p className="card-label">EVENT TEAM</p><h3>ORGANISERS</h3>
            <p>HACKUTSAV '27 is presented by the organising team at SCSVMV.</p>
            <span className="card-foot">EVENT ORGANISATION / SCSVMV</span>
          </article>
        </div>
      </section>

      <section className="section overview-section" id="prizes">
        <div className="section-heading">
          <div><span className="section-index">PRIZE POOL / REWARDS</span><h2>BUILD BIG.<br /><em>WIN BIG.</em></h2></div>
          <p className="section-intro">Compete at HACKUTSAV '27 for a share of the total prize pool of ₹50,000.</p>
        </div>
        <div className="info-grid">
          <article className="info-card feature-card prize-card prize-card-first">
            <span className="card-number">01</span><span className="card-symbol">✳</span>
            <p className="card-label">FIRST PRIZE</p><h3>₹24,000</h3>
            <p>Top prize awarded to the first-place team.</p>
            <span className="card-foot">1ST PLACE</span>
          </article>
          <article className="info-card prize-card prize-card-second">
            <span className="card-number">02</span><span className="card-symbol">✦</span>
            <p className="card-label">SECOND PRIZE</p><h3>₹16,000</h3>
            <p>Prize awarded to the second-place team.</p>
            <span className="card-foot">2ND PLACE</span>
          </article>
          <article className="info-card prize-card prize-card-third">
            <span className="card-number">03</span><span className="card-symbol">✧</span>
            <p className="card-label">THIRD PRIZE</p><h3>₹10,000</h3>
            <p>Prize awarded to the third-place team.</p>
            <span className="card-foot">3RD PLACE</span>
          </article>
        </div>
        <div className="duration-note"><span className="note-icon">₹</span><p><strong>TOTAL PRIZE POOL: ₹50,000.</strong> The first, second, and third prizes add up to the announced total prize pool.</p></div>
      </section>

      <section className="section registration-section" id="registration">
        <div className="section-heading compact-heading">
          <div><span className="section-index">02 / EVENT DURATION</span><h2>MARK YOUR<br /><em>CALENDAR.</em></h2></div>
          <p className="section-intro">Key dates currently listed for HACKUTSAV '27. Please check official announcements for any updates.</p>
        </div>
        <div className="date-track">
          <article className="date-item"><span className="date-dot" /><span className="date-status">REGISTRATION OPENS</span><strong>15 <small>JAN</small></strong><span className="date-year">2027</span></article>
          <article className="date-item"><span className="date-dot" /><span className="date-status">REGISTRATION CLOSES</span><strong>25 <small>FEB</small></strong><span className="date-year">2027</span></article>
          <article className="date-item highlight-date"><span className="date-dot" /><span className="date-status">HACKATHON DAY</span><strong>05 <small>MAR</small></strong><span className="date-year">2027</span></article>
        </div>
        <div className="duration-note"><span className="note-icon">!</span><p><strong>Event duration awaiting confirmation.</strong> The planning information currently contains both 24-hour and 45-hour references. The official duration will be displayed after organizer confirmation.</p></div>
      </section>

      <section className="section schedule-section" id="timeline">
        <div className="section-heading">
          <div><span className="section-index">03 / EVENT TIME TABLE</span><h2>THE RUN<br /><em>OF SHOW.</em></h2></div>
          <p className="section-intro">A clear event timetable will help participants plan each stage. The official session timings have not yet been provided.</p>
        </div>
        <div className="schedule-panel">
          <div className="schedule-top"><span>PROGRAMME / 05.03.2027</span><span className="pending-pill">OFFICIAL SCHEDULE PENDING</span></div>
          <div className="schedule-empty">
            <div className="schedule-icon">◷</div>
            <h3>THE TIMETABLE IS IN DEVELOPMENT.</h3>
            <p>Session names, start times, breaks, submission deadlines, and closing details will appear here after confirmation from the event organizers.</p>
          </div>
          <div className="schedule-bottom"><span>ALL TIMES WILL BE SHOWN IN IST (UTC+05:30)</span><span>STAY TUNED <b>↗</b></span></div>
        </div>
      </section>

      <section className="section themes-section" id="themes">
        <div className="section-heading">
          <div><span className="section-index">04 / CHALLENGE TRACKS</span><h2>CHOOSE YOUR<br /><em>FRONTIER.</em></h2></div>
          <p className="section-intro">Explore the nine HACKUTSAV '27 themes and build a solution that creates meaningful impact.</p>
        </div>
        <div className="info-grid themes-grid">
          <article className="info-card">
            <span className="card-number">01</span><span className="card-symbol">✳</span>
            <p className="card-label">THEME 01</p><h3>AGRITECH</h3>
            <p>Use technology to improve farming, crop productivity, food quality, and the journey from farm to market.</p>
          </article>
          <article className="info-card">
            <span className="card-number">02</span><span className="card-symbol">♧</span>
            <p className="card-label">THEME 02</p><h3>GREENTECH</h3>
            <p>Create solutions for clean energy, efficient use of resources, less pollution, and a healthier environment.</p>
          </article>
          <article className="info-card">
            <span className="card-number">03</span><span className="card-symbol">✚</span>
            <p className="card-label">THEME 03</p><h3>HEALTHTECH</h3>
            <p>Improve healthcare access, early detection, digital health services, and overall well-being.</p>
          </article>
          <article className="info-card">
            <span className="card-number">04</span><span className="card-symbol">▤</span>
            <p className="card-label">THEME 04</p><h3>EDUTECH</h3>
            <p>Make learning more accessible and engaging through education tools, personalized learning, and skill development.</p>
          </article>
          <article className="info-card">
            <span className="card-number">05</span><span className="card-symbol">⌑</span>
            <p className="card-label">THEME 05</p><h3>CYBER SECURITY</h3>
            <p>Protect people and digital systems through safer online experiences, privacy, identity protection, and secure data.</p>
          </article>
          <article className="info-card">
            <span className="card-number">06</span><span className="card-symbol">₹</span>
            <p className="card-label">THEME 06</p><h3>FINTECH</h3>
            <p>Build useful financial tools for secure payments, money management, financial literacy, and wider access to services.</p>
          </article>
          <article className="info-card">
            <span className="card-number">07</span><span className="card-symbol">◈</span>
            <p className="card-label">THEME 07</p><h3>GAMETECH</h3>
            <p>Explore game development, interactive experiences, creative storytelling, and esports-related ideas.</p>
          </article>
          <article className="info-card">
            <span className="card-number">08</span><span className="card-symbol">⌘</span>
            <p className="card-label">THEME 08</p><h3>MULTIDISCIPLINARY</h3>
            <p>Combine knowledge and ideas from different fields to solve complex problems in new ways.</p>
          </article>
          <article className="info-card">
            <span className="card-number">09</span><span className="card-symbol">✧</span>
            <p className="card-label">THEME 09</p><h3>OPEN INNOVATION</h3>
            <p>Bring forward original ideas and emerging technologies that address meaningful problems beyond the other themes.</p>
          </article>
        </div>
        <div className="schedule-bottom"><span>BUILD FOR REAL-WORLD IMPACT</span><span>9 THEMES <b>✳</b></span></div>
      </section>

      <section className="section venue-section" id="venue">
        <div className="section-heading">
          <div><span className="section-index">04 / VENUE</span><h2>FIND YOUR<br /><em>WAY IN.</em></h2></div>
          <p className="section-intro">HACKUTSAV '27 will be hosted at Sri Chandrasekharendra Saraswathi Viswa Mahavidyalaya in Enathur, Tamil Nadu.</p>
        </div>
        <div className="venue-panel venue-photo-panel">
          <div className="venue-graphic venue-photo">
            <img src="https://images.shiksha.com/mediadata/images/1705321561php91buHD.jpeg" alt="Adi Shankaracharya statue with landscaped campus surroundings and academic buildings at SCSVMV Enathur" loading="lazy" />
            <div className="venue-photo-shade" />
            <span>SCSVMV CAMPUS / ADI SHANKARA STATUE</span>
          </div>
          <div className="venue-copy">
            <span className="card-label">CONFIRMED CAMPUS LOCATION</span>
            <h3>SRI CHANDRASEKHARENDRA<br /><em>SARASWATHI VISWA MAHAVIDYALAYA.</em></h3>
            <p><strong>Address:</strong> Sri Jayendra Saraswathi Street, Enathur, Tamil Nadu 631561, India.</p>
            <p><strong>Coordinates:</strong> 12°51'37.2&quot;N, 79°43'48.9&quot;E.</p>
            <p>The campus location is provided. The exact building, room number, and on-campus directions will be added when confirmed by the organizers.</p>
            <a className="pending-pill" href="https://www.google.com/maps?q=12.860333,79.73025" target="_blank" rel="noreferrer">OPEN CAMPUS MAP ↗</a>
          </div>
        </div>
      </section>

      <section className="section guidelines-section" id="guidelines">
        <div className="section-heading compact-heading">
          <div><span className="section-index">05 / PARTICIPANT INFORMATION</span><h2>KNOW BEFORE<br /><em>YOU BUILD.</em></h2></div>
          <p className="section-intro">Please read all 15 event rules and participant responsibilities carefully before attending HACKUTSAV '27.</p>
        </div>
        <div className="guideline-list">
          <div className="guideline-row"><span>01</span><div><h3>ACCOMMODATION</h3><p>No accommodation or stay arrangements will be provided inside the campus.</p></div></div>
          <div className="guideline-row"><span>02</span><div><h3>FRESH-UP FACILITIES</h3><p>Participants who require fresh-up facilities should contact the organizing team in advance.</p></div></div>
          <div className="guideline-row"><span>03</span><div><h3>WHAT TO BRING</h3><p>Bring your own laptop, charger, extension box, water bottle, and any other necessary personal items.</p></div></div>
          <div className="guideline-row"><span>04</span><div><h3>FOOD RESTRICTIONS</h3><p>Non-vegetarian food is not allowed inside the campus.</p></div></div>
          <div className="guideline-row"><span>05</span><div><h3>MOVEMENT RESTRICTIONS</h3><p>Participants must remain within the campus and event premises during the hackathon and should not leave without following the organizers' instructions.</p></div></div>
          <div className="guideline-row"><span>06</span><div><h3>DRESS CODE</h3><p>Wear formal or decent casual attire. Sleeveless clothing and shorts are not allowed; full-length trousers are required.</p></div></div>
          <div className="guideline-row"><span>07</span><div><h3>REPORTING TIME</h3><p>Participants must report to the campus before the scheduled event time.</p></div></div>
          <div className="guideline-row"><span>08</span><div><h3>PROHIBITED ITEMS</h3><p>Alcohol, smoking, drugs, weapons, and crackers are strictly prohibited inside the campus.</p></div></div>
          <div className="guideline-row"><span>09</span><div><h3>VIOLATION OF RULES</h3><p>Strict action may be taken against participants who violate event rules and regulations.</p></div></div>
          <div className="guideline-row"><span>10</span><div><h3>PERSONAL BELONGINGS</h3><p>Organizers will not be responsible for loss of or damage to participants' personal belongings. Keep your valuables secure.</p></div></div>
          <div className="guideline-row"><span>11</span><div><h3>CAMPUS PROPERTY</h3><p>Do not damage college or campus property. Any damage caused will be taken seriously.</p></div></div>
          <div className="guideline-row"><span>12</span><div><h3>CODE OF CONDUCT</h3><p>Maintain discipline and treat fellow participants, volunteers, judges, and organizers respectfully.</p></div></div>
          <div className="guideline-row"><span>13</span><div><h3>REGISTRATION CANCELLATION</h3><p>Organizers reserve the right to cancel a participant's registration in case of serious violations of event rules.</p></div></div>
          <div className="guideline-row"><span>14</span><div><h3>EMERGENCY SITUATIONS</h3><p>During emergencies, follow the instructions of the organizers and college authorities.</p></div></div>
          <div className="guideline-row"><span>15</span><div><h3>CERTIFICATES</h3><p>Participation certificates will be distributed to all participants at the end of the event session.</p></div></div>
        </div>
      </section>


      <section className="section event-contact-section" id="contact">
        <div className="section-heading compact-heading">
          <div><span className="section-index">06 / EVENT SUPPORT</span><h2>REACH OUR<br /><em>TEAM.</em></h2></div>
          <p className="section-intro">Have questions about HACKUTSAV '27? Contact the organising team using the details below.</p>
        </div>
        <article className="event-contact-card">
          <span className="card-label">CONTACT US / EVENT TEAM</span>
          <h3>REACH OUR TEAM.</h3>
          <p className="event-contact-intro">Have questions about HACKUTSAV '27? Contact the organising team using the details below.</p>
          <div className="contact-group">
            <div className="contact-group-label">ARENA CAPTAIN</div>
            <div className="contact-group-people">
              <div className="contact-person">
                <span className="contact-name">Ramesh Chandra</span>
                <a href="tel:+919398660297">+91 93986 60297</a>
              </div>
            </div>
          </div>
          <div className="contact-group">
            <div className="contact-group-label">CREW MASTERS</div>
            <div className="contact-group-people">
              <div className="contact-person">
                <span className="contact-name">Karthikeya</span>
                <a href="tel:+918919258592">+91 89192 58592</a>
              </div>
              <div className="contact-person">
                <span className="contact-name">Shashank</span>
                <a href="tel:+919347345275">+91 93473 45275</a>
              </div>
              <div className="contact-person">
                <span className="contact-name">Abhiraj</span>
                <a href="tel:+917799163097">+91 77991 63097</a>
              </div>
            </div>
          </div>
        </article>
      </section>

      <footer className="footer">
        <div className="footer-top"><a className="brand" href="#top"><span className="brand-mark">H<span>+</span></span><span className="brand-name">HACKUTSAV<span>'27</span></span></a><p>IDEAS INTO IMPACT.<br />BUILD THE NEXT ERA.</p><button className="back-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} type="button">BACK TO TOP ↑</button></div>
        <div className="footer-bottom"><span>© 2027 HACKUTSAV. EVENT DETAILS.</span><span>DESIGNED FOR THE NEXT ERA <b>✳</b></span></div>
      </footer>
    </main>
  )
}

export default EventDetailsPage
