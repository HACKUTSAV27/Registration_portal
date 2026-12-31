import React, { useEffect, useMemo, useState } from 'react';
import { AnimatedMotionCircle } from '../components/AnimatedMotionCircle';
import { GlobalBackground } from '../components/GlobalBackground';
import { HackUtsavLogo } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { aboutPageConfig } from '../config/aboutPage.config';
import { api, type PublicHomePayload } from '../services/api';
import { scrollPageToTop, scrollToSectionById } from '../utils/scroll';
import '../styles/landing.css';
import type { OrganizerContact, ScheduleItem, SharedEventTimer } from '../types/dashboard';

export interface PublicLandingPageProps {
  authenticated: boolean;
  roleLabel?: string | null;
  onGoLogin: () => void;
  onGoPortal: () => void;
  onGoAbout?: () => void;
}

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview' },
  { id: 'prizes', label: 'Prizes' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'tracks', label: 'Tracks' },
  { id: 'venue', label: 'Venue' },
  { id: 'rules', label: 'Guidelines' },
  { id: 'organizers', label: 'Organizers' },
];

const THEMES = [
  {
    code: '01',
    tag: 'AI / INTELLIGENT SYSTEMS',
    title: 'Artificial Intelligence & ML',
    description:
      'Applied automation, diagnostic assistants, retrieval systems, and practical campus intelligence.',
  },
  {
    code: '02',
    tag: 'FULL-STACK CLOUD',
    title: 'Web, Mobile & Cloud Platforms',
    description:
      'High-speed student, institutional, and public-service platforms engineered for real deployment.',
  },
  {
    code: '03',
    tag: 'CIVIC & CAMPUS SYSTEMS',
    title: 'Smart Campus & Civic Tech',
    description:
      'Workflow tooling for accessibility, academic operations, transit, and campus coordination.',
  },
  {
    code: '04',
    tag: 'DIGITAL TRUST',
    title: 'Cybersecurity & Privacy',
    description:
      'Identity verification, threat detection, telemetry auditing, and privacy-first web tools.',
  },
  {
    code: '05',
    tag: 'CLIMATE & ENERGY',
    title: 'Sustainability & Green Tech',
    description:
      'Smart monitoring and conservation systems for water, solar power, and campus energy loads.',
  },
  {
    code: '06',
    tag: 'EMBEDDED HARDWARE',
    title: 'IoT & Connected Hardware',
    description:
      'Edge sensors and microcontrollers paired with real-time web dashboards and automated alerts.',
  },
  {
    code: '07',
    tag: 'FINTECH SYSTEMS',
    title: 'FinTech & Transparent Commerce',
    description:
      'Payment safety utilities, student budgeting ledgers, and fraud-resilient digital transactions.',
  },
  {
    code: '08',
    tag: 'HEALTHTECH & ACCESS',
    title: 'Healthcare & Assistive Tech',
    description:
      'Rapid triage support, preventive wellness tracking, and assistive interfaces for daily access.',
  },
  {
    code: '09',
    tag: 'STUDENT OPEN TRACK',
    title: 'Open Innovation Showcase',
    description:
      'Original cross-disciplinary builds backed by a working prototype demonstrated live to the jury.',
  },
];

const GUIDELINES = [
  {
    no: '01',
    title: 'Team Size (1–4 Members)',
    body: 'Go solo (₹1,000), pair up as a duo (₹1,000 — 2nd member FREE!), trio (₹1,500), or full squad of 4 (₹1,600 — just ₹400/member!).',
  },
  {
    no: '02',
    title: 'Build Live During Sprint',
    body: 'Core application code, models, and hardware integrations must be created during the 24-hour event window.',
  },
  {
    no: '03',
    title: 'Campus ID & QR Pass',
    body: 'Carry your valid college ID card alongside your verified digital team QR ticket at the SCSVMV check-in desk.',
  },
  {
    no: '04',
    title: 'Payment Unlocks Tickets',
    body: 'Digital team tickets unlock immediately once admin verification confirms your team payment.',
  },
  {
    no: '05',
    title: 'One Final Submission',
    body: 'Submit a single Git repository and pitch summary before the synchronized countdown reaches zero.',
  },
  {
    no: '06',
    title: 'Mentor Checkpoints',
    body: 'Attend scheduled mentor reviews to validate engineering progress, architecture, and live prototype milestones.',
  },
  {
    no: '07',
    title: 'Hardware Safety Compliance',
    body: 'Embedded/IoT prototypes must follow campus electrical rules; unapproved high-voltage rigs are prohibited.',
  },
  {
    no: '08',
    title: 'Live Demo Over Slides',
    body: 'Finalists are evaluated primarily on functioning software or hardware execution during live jury pitches.',
  },
];

