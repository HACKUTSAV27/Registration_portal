import React, { useEffect, useRef, useState } from 'react';
import { AnimatedMotionCircle } from '../../components/AnimatedMotionCircle';
import { AvatarUploadModal } from '../../components/AvatarUploadModal';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { SidebarNavItem } from '../../components/DashboardSidebar';
import {
  HackUtsavLogo,
  IconAnnouncements,
  IconCalendar,
  IconDashboard,
  IconProfile,
} from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { api } from '../../services/api';
import type { SharedEventTimer, VolunteerDashboardPayload, VolunteerNavSection } from '../../types/dashboard';
import { buildDefaultAvatarUrl } from '../../utils/avatar';

const VOLUNTEER_NAV_ITEMS: SidebarNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: (c) => <IconDashboard color={c} /> },
  { id: 'profile', label: 'My Profile', icon: (c) => <IconProfile color={c} /> },
  { id: 'schedule', label: 'Event Schedule', icon: (c) => <IconCalendar color={c} /> },
];

export interface VolunteerPortalProps {
  currentPath: string;
  onNavigateRole: (path: string) => void;
  onLogout?: () => void;
  onDemoted?: () => void;
}

export const VolunteerPortal: React.FC<VolunteerPortalProps> = ({
  currentPath,
  onNavigateRole,
  onLogout,
  onDemoted,
}) => {
  const [data, setData] = useState<VolunteerDashboardPayload | null>(null);
  const [activeNav, setActiveNav] = useState<VolunteerNavSection>('dashboard');
  const [loading, setLoading] = useState(true);
  const [clockSkewMs, setClockSkewMs] = useState(0);

  // Login state (existing volunteer email + password only)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Profile edit state
  const [profileForm, setProfileForm] = useState({ name: '', email: '', phone: '', bio: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncPayload = (payload: VolunteerDashboardPayload) => {
    setData(payload);
    setClockSkewMs(payload.eventTimer.serverTimeMs - Date.now());
    setProfileForm({
      name: payload.volunteer.name,
      email: payload.volunteer.email,
      phone: payload.volunteer.phone,
      bio: payload.volunteer.bio,
    });
  };

  const loadVolunteer = async () => {
    setLoading(true);
    try {
      const payload = await api.getVolunteerDashboard();
      syncPayload(payload);
      if (currentPath === '/volunteer/login' || currentPath === '/crew/login') {
        onNavigateRole('/volunteer');
      }
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      setData(null);
      if (status === 403 && onDemoted) {
        onDemoted();
        return;
      }
      if (currentPath === '/volunteer' || currentPath === '/crew') {
        onNavigateRole('/volunteer/login');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadVolunteer();
  }, []);

  const isVolunteerAuthed = Boolean(data?.authenticated);
  useEffect(() => {
    if (!isVolunteerAuthed) return;
    const events = new EventSource('/api/events');
    events.addEventListener('timer', (evt) => {
      try {
        const timer = JSON.parse((evt as MessageEvent<string>).data) as SharedEventTimer;
        setClockSkewMs(timer.serverTimeMs - Date.now());
        setData((prev) => (prev ? { ...prev, eventTimer: timer } : prev));
      } catch {
        // ignore
      }
    });
    events.addEventListener('roleSync', () => {
      api
        .getVolunteerDashboard()
        .then((payload) => syncPayload(payload))
        .catch((err) => {
          setData(null);
          const status = (err as Error & { status?: number }).status;
          if (status === 403 && onDemoted) {
            onDemoted();
          }
        });
    });

    return () => events.close();
  }, [isVolunteerAuthed]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await api.volunteerLogin({ email, password });
      syncPayload(res.dashboard);
      setPassword('');
      setActiveNav('dashboard');
      onNavigateRole('/volunteer');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await api.volunteerLogout();
    setData(null);
    if (onLogout) {
      onLogout();
    } else {
      onNavigateRole('/');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const res = await api.updateVolunteerProfile(profileForm);
      setData((prev) => (prev ? { ...prev, volunteer: res.volunteer } : prev));
      setProfileFeedback('PERSONAL PROFILE UPDATED');
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileFeedback('SELECT A VALID JPG, PNG, OR WEBP PHOTOGRAPH');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileFeedback('IMAGE MUST BE <= 5 MB');
      return;
    }
    setPendingAvatar(file);
  };

  if (loading) {
    return (
      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' }}>
        <MetallicCard featured style={{ maxWidth: '420px', width: '100%', textAlign: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
            <HackUtsavLogo size={44} />
            <div className="hu-metallic-text" style={{ fontSize: '0.96rem', fontWeight: 800, letterSpacing: '0.16em' }}>
              HACKCREW COMMAND
            </div>
            <div style={{ fontSize: '0.66rem', color: '#99969A', letterSpacing: '0.14em' }}>
              VERIFYING CREW SESSION...
            </div>
          </div>
        </MetallicCard>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' }}>
        <div style={{ position: 'fixed', top: '16px', right: '18px', zIndex: 45 }}>
          <ThemeToggleButton compact />
        </div>
        <MetallicCard featured style={{ maxWidth: '440px', width: '100%', padding: '28px 24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', textAlign: 'center', marginBottom: '20px' }}>
            <HackUtsavLogo size={48} />
            <div className="hu-metallic-text" style={{ fontSize: '1.35rem', fontWeight: 800, letterSpacing: '0.18em' }}>
              HACKCREW
            </div>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.2em', color: 'var(--hu-crimson-bright)' }}>
              HACKUTSAV &apos;27 – VOLUNTEER COMMAND CENTER
            </div>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.12em' }}>
                REGISTERED CREW EMAIL ADDRESS
              </label>
              <input
                type="email"
                className="hu-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. vikram.sen@hackcrew.in"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.12em' }}>
                PASSWORD
              </label>
              <input
                type="password"
                className="hu-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter authorized crew password"
                autoComplete="current-password"
                required
              />
            </div>

            {loginError && (
              <div style={{ fontSize: '0.68rem', color: '#FCA5A5', letterSpacing: '0.06em' }}>{loginError}</div>
            )}

            <MetallicButton type="submit" disabled={loggingIn} style={{ width: '100%' }}>
              {loggingIn ? 'VERIFYING CREW RECORD...' : 'SIGN IN TO HACKCREW'}
            </MetallicButton>
          </form>

          <div style={{ marginTop: '16px', textAlign: 'center', fontSize: '0.62rem', color: '#99969A' }}>
            <button
              type="button"
              onClick={() => onNavigateRole('/')}
              style={{ background: 'none', border: 'none', color: '#99969A', cursor: 'pointer', fontSize: '0.62rem', letterSpacing: '0.1em' }}
            >
              ← BACK TO ACCESS SELECTION
            </button>
          </div>
        </MetallicCard>
      </div>
    );
  }

  const { volunteer, eventTimer, schedule, announcements } = data;

  return (
    <DashboardLayout<VolunteerNavSection>
      brandTitle="HACKCREW"
      brandSubtitle="HACKUTSAV '27 – VOLUNTEER COMMAND CENTER"
      userName={volunteer.name}
      userRole={`${volunteer.id} // ${volunteer.role}`}
      userAvatarUrl={volunteer.avatarUrl}
      showNotifications={false}
      navItems={VOLUNTEER_NAV_ITEMS}
      sectionTitle="CREW OPERATIONS"
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      onLogout={() => void handleLogout()}
    >
      {activeNav === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="hu-hero-grid">
            {/* Welcome Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <MetallicCard featured>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.64rem', fontWeight: 700, letterSpacing: '0.2em', color: 'var(--hu-crimson-bright)' }}>
                    <span style={{ width: '8px', height: '8px', background: 'var(--hu-crimson-bright)', boxShadow: '0 0 10px var(--hu-crimson-bright)' }} />
                    HACKCREW // VOLUNTEER COMMAND
                  </div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.16em', color: '#99969A' }}>
                    WELCOME ON DUTY
                  </div>
                  <h1 className="hu-metallic-text" style={{ margin: 0, fontSize: 'clamp(1.3rem, 2.1vw, 1.85rem)', fontWeight: 800, letterSpacing: '0.1em' }}>
                    {volunteer.name}
                  </h1>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#D8D2C5', letterSpacing: '0.1em' }}>
                    {volunteer.role}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px', fontSize: '0.64rem', color: '#99969A' }}>
                    <span>ID: <strong className="hu-tabular" style={{ color: '#D8D2C5' }}>{volunteer.id}</strong></span>
                    <span>//</span>
                    <span>ZONE: <strong style={{ color: '#D8D2C5' }}>{volunteer.zone}</strong></span>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '0.7rem', color: 'rgba(216,210,197,0.78)', lineHeight: 1.5 }}>
                    Event operations center is live. Monitor the synchronized hackathon clock and execute checkpoint duties cleanly.
                  </p>
                </div>
              </MetallicCard>

              <MetallicCard title="SHIFT & SECTOR" subtitle={volunteer.shift}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <StatusIndicator label="ACTIVE DUTY" tone="confirmed" />
                  <span style={{ fontSize: '0.64rem', color: '#99969A', letterSpacing: '0.1em' }}>
                    READ-ONLY TIMER ACCESS
                  </span>
                </div>
              </MetallicCard>
            </div>

            {/* Central Shared Circular Timer (Read-Only, Reuses exact AnimatedMotionCircle) */}
            <div className="hu-hero-center hu-countdown-stage">
              <AnimatedMotionCircle
                mode="eventTimer"
                eventTimer={eventTimer}
                clockSkewMs={clockSkewMs}
                headingText="HACKCREW"
              />
            </div>

            {/* Right Column: Volunteer Responsibilities & Live Broadcasts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <MetallicCard title="ASSIGNED RESPONSIBILITIES" subtitle={volunteer.zone}>
                <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '0.7rem', color: '#D8D2C5', lineHeight: 1.65 }}>
                  {volunteer.responsibilities.map((resp) => (
                    <li key={resp}>{resp}</li>
                  ))}
                </ul>
              </MetallicCard>

              <MetallicCard
                title="COMMAND ANNOUNCEMENTS"
                icon={<IconAnnouncements size={15} color="var(--hu-crimson-bright)" />}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {announcements.slice(0, 3).map((ann) => (
                    <div
                      key={ann.id}
                      style={{
                        padding: '9px 11px',
                        background: 'rgba(10, 6, 8, 0.7)',
                        border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.28)',
                      }}
                    >
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#D8D2C5' }}>{ann.title}</div>
                      <div style={{ fontSize: '0.62rem', color: '#99969A', marginTop: '3px' }}>{ann.timestamp}</div>
                    </div>
                  ))}
                </div>
              </MetallicCard>
            </div>
          </div>

          {/* Vertical Event Schedule Timeline */}
          <MetallicCard
            title="EVENT SCHEDULE"
            subtitle="SYNCHRONIZED WITH EVENT COMMAND (READ-ONLY)"
            icon={<IconCalendar size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => setActiveNav('schedule')}>
                FULL TIMELINE
              </MetallicButton>
            }
          >
            <div style={{ position: 'relative', paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '6px',
                  top: '8px',
                  bottom: '8px',
                  width: '2px',
                  background: 'linear-gradient(180deg, var(--hu-crimson-bright) 0%, rgba(var(--hu-accent-deep-rgb), 0.22) 100%)',
                }}
              />
              {schedule.map((item) => (
                <div
                  key={item.id}
                  style={{
                    position: 'relative',
                    padding: '11px 14px',
                    background: item.progress === 'next' ? 'rgba(var(--hu-panel-tint-rgb), 0.48)' : 'rgba(9, 6, 8, 0.7)',
                    border: item.progress === 'next' ? '1px solid rgba(var(--hu-accent-rgb), 0.65)' : '1px solid rgba(153, 150, 154, 0.16)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: '-21px',
                      top: '16px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: item.progress === 'next' ? 'var(--hu-crimson-bright)' : 'var(--hu-burgundy)',
                      border: '2px solid var(--hu-crimson-bright)',
                    }}
                  />
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                    <span className="hu-tabular" style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--hu-crimson-bright)' }}>
                      {item.day} // {item.dateLabel} // {item.time}{item.endTime ? ` – ${item.endTime}` : ''}
                    </span>
                    <StatusIndicator
                      compact
                      label={item.progress === 'next' ? 'CURRENT / NEXT' : item.progress}
                      tone={item.progress === 'next' ? 'active' : item.progress === 'completed' ? 'confirmed' : 'pending'}
                    />
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#D8D2C5', marginTop: '4px' }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: '0.66rem', color: '#99969A', marginTop: '2px' }}>
                    LOCATION: <strong style={{ color: '#D8D2C5' }}>{item.venue}</strong>
                  </div>
                </div>
              ))}
            </div>
          </MetallicCard>
        </div>
      )}

      {activeNav === 'profile' && (
        <MetallicCard
          featured
          title="MY VOLUNTEER PROFILE"
          subtitle={`VOLUNTEER ID: ${volunteer.id} // ASSIGNED ROLE LOCKED BY ADMIN`}
          icon={<IconProfile size={17} color="var(--hu-crimson-bright)" />}
          headerRight={<StatusIndicator label={volunteer.active ? 'ACTIVE CREW' : 'INACTIVE'} tone="confirmed" />}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap', marginBottom: '18px' }}>
            <img
              src={volunteer.avatarUrl}
              alt={volunteer.name}
              onError={(e) => {
                e.currentTarget.src = buildDefaultAvatarUrl(volunteer.name, true);
              }}
              className="hu-avatar-frame"
              style={{ width: '82px', height: '82px', border: '2px solid var(--hu-crimson-bright)' }}
            />
            <div>
              <div className="hu-metallic-text" style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                {volunteer.name}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--hu-crimson-bright)', marginTop: '4px', letterSpacing: '0.12em' }}>
                {volunteer.role} (READ-ONLY)
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleAvatarSelect}
                  style={{ display: 'none' }}
                />
                <MetallicButton size="sm" variant="secondary" type="button" onClick={() => fileInputRef.current?.click()}>
                  {volunteer.hasCustomAvatar ? 'REPLACE PHOTO' : 'UPLOAD PHOTO'}
                </MetallicButton>
                {volunteer.hasCustomAvatar && (
                  <MetallicButton
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={async () => {
                      const res = await api.deleteVolunteerAvatar();
                      setData((prev) => (prev ? { ...prev, volunteer: res.volunteer } : prev));
                    }}
                  >
                    REMOVE PHOTO
                  </MetallicButton>
                )}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="hu-three-col">
              <div>
                <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                  FULL NAME
                </label>
                <input
                  className="hu-input"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                  EMAIL
                </label>
                <input
                  type="email"
                  className="hu-input"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm((f) => ({ ...f, email: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                  CONTACT NUMBER
                </label>
                <input
                  className="hu-input"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="hu-two-col">
              <div>
                <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                  ASSIGNED ROLE (ADMIN CONTROLLED)
                </label>
                <input className="hu-input" value={volunteer.role} disabled style={{ opacity: 0.6 }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                  ASSIGNED ZONE & SHIFT (ADMIN CONTROLLED)
                </label>
                <input
                  className="hu-input"
                  value={`${volunteer.zone} // ${volunteer.shift}`}
                  disabled
                  style={{ opacity: 0.6 }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                PERSONAL BIO / NOTES
              </label>
              <textarea
                className="hu-textarea"
                rows={3}
                value={profileForm.bio}
                onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))}
              />
            </div>

            <MetallicCard title="ASSIGNED RESPONSIBILITIES" style={{ padding: '14px' }}>
              <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '0.72rem', color: '#D8D2C5', lineHeight: 1.65 }}>
                {volunteer.responsibilities.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </MetallicCard>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <MetallicButton type="submit" disabled={savingProfile}>
                {savingProfile ? 'SAVING...' : 'SAVE PERSONAL DETAILS'}
              </MetallicButton>
              {profileFeedback && (
                <span style={{ fontSize: '0.68rem', color: '#D8D2C5', letterSpacing: '0.1em' }}>
                  {profileFeedback}
                </span>
              )}
            </div>
          </form>

          <AvatarUploadModal
            file={pendingAvatar}
            onCancel={() => setPendingAvatar(null)}
            onConfirm={async (blob) => {
              const res = await api.uploadVolunteerAvatar(blob);
              setData((prev) => (prev ? { ...prev, volunteer: res.volunteer } : prev));
              setPendingAvatar(null);
              setProfileFeedback('CREW PHOTOGRAPH UPDATED');
            }}
          />
        </MetallicCard>
      )}

      {activeNav === 'schedule' && (
        <MetallicCard
          featured
          title="EVENT SCHEDULE"
          subtitle="OFFICIAL HACKUTSAV '27 TIMELINE (READ-ONLY)"
          icon={<IconCalendar size={17} color="var(--hu-crimson-bright)" />}
        >
          <div style={{ position: 'relative', paddingLeft: '26px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '8px',
                top: '8px',
                bottom: '8px',
                width: '2px',
                background: 'linear-gradient(180deg, var(--hu-crimson-bright) 0%, rgba(var(--hu-accent-deep-rgb), 0.2) 100%)',
              }}
            />
            {schedule.map((item) => (
              <div
                key={item.id}
                style={{
                  position: 'relative',
                  padding: '14px 16px',
                  background: item.progress === 'next' ? 'rgba(var(--hu-panel-tint-rgb), 0.5)' : 'rgba(9, 6, 8, 0.72)',
                  border: item.progress === 'next' ? '1px solid rgba(var(--hu-accent-rgb), 0.65)' : '1px solid rgba(153, 150, 154, 0.2)',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: '-23px',
                    top: '20px',
                    width: '11px',
                    height: '11px',
                    borderRadius: '50%',
                    background: item.progress === 'next' ? 'var(--hu-crimson-bright)' : 'var(--hu-burgundy)',
                    border: '2px solid var(--hu-crimson-bright)',
                  }}
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                  <span className="hu-tabular" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--hu-crimson-bright)' }}>
                    {item.day} // {item.dateLabel} // {item.time}{item.endTime ? ` – ${item.endTime}` : ''}
                  </span>
                  <StatusIndicator
                    compact
                    label={item.progress === 'next' ? 'NEXT UP' : item.progress}
                    tone={item.progress === 'next' ? 'active' : item.progress === 'completed' ? 'confirmed' : 'pending'}
                  />
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#D8D2C5', marginTop: '6px' }}>
                  {item.title}
                </div>
                <p style={{ margin: '4px 0 6px', fontSize: '0.74rem', color: 'rgba(216,210,197,0.8)' }}>
                  {item.description}
                </p>
                <div style={{ fontSize: '0.64rem', color: '#99969A' }}>
                  LOCATION: <strong style={{ color: '#D8D2C5' }}>{item.venue}</strong>
                </div>
              </div>
            ))}
          </div>
        </MetallicCard>
      )}
    </DashboardLayout>
  );
};