const FALLBACK_ORGANIZERS: OrganizerContact[] = [
  {
    name: 'Ramesh Chandra',
    role: 'Event Lead',
    phone: '+91 93986 60297',
    email: 'organizers@hackutsav.dev',
    availability: 'Primary Desk',
  },
  {
    name: 'Karthikeya',
    role: 'Student Coordinator',
    phone: '+91 89192 58592',
    email: 'organizers@hackutsav.dev',
    availability: 'Technical & Ops',
  },
  {
    name: 'Shashank',
    role: 'Student Coordinator',
    phone: '+91 93473 45275',
    email: 'organizers@hackutsav.dev',
    availability: 'Portal & Registration',
  },
  {
    name: 'Abhiraj',
    role: 'Student Coordinator',
    phone: '+91 77991 63097',
    email: 'organizers@hackutsav.dev',
    availability: 'Venue & Logistics',
  },
];

const CAMPUS_IMAGE_URL =
  'https://images.shiksha.com/mediadata/images/1705321561php91buHD.jpeg';

const formatRupees = (amount: number): string =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)}`;

function formatIsoDayParts(
  iso: string | undefined,
  fallbackDay: string,
  fallbackMonth: string,
  fallbackYear: string
) {
  if (!iso) {
    return {
      day: fallbackDay,
      month: fallbackMonth,
      year: fallbackYear,
      short: `${fallbackDay} ${fallbackMonth} ${fallbackYear}`,
    };
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return {
      day: fallbackDay,
      month: fallbackMonth,
      year: fallbackYear,
      short: `${fallbackDay} ${fallbackMonth} ${fallbackYear}`,
    };
  }
  const day = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(parsed);
  const month = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    timeZone: 'Asia/Kolkata',
  })
    .format(parsed)
    .toUpperCase();
  const year = new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(parsed);
  return { day, month, year, short: `${day} ${month} ${year}` };
}

export const PublicLandingPage: React.FC<PublicLandingPageProps> = ({
  authenticated,
  roleLabel,
  onGoLogin,
  onGoPortal,
  onGoAbout,
}) => {
  const [homeData, setHomeData] = useState<PublicHomePayload | null>(null);
  const [eventTimer, setEventTimer] = useState<SharedEventTimer | null>(null);
  const [clockSkewMs, setClockSkewMs] = useState(0);
  const [activeNav, setActiveNav] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scheduleFilter, setScheduleFilter] = useState<string>('ALL');

  useEffect(() => {
    let active = true;
    const loadHome = async () => {
      try {
        const payload = await api.getPublicHome();
        if (!active) return;
        setHomeData(payload);
        if (payload.eventTimer) {
          setEventTimer(payload.eventTimer);
          setClockSkewMs(payload.eventTimer.serverTimeMs - Date.now());
        }
      } catch {
        // Keep clean fallback state if backend is momentarily unavailable
      }
    };

    void loadHome();

    const events = new EventSource('/api/events');
    events.addEventListener('timer', (event) => {
      try {
        const nextTimer = JSON.parse((event as MessageEvent).data) as SharedEventTimer;
        if (!active) return;
        setEventTimer(nextTimer);
        setClockSkewMs(nextTimer.serverTimeMs - Date.now());
      } catch {
        // ignore malformed SSE packet
      }
    });
    events.addEventListener('roleSync', () => {
      void loadHome();
    });

    return () => {
      active = false;
      events.close();
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const bar = document.querySelector<HTMLElement>('.hu-lp-header-inner');
      const activationY = window.scrollY + (bar?.offsetHeight ?? 76) + 56;
      let current = 'overview';
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top + window.scrollY <= activationY) {
          current = item.id;
        }
      }
      setActiveNav(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const eventConfig = homeData?.eventConfig;
  const openParts = useMemo(
    () => formatIsoDayParts(eventConfig?.registrationOpenISO, '01', 'JAN', '2027'),
    [eventConfig?.registrationOpenISO]
  );
  const closeParts = useMemo(
    () => formatIsoDayParts(eventConfig?.registrationCloseISO, '14', 'FEB', '2027'),
    [eventConfig?.registrationCloseISO]
  );
  const startParts = useMemo(
    () => formatIsoDayParts(eventConfig?.hackathonStartISO, '19', 'FEB', '2027'),
    [eventConfig?.hackathonStartISO]
  );

  const organizers = homeData?.organizers?.length ? homeData.organizers : FALLBACK_ORGANIZERS;
  const scheduleItems: ScheduleItem[] = homeData?.schedule ?? [];
  const scheduleCategories = useMemo(() => {
    const cats = Array.from(new Set(scheduleItems.map((s) => s.category.toUpperCase())));
    return ['ALL', ...cats];
  }, [scheduleItems]);

  const filteredSchedule = useMemo(() => {
    if (scheduleFilter === 'ALL') return scheduleItems;
    return scheduleItems.filter((item) => item.category.toUpperCase() === scheduleFilter);
  }, [scheduleItems, scheduleFilter]);

  const totalPrizePool =
    aboutPageConfig.prizes.first.amount +
    aboutPageConfig.prizes.second.amount +
    aboutPageConfig.prizes.third.amount;

  const venueLabel =
    eventConfig?.venue ||
    `${aboutPageConfig.venue.name}, ${aboutPageConfig.venue.addressLines.join(', ')}`;

  const scrollTo = (id: string) => {
    const wasDrawerOpen = mobileMenuOpen;
    setActiveNav(id);
    setMobileMenuOpen(false);
    // Measure the fixed top bar itself (.hu-lp-header-inner), never the expanded <header>
    // wrapper that includes the mobile drawer.
    const bar = document.querySelector<HTMLElement>('.hu-lp-header-inner');
    const offset = (bar?.offsetHeight ?? 72) + 8;
    scrollToSectionById(id, offset, wasDrawerOpen);
  };

  const primaryAction = authenticated ? onGoPortal : onGoLogin;
  const primaryActionLabel = authenticated
    ? `OPEN ${roleLabel ? roleLabel.toUpperCase() : 'PORTAL'} ↗`
    : 'LOGIN / SIGN UP ↗';

  const timerMode = eventTimer && eventTimer.status !== 'idle' ? 'eventTimer' : 'registration';

  return (
    <div className="hu-landing" id="top">
      <GlobalBackground />

      <div className="hu-lp-content">
        {/* Sticky Navigation Header */}
        <header className="hu-lp-header">
          <div className="hu-lp-header-inner">
            <button
              type="button"
              className="hu-lp-brand"
              onClick={() => scrollPageToTop('smooth')}
            >
              <HackUtsavLogo size={34} />
              <div className="hu-lp-brand-text">
                <div className="hu-lp-brand-title">
                  HACKUTSAV<span>&apos;27</span>
                </div>
                <div className="hu-lp-brand-sub">NEXT ERA HACKATHON</div>
              </div>
            </button>

            <nav className="hu-lp-nav" aria-label="Landing sections">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`hu-lp-nav-link ${activeNav === item.id ? 'is-active' : ''}`}
                  onClick={() => scrollTo(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="hu-lp-header-actions">
              <ThemeToggleButton compact />
              {onGoAbout && (
                <MetallicButton
                  className="hu-lp-desktop-only-btn"
                  size="sm"
                  variant="secondary"
                  onClick={onGoAbout}
                >
                  ABOUT
                </MetallicButton>
              )}
              <MetallicButton
                className="hu-lp-desktop-only-btn"
                size="sm"
                variant="primary"
                onClick={primaryAction}
              >
                {primaryActionLabel}
              </MetallicButton>
              <button
                type="button"
                className="hu-lp-menu-toggle"
                aria-expanded={mobileMenuOpen}
                aria-label="Toggle navigation menu"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? 'CLOSE' : 'MENU'}
              </button>
            </div>
          </div>

          <div className={`hu-lp-mobile-drawer ${mobileMenuOpen ? 'is-open' : ''}`}>
            <div className="hu-lp-mobile-drawer-cta">
              <MetallicButton
                size="sm"
                variant="primary"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  primaryAction();
                }}
              >
                {primaryActionLabel}
              </MetallicButton>
              {onGoAbout && (
                <MetallicButton
                  size="sm"
                  variant="secondary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onGoAbout();
                  }}
                >
                  ABOUT
                </MetallicButton>
              )}
            </div>
            <div className="hu-lp-mobile-drawer-grid">
              {NAV_ITEMS.map((item) => (
                <button key={item.id} type="button" onClick={() => scrollTo(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Hero Command Section */}
        <section className="hu-lp-hero">
          <div className="hu-lp-container">
            <div className="hu-lp-hero-grid">
              <div>
                <div className="hu-lp-eyebrow">
                  <span className="hu-lp-live-dot" aria-hidden="true" />
                  SCSVMV KANCHIPURAM // 24-HOUR NATIONAL TECH SPRINT
                </div>

                <h1 className="hu-lp-hero-title">
                  <span className="hu-metallic-text">HACKUTSAV</span><span className="hu-lp-hero-title-accent">&apos;27</span>
                </h1>

                <div className="hu-lp-hero-tagline">
                  {eventConfig?.tagline || 'BUILD. SHIP. WIN.'}
                  <span>//</span>
                  {formatRupees(totalPrizePool)} PRIZE POOL
                </div>

                <p className="hu-lp-hero-desc">
                  Twenty-four hours of high-velocity software engineering, hardware prototyping,
                  mentor architecture reviews, and live jury demonstrations at Sri Chandrasekharendra
                  Saraswathi Viswa Mahavidyalaya.
                </p>

                <div className="hu-lp-hero-actions">
                  <MetallicButton variant="primary" onClick={primaryAction}>
                    {authenticated ? 'ENTER COMMAND PORTAL →' : 'REGISTER / SIGN IN →'}
                  </MetallicButton>
                  <MetallicButton variant="secondary" onClick={() => scrollTo('schedule')}>
                    VIEW LIVE SCHEDULE ↓
                  </MetallicButton>
                </div>

                <div className="hu-lp-kpi-grid">
                  <div className="hu-lp-kpi-tile">
                    <div className="hu-lp-kpi-label">MAIN SPRINT</div>
                    <div className="hu-lp-kpi-value">{startParts.short}</div>
                  </div>
                  <div className="hu-lp-kpi-tile">
                    <div className="hu-lp-kpi-label">SQUAD LIMIT</div>
                    <div className="hu-lp-kpi-value">1 – 4 MEMBERS</div>
                  </div>
                  <div className="hu-lp-kpi-tile is-highlight">
                    <div className="hu-lp-kpi-label">SPRINT · TOP PRIZE</div>
                    <div className="hu-lp-kpi-value">24 HRS – ₹24,000</div>
                    <div className="hu-lp-kpi-caption">
                      24 hours - 24 thousand rupees
                    </div>
                  </div>
                  <div className="hu-lp-kpi-tile">
                    <div className="hu-lp-kpi-label">ACCESS PASS</div>
                    <div className="hu-lp-kpi-value">VERIFIED QR</div>
                  </div>
                </div>
              </div>

              <div className="hu-lp-hero-hud">
                <div className="hu-lp-hud-circle-wrap">
                  <AnimatedMotionCircle
                    mode={timerMode}
                    registrationOpenISO={eventConfig?.registrationOpenISO}
                    registrationCloseISO={eventConfig?.registrationCloseISO}
                    eventTimer={eventTimer ?? undefined}
                    clockSkewMs={clockSkewMs}
                    headingText={eventConfig?.eventName || "HACKUTSAV'27"}
                  />
                </div>
                <div className="hu-lp-sync-pill">
                  <span className="hu-lp-live-dot" aria-hidden="true" />
                  {timerMode === 'eventTimer'
                    ? `LIVE SERVER TIMER: ${(eventTimer?.status ?? 'SYNCED').toUpperCase()}`
                    : 'PORTAL CLOCK // SERVER SYNCED (IST)'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Ticket Ladder & Featured Full-Squad Pass */}
        <section id="pricing" className="hu-lp-section hu-lp-pricing-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">ENTRY FEE // TICKET LADDER</span>
                <h2 className="hu-lp-section-title">
                  THE MORE YOU <em>BUILD</em>, THE LESS YOU <em>PAY</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Start solo or climb the squad ladder — Duo gets a <strong>2nd member free</strong>,
                and a Full Squad of 4 drops the rate to just <strong>₹400 per person</strong>.
              </p>
            </div>

            <div className="hu-lp-ladder-layout">
              {/* Left: Vertical Upgrade Staircase */}
              <div className="hu-lp-ladder">
                <div className="hu-lp-ladder-row">
                  <div className="hu-lp-ladder-id">
                    <span className="hu-lp-ladder-num">01</span>
                    <div>
                      <div className="hu-lp-ladder-name">SOLO</div>
                      <div className="hu-lp-ladder-cap">1 MEMBER</div>
                    </div>
                  </div>
                  <div className="hu-lp-ladder-price">
                    <strong>₹1,000</strong>
                    <span>₹1,000 / head</span>
                  </div>
                </div>

                <div className="hu-lp-ladder-step">
                  <span>↓</span>
                  <b>ADD 1 TEAMMATE FOR ₹0 EXTRA</b>
                </div>

                <div className="hu-lp-ladder-row is-perk">
                  <div className="hu-lp-ladder-id">
                    <span className="hu-lp-ladder-num">02</span>
                    <div>
                      <div className="hu-lp-ladder-name">
                        DUO <em className="hu-lp-ladder-tag">+1 FREE</em>
                      </div>
                      <div className="hu-lp-ladder-cap">2 MEMBERS · 50% OFF/HEAD</div>
                    </div>
                  </div>
                  <div className="hu-lp-ladder-price">
                    <strong>₹1,000</strong>
                    <span>₹500 / head</span>
                  </div>
                </div>

                <div className="hu-lp-ladder-step">
                  <span>↓</span>
                  <b>ADD 3RD MEMBER FOR +₹500</b>
                </div>

                <div className="hu-lp-ladder-row">
                  <div className="hu-lp-ladder-id">
                    <span className="hu-lp-ladder-num">03</span>
                    <div>
                      <div className="hu-lp-ladder-name">TRIO</div>
                      <div className="hu-lp-ladder-cap">3 MEMBERS · 50% OFF/HEAD</div>
                    </div>
                  </div>
                  <div className="hu-lp-ladder-price">
                    <strong>₹1,500</strong>
                    <span>₹500 / head</span>
                  </div>
                </div>

                <div className="hu-lp-ladder-step is-highlight">
                  <span>↓</span>
                  <b>JUST +₹100 MORE FOR A 4TH MEMBER!</b>
                </div>

                <div className="hu-lp-ladder-row is-best">
                  <div className="hu-lp-ladder-id">
                    <span className="hu-lp-ladder-num">04</span>
                    <div>
                      <div className="hu-lp-ladder-name">
                        FULL SQUAD <em className="hu-lp-ladder-tag is-best">BEST VALUE</em>
                      </div>
                      <div className="hu-lp-ladder-cap">4 MEMBERS · 60% OFF/HEAD</div>
                    </div>
                  </div>
                  <div className="hu-lp-ladder-price">
                    <span className="hu-lp-tier-strike">₹2,000</span>
                    <strong>₹1,600</strong>
                    <span>₹400 / head</span>
                  </div>
                </div>
              </div>

              {/* Right: Perforated Full-Squad Spotlight Ticket */}
              <aside className="hu-lp-pass-ticket" aria-label="Full Squad Pass Offer">
                <div className="hu-lp-pass-top">
                  <div className="hu-lp-tier-badge">BEST VALUE · SAVE ₹400</div>
                  <div className="hu-lp-pass-kicker">HACKUTSAV&apos;27 // 4-MEMBER BUNDLE</div>
                  <div className="hu-lp-pass-big">
                    <span className="hu-lp-pass-currency">₹</span>
                    <strong>400</strong>
                    <span className="hu-lp-pass-unit">/ PERSON</span>
                  </div>
                  <div className="hu-lp-pass-total">
                    <span className="hu-lp-tier-strike">₹2,000</span>
                    <b>₹1,600 TOTAL</b>
                  </div>
                </div>

                <div className="hu-lp-pass-divider" aria-hidden="true">
                  <span className="hu-lp-pass-notch is-left" />
                  <span className="hu-lp-pass-perf" />
                  <span className="hu-lp-pass-notch is-right" />
                </div>

                <div className="hu-lp-pass-bottom">
                  <ul className="hu-lp-pass-perks">
                    <li>
                      <span>✓</span>
                      <span><strong>60% cheaper</strong> per person vs Solo (₹1,000)</span>
                    </li>
                    <li>
                      <span>✓</span>
                      <span>Only <strong>+₹100 more</strong> than a 3-member Trio</span>
                    </li>
                    <li>
                      <span>✓</span>
                      <span>Individual verified QR pass for all 4 members</span>
                    </li>
                  </ul>
                  <MetallicButton
                    variant="primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={primaryAction}
                  >
                    LOCK IN ₹1,600 SQUAD PASS →
                  </MetallicButton>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* 01 // Overview */}
        <section id="overview" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">01 // PORTAL ARCHITECTURE</span>
                <h2 className="hu-lp-section-title">
                  ENGINEERED FOR <em>MAKERS</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Built around instant team coordination, synchronized server telemetry, and verified
                on-campus entry passes.
              </p>
            </div>

            <div className="hu-lp-grid-3">
              <MetallicCard featured>
                <div className="hu-lp-pillar-meta">
                  <span>MODULE 01</span>
                  <span>SQUAD GATEWAY</span>
                </div>
                <h3 className="hu-lp-pillar-title">Team Codes &amp; Approvals</h3>
                <p className="hu-lp-body-copy">
                  Sign in via email or Google OAuth, then create a squad or request to join one
                  with an invite code. Team leads approve incoming members directly from their
                  dashboard.
                </p>
                <span className="hu-lp-tag">ROLE-VERIFIED ACCESS</span>
              </MetallicCard>

              <MetallicCard>
                <div className="hu-lp-pillar-meta">
                  <span>MODULE 02</span>
                  <span>CLOCK SYNC</span>
                </div>
                <h3 className="hu-lp-pillar-title">Authoritative 24H Timer</h3>
                <p className="hu-lp-body-copy">
                  One synchronized countdown pushed via real-time SSE across the landing page,
                  participant dashboard, volunteer crew portal, and organizer desk.
                </p>
                <span className="hu-lp-tag">ASIA / KOLKATA (IST)</span>
              </MetallicCard>

              <MetallicCard>
                <div className="hu-lp-pillar-meta">
                  <span>MODULE 03</span>
                  <span>CHECK-IN PASS</span>
                </div>
                <h3 className="hu-lp-pillar-title">Digital QR Credentials</h3>
                <p className="hu-lp-body-copy">
                  Once payment is verified by organizers, teams unlock QR passes carrying each
                  participant&apos;s name and register number for fast campus scanning.
                </p>
                <span className="hu-lp-tag">INSTANT VERIFICATION</span>
              </MetallicCard>
            </div>
          </div>
        </section>

        {/* 02 // Prizes */}
        <section id="prizes" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">02 // BOUNTIES &amp; HONORS</span>
                <h2 className="hu-lp-section-title">
                  {formatRupees(totalPrizePool)} PRIZE <em>POOL</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Cash awards, finalist jury recognition, and merit honors for the top three teams
                across all engineering tracks.
              </p>
            </div>

            <div className="hu-lp-grid-3">
              <MetallicCard featured>
                <div className="hu-lp-pillar-meta">
                  <span>RANK #01</span>
                  <span>GRAND CHAMPION</span>
                </div>
                <div className="hu-lp-prize-amount is-first">
                  {formatRupees(aboutPageConfig.prizes.first.amount)}
                </div>
                <h3 className="hu-lp-pillar-title">{aboutPageConfig.prizes.first.label}</h3>
                <p className="hu-lp-body-copy">
                  Awarded to the highest-scoring prototype excelling in technical depth, product
                  reliability, and real-world impact.
                </p>
                <span className="hu-lp-tag">CHAMPION TROPHY + CERTIFICATE</span>
              </MetallicCard>

              <MetallicCard>
                <div className="hu-lp-pillar-meta">
                  <span>RANK #02</span>
                  <span>FIRST RUNNER-UP</span>
                </div>
                <div className="hu-lp-prize-amount">
                  {formatRupees(aboutPageConfig.prizes.second.amount)}
                </div>
                <h3 className="hu-lp-pillar-title">{aboutPageConfig.prizes.second.label}</h3>
                <p className="hu-lp-body-copy">
                  Recognizing clean systems engineering, compelling UX craft, and decisive live demo
                  execution under time pressure.
                </p>
                <span className="hu-lp-tag">MERIT AWARD + CERTIFICATE</span>
              </MetallicCard>

              <MetallicCard>
                <div className="hu-lp-pillar-meta">
                  <span>RANK #03</span>
                  <span>INNOVATION AWARD</span>
                </div>
                <div className="hu-lp-prize-amount">
                  {formatRupees(aboutPageConfig.prizes.third.amount)}
                </div>
                <h3 className="hu-lp-pillar-title">{aboutPageConfig.prizes.third.label}</h3>
                <p className="hu-lp-body-copy">
                  Honoring standout problem framing, creative engineering, and complete MVP delivery
                  within the 24-hour sprint.
                </p>
                <span className="hu-lp-tag">MERIT AWARD + CERTIFICATE</span>
              </MetallicCard>
            </div>
          </div>
        </section>

        {/* 03 // Milestones & Live Schedule */}
        <section id="schedule" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">03 // TIMELINE &amp; RUN OF SHOW</span>
                <h2 className="hu-lp-section-title">
                  LIVE <em>SCHEDULE</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Synced directly with the HackUtsav&apos;27 organizer database for registration
                cutoffs, checkpoints, and judging rounds.
              </p>
            </div>

            <div className="hu-lp-milestones">
              <MetallicCard>
                <div className="hu-lp-pillar-meta">
                  <span>PHASE 01</span>
                  <span>PORTAL OPENS</span>
                </div>
                <div className="hu-lp-milestone-date">
                  {openParts.day}
                  <span>{openParts.month}</span>
                </div>
                <p className="hu-lp-body-copy">{openParts.year} · Squad creation &amp; invites open.</p>
              </MetallicCard>

              <MetallicCard>
                <div className="hu-lp-pillar-meta">
                  <span>PHASE 02</span>
                  <span>REGISTRATION CLOSES</span>
                </div>
                <div className="hu-lp-milestone-date">
                  {closeParts.day}
                  <span>{closeParts.month}</span>
                </div>
                <p className="hu-lp-body-copy">{closeParts.year} · Final roster &amp; fee cutoff.</p>
              </MetallicCard>

              <MetallicCard featured>
                <div className="hu-lp-pillar-meta">
                  <span>PHASE 03</span>
                  <span>HACKATHON SPRINT</span>
                </div>
                <div className="hu-lp-milestone-date">
                  {startParts.day}
                  <span>{startParts.month}</span>
                </div>
                <p className="hu-lp-body-copy">{startParts.year} · 24H on-campus check-in at 08:00 IST.</p>
              </MetallicCard>
            </div>

            <MetallicCard
              title="SYNCHRONIZED EVENT TIMETABLE"
              subtitle={
                scheduleItems.length > 0
                  ? `${scheduleItems.length} PUBLISHED SESSIONS // IST`
                  : 'WAITING FOR ORGANIZER PUBLISH'
              }
              headerRight={
                scheduleCategories.length > 1 ? (
                  <div className="hu-lp-filter-bar">
                    {scheduleCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`hu-lp-filter-btn ${scheduleFilter === cat ? 'is-active' : ''}`}
                        onClick={() => setScheduleFilter(cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                ) : undefined
              }
            >
              {filteredSchedule.length > 0 ? (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {filteredSchedule.map((item) => (
                    <div className="hu-lp-schedule-row" key={item.id}>
                      <div>
                        <div className="hu-lp-schedule-time">
                          {item.day} · {item.time}
                        </div>
                        <div className="hu-lp-schedule-venue">{item.venue}</div>
                      </div>
                      <div>
                        <div className="hu-lp-schedule-title">{item.title}</div>
                        <p className="hu-lp-body-copy" style={{ fontSize: '0.84rem' }}>
                          {item.description}
                        </p>
                      </div>
                      <span className="hu-lp-tag" style={{ marginTop: 0 }}>
                        {item.category.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="hu-lp-body-copy">
                  Official session slots are controlled from the organizer console and will publish
                  live here shortly.
                </p>
              )}
            </MetallicCard>
          </div>
        </section>

        {/* 04 // Themes */}
        <section id="tracks" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">04 // INNOVATION DOMAINS</span>
                <h2 className="hu-lp-section-title">
                  BUILD <em>TRACKS</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Choose the engineering domain matching your squad&apos;s stack — from applied AI and
                security to open hardware prototypes.
              </p>
            </div>

            <div className="hu-lp-grid-3">
              {THEMES.map((theme) => (
                <MetallicCard key={theme.code} interactive>
                  <div className="hu-lp-pillar-meta">
                    <span>TRACK {theme.code}</span>
                    <span>{theme.tag}</span>
                  </div>
                  <h3 className="hu-lp-pillar-title">{theme.title}</h3>
                  <p className="hu-lp-body-copy">{theme.description}</p>
                </MetallicCard>
              ))}
            </div>
          </div>
        </section>

        {/* 05 // Venue */}
        <section id="venue" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">05 // HOST CAMPUS</span>
                <h2 className="hu-lp-section-title">
                  EVENT <em>VENUE</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Dedicated hackathon halls, campus networking, and continuous volunteer crew support in
                Enathur, Kanchipuram.
              </p>
            </div>

            <div className="hu-lp-venue-card">
              <div className="hu-lp-venue-media">
                <img
                  src={CAMPUS_IMAGE_URL}
                  alt="SCSVMV University campus in Enathur, Kanchipuram"
                  loading="lazy"
                />
                <div className="hu-lp-venue-overlay" aria-hidden="true" />
                <div className="hu-lp-venue-badge">
                  SCSVMV UNIVERSITY // ENATHUR, KANCHIPURAM
                </div>
              </div>

              <div className="hu-lp-venue-body">
                <span className="hu-lp-section-kicker" style={{ marginBottom: 0 }}>
                  CAMPUS COORDINATES
                </span>
                <h3
                  className="hu-lp-section-title"
                  style={{ fontSize: 'clamp(1.3rem, 2.2vw, 1.8rem)' }}
                >
                  SCSVMV <em>DEEMED UNIVERSITY</em>
                </h3>
                <p className="hu-lp-body-copy">{venueLabel}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px' }}>
                  <a
                    href={aboutPageConfig.venue.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MetallicButton variant="primary">OPEN CAMPUS MAP ↗</MetallicButton>
                  </a>
                  <MetallicButton variant="secondary" onClick={primaryAction}>
                    {authenticated ? 'OPEN PORTAL' : 'JOIN NOW'}
                  </MetallicButton>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 06 // Guidelines */}
        <section id="rules" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">06 // PROTOCOLS</span>
                <h2 className="hu-lp-section-title">
                  CORE <em>GUIDELINES</em>
                </h2>
              </div>
              <p className="hu-lp-section-sub">
                Key participation rules for squad formation, payment verification, on-campus arrival,
                and final judging.
              </p>
            </div>

            <div className="hu-lp-grid-2">
              {GUIDELINES.map((rule) => (
                <div className="hu-lp-rule-card" key={rule.no}>
                  <div className="hu-lp-rule-num">{rule.no}</div>
                  <div>
                    <h3 className="hu-lp-pillar-title" style={{ fontSize: '0.92rem' }}>
                      {rule.title}
                    </h3>
                    <p className="hu-lp-body-copy" style={{ fontSize: '0.86rem' }}>
                      {rule.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 07 // Organizers & Mission */}
        <section id="organizers" className="hu-lp-section">
          <div className="hu-lp-container">
            <div className="hu-lp-section-head">
              <div>
                <span className="hu-lp-section-kicker">07 // MISSION &amp; SUPPORT DESK</span>
                <h2 className="hu-lp-section-title">
                  ORGANIZER <em>COMMAND</em>
                </h2>
              </div>
              {onGoAbout && (
                <MetallicButton variant="secondary" onClick={onGoAbout}>
                  OPEN FULL ABOUT DOSSIER →
                </MetallicButton>
              )}
            </div>

            <div className="hu-lp-grid-2">
              <MetallicCard featured title="ABOUT HACKUTSAV'27" subtitle="HOST INSTITUTION">
                <p className="hu-lp-body-copy" style={{ marginBottom: '14px' }}>
                  {aboutPageConfig.event.tagline}
                </p>
                <p className="hu-lp-body-copy" style={{ marginBottom: '20px' }}>
                  Hosted at <strong style={{ color: '#F3EFE8' }}>{aboutPageConfig.venue.name}</strong>,
                  unifying participant registration, squad invite approvals, volunteer QR verification,
                  and synchronized sprint timing inside one secure platform.
                </p>
                <MetallicButton variant="primary" onClick={primaryAction}>
                  {primaryActionLabel}
                </MetallicButton>
              </MetallicCard>

              <MetallicCard title="COORDINATOR DIRECTORY" subtitle="LIVE PORTAL CONTACTS">
                <div style={{ display: 'grid', gap: '10px' }}>
                  {organizers.map((org) => (
                    <div className="hu-lp-contact-row" key={`${org.name}-${org.phone}`}>
                      <div>
                        <div className="hu-lp-pillar-title" style={{ marginBottom: '3px', fontSize: '0.88rem' }}>
                          {org.name}
                        </div>
                        <div className="hu-lp-kpi-label" style={{ marginBottom: 0 }}>
                          {org.role.toUpperCase()} · {org.availability.toUpperCase()}
                        </div>
                      </div>
                      <div className="hu-lp-contact-links">
                        <a
                          className="hu-lp-contact-chip"
                          href={`tel:${org.phone.replace(/\s+/g, '')}`}
                        >
                          {org.phone}
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </MetallicCard>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="hu-lp-footer">
          <div className="hu-lp-container">
            <div className="hu-lp-footer-inner">
              <span>HACKUTSAV&apos;27 · SCSVMV ENATHUR, TAMIL NADU 631561</span>
              <span>REAL-TIME PORTAL STATUS: ONLINE</span>
              <MetallicButton
                size="sm"
                variant="secondary"
                onClick={() => scrollPageToTop('smooth')}
              >
                BACK TO TOP ↑
              </MetallicButton>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
