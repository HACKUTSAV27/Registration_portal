import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { SidebarNavItem } from '../../components/DashboardSidebar';
import {
  HackUtsavLogo,
  IconAnnouncements,
  IconCalendar,
  IconContact,
  IconDashboard,
  IconPayment,
  IconProfile,
  IconRequests,
  IconShield,
  IconTeam,
  IconTimer,
  IconUsers,
} from '../../components/HudIcons';
import { LoadingScreen } from '../../components/LoadingScreen';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { api } from '../../services/api';
import type {
  AdminDashboardPayload,
  AdminNavSection,
  AdminProfile,
  SharedEventTimer,
} from '../../types/dashboard';
import { buildDefaultAvatarUrl } from '../../utils/avatar';
import { AdminProfileView, AdminVolunteersView } from './AdminCrewProfileView';
import { AdminEventSettingsView } from './AdminEventSettingsView';
import { AdminContactsView, AdminRequestsView } from './AdminInboxView';
import { AdminAnnouncementsView, AdminScheduleView } from './AdminOperationsView';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminPaymentsView } from './AdminPaymentsView';
import { AdminParticipantsView, AdminTeamsView } from './AdminTeamsParticipantsView';
import { AdminTimerControlView } from './AdminTimerControlView';

export interface AdminPortalProps {
  currentPath: string;
  onNavigateRoute: (path: string) => void;
  onLogout?: () => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  currentPath,
  onNavigateRoute,
  onLogout,
}) => {
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [authAdmin, setAuthAdmin] = useState<AdminProfile | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [activeNav, setActiveNav] = useState<AdminNavSection>('dashboard');
  const [loading, setLoading] = useState(true);
  const [clockSkewMs, setClockSkewMs] = useState(0);

  // Login form state (zero hardcoded password in frontend!)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Forced first-login password change state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confPass, setConfPass] = useState('');
  const [changeErr, setChangeErr] = useState<string | null>(null);

  const loadAdminSession = async () => {
    setLoading(true);
    try {
      const me = await api.getAdminMe();
      setAuthAdmin(me.admin);
      setMustChangePassword(me.mustChangePassword);
      if (!me.mustChangePassword) {
        const dash = await api.getAdminDashboard();
        setData(dash);
        setClockSkewMs(dash.eventTimer.serverTimeMs - Date.now());
      }
      if (currentPath === '/admin/login') {
        onNavigateRoute('/admin');
      }
    } catch {
      setAuthAdmin(null);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminSession();
  }, []);

  useEffect(() => {
    if (!authAdmin || mustChangePassword) return;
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
        .getAdminDashboard()
        .then((dash) => {
          setData(dash);
          setClockSkewMs(dash.eventTimer.serverTimeMs - Date.now());
        })
        .catch(() => {
          // ignore if unauthenticated
        });
    });

    return () => events.close();
  }, [authAdmin, mustChangePassword]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await api.adminLogin({ username, password });
      setAuthAdmin(res.admin);
      setMustChangePassword(res.mustChangePassword);
      setPassword('');
      if (!res.mustChangePassword) {
        const dash = await api.getAdminDashboard();
        setData(dash);
        setClockSkewMs(dash.eventTimer.serverTimeMs - Date.now());
      }
      onNavigateRoute('/admin');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangeErr(null);
    if (newPass !== confPass) {
      setChangeErr('New password and confirmation do not match.');
      return;
    }
    try {
      const res = await api.changeAdminPassword({ currentPassword: curPass, newPassword: newPass });
      setAuthAdmin(res.admin);
      setMustChangePassword(false);
      setCurPass('');
      setNewPass('');
      setConfPass('');
      const dash = await api.getAdminDashboard();
      setData(dash);
      setClockSkewMs(dash.eventTimer.serverTimeMs - Date.now());
      onNavigateRoute('/admin');
    } catch (err) {
      setChangeErr(err instanceof Error ? err.message : 'Password change failed');
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    setAuthAdmin(null);
    setData(null);
    setMustChangePassword(false);
    if (onLogout) {
      onLogout();
    } else {
      onNavigateRoute('/');
    }
  };

  if (loading) {
    return (
      <LoadingScreen
        title="HACKUTSAV'27 ADMIN"
        subtitle="VERIFYING ADMIN CLEARANCE..."
      />
    );
  }

  // Dedicated /admin/login Gate
  if (!authAdmin) {
    return (
      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' }}>
        <div style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top))', left: '14px', zIndex: 45 }}>
          <MetallicButton size="sm" variant="secondary" onClick={() => onNavigateRoute('/')}>
            ← HOME
          </MetallicButton>
        </div>
        <div style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top))', right: '14px', zIndex: 45 }}>
          <ThemeToggleButton compact />
        </div>
        <MetallicCard featured style={{ maxWidth: '440px', width: '100%', padding: '28px 24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', textAlign: 'center', marginBottom: '20px' }}>
            <HackUtsavLogo size={48} />
            <div className="hu-metallic-text" style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '0.16em' }}>
              HACKUTSAV ADMIN
            </div>
            <div style={{ fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.2em', color: 'var(--hu-crimson-bright)' }}>
              EVENT MANAGEMENT COMMAND CENTER
            </div>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.12em' }}>
                ADMIN USERNAME
              </label>
              <input
                className="hu-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter administrator username"
                autoComplete="username"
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
                placeholder="Enter administrator password"
                autoComplete="current-password"
                required
              />
            </div>
            {loginError && <div style={{ fontSize: '0.68rem', color: '#FCA5A5' }}>{loginError}</div>}
            <MetallicButton type="submit" disabled={loggingIn} style={{ width: '100%' }}>
              {loggingIn ? 'AUTHENTICATING...' : 'SIGN IN TO ADMIN COMMAND'}
            </MetallicButton>
          </form>

          <div style={{ marginTop: '16px', textAlign: 'center', fontSize: '0.62rem' }}>
            <button type="button" onClick={() => onNavigateRoute('/')} style={{ background: 'none', border: 'none', color: '#99969A', cursor: 'pointer', fontSize: '0.62rem', letterSpacing: '0.1em' }}>
              ← BACK TO HACKUTSAV PORTAL
            </button>
          </div>
        </MetallicCard>
      </div>
    );
  }

  // Forced Initial Password Change Gate
  if (mustChangePassword || !data) {
    return (
      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' }}>
        <div style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top))', left: '14px', zIndex: 45 }}>
          <MetallicButton size="sm" variant="secondary" onClick={() => onNavigateRoute('/')}>
            ← HOME
          </MetallicButton>
        </div>
        <div style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top))', right: '14px', zIndex: 45 }}>
          <ThemeToggleButton compact />
        </div>
        <MetallicCard
          featured
          title="MANDATORY INITIAL PASSWORD CHANGE"
          subtitle="SECURITY POLICY: UPDATE BOOTSTRAP PASSWORD BEFORE ACCESSING ADMIN DASHBOARD"
          icon={<IconShield size={18} color="var(--hu-crimson-bright)" />}
          style={{ maxWidth: '480px', width: '100%' }}
        >
          <form onSubmit={handleForcedPasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                CURRENT INITIAL PASSWORD
              </label>
              <input type="password" className="hu-input" value={curPass} onChange={(e) => setCurPass(e.target.value)} required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                NEW PASSWORD (MINIMUM 8 CHARACTERS)
              </label>
              <input type="password" className="hu-input" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                CONFIRM NEW PASSWORD
              </label>
              <input type="password" className="hu-input" value={confPass} onChange={(e) => setConfPass(e.target.value)} required />
            </div>
            {changeErr && <div style={{ fontSize: '0.68rem', color: '#FCA5A5' }}>{changeErr}</div>}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', marginTop: '4px' }}>
              <MetallicButton type="submit">ROTATE PASSWORD &amp; ENTER</MetallicButton>
              <MetallicButton type="button" variant="ghost" onClick={() => void handleLogout()}>
                LOGOUT
              </MetallicButton>
            </div>
          </form>
        </MetallicCard>
      </div>
    );
  }

  const adminNavItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: (c) => <IconDashboard color={c} /> },
    { id: 'settings', label: 'Event Settings', icon: (c) => <IconCalendar color={c} /> },
    { id: 'timer', label: 'Timer Control', icon: (c) => <IconTimer color={c} /> },
    { id: 'teams', label: 'Teams', icon: (c) => <IconTeam color={c} /> },
    { id: 'participants', label: 'Participants', icon: (c) => <IconUsers color={c} /> },
    { id: 'payments', label: 'Payment History', icon: (c) => <IconPayment color={c} /> },
    { id: 'schedule', label: 'Event Schedule', icon: (c) => <IconCalendar color={c} /> },
    {
      id: 'requests',
      label: 'Participant Requests',
      badge: data.stats.openParticipantRequests,
      icon: (c) => <IconRequests color={c} />,
    },
    {
      id: 'contacts',
      label: 'Contact Messages',
      badge: data.stats.unreadContactMessages,
      icon: (c) => <IconContact color={c} />,
    },
    { id: 'announcements', label: 'Announcements', icon: (c) => <IconAnnouncements color={c} /> },
    { id: 'volunteers', label: 'Volunteer Management', icon: (c) => <IconShield color={c} /> },
    { id: 'profile', label: 'Admin Profile', icon: (c) => <IconProfile color={c} /> },
  ];

  return (
    <DashboardLayout<AdminNavSection>
      brandTitle="HACKUTSAV ADMIN"
      brandSubtitle="EVENT MANAGEMENT COMMAND CENTER"
      userName={data.admin.name}
      userRole={data.admin.role}
      userAvatarUrl={buildDefaultAvatarUrl(data.admin.name, true)}
      showNotifications={false}
      navItems={adminNavItems}
      sectionTitle="ADMINISTRATION"
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      onLogout={() => void handleLogout()}
    >
      {activeNav === 'dashboard' && (
        <AdminOverviewView data={data} clockSkewMs={clockSkewMs} onNavigate={setActiveNav} />
      )}

      {activeNav === 'settings' && (
        <AdminEventSettingsView
          eventConfig={data.eventConfig}
          feePerTeam={data.feePerTeam ?? 500}
          upiId={data.upiId ?? 'hackutsav27@okaxis'}
          organizers={data.organizers ?? []}
          onSave={async (payload) => {
            const next = await api.updateAdminEventConfig(payload);
            setData(next);
          }}
        />
      )}

      {activeNav === 'timer' && (
        <AdminTimerControlView
          eventTimer={data.eventTimer}
          clockSkewMs={clockSkewMs}
          onStart={async () => {
            const res = await api.timerStart();
            setClockSkewMs(res.eventTimer.serverTimeMs - Date.now());
            setData((prev) => (prev ? { ...prev, eventTimer: res.eventTimer } : prev));
          }}
          onStop={async () => {
            const res = await api.timerStop();
            setClockSkewMs(res.eventTimer.serverTimeMs - Date.now());
            setData((prev) => (prev ? { ...prev, eventTimer: res.eventTimer } : prev));
          }}
          onResume={async () => {
            const res = await api.timerResume();
            setClockSkewMs(res.eventTimer.serverTimeMs - Date.now());
            setData((prev) => (prev ? { ...prev, eventTimer: res.eventTimer } : prev));
          }}
          onReset={async () => {
            const res = await api.timerReset();
            setClockSkewMs(res.eventTimer.serverTimeMs - Date.now());
            setData((prev) => (prev ? { ...prev, eventTimer: res.eventTimer } : prev));
          }}
          onSetDuration={async (payload) => {
            const res = await api.timerSetDuration(payload);
            setClockSkewMs(res.eventTimer.serverTimeMs - Date.now());
            setData((prev) => (prev ? { ...prev, eventTimer: res.eventTimer } : prev));
          }}
        />
      )}

      {activeNav === 'teams' && (
        <AdminTeamsView
          teams={data.teams}
          onUpdateTeam={async (id, payload) => {
            const next = await api.updateAdminTeam(id, payload);
            setData(next);
          }}
        />
      )}

      {activeNav === 'participants' && (
        <AdminParticipantsView
          participants={data.participants}
          onUpdateParticipant={async (id, payload) => {
            const next = await api.updateAdminParticipant(id, payload);
            setData(next);
          }}
          onDeleteParticipant={async (id) => {
            const next = await api.deleteAdminParticipant(id);
            setData(next);
          }}
        />
      )}

      {activeNav === 'payments' && (
        <AdminPaymentsView
          payments={data.payments}
          auditLog={data.paymentAuditLog}
          onUpdatePayment={async (id, payload) => {
            const next = await api.updateAdminPayment(id, payload);
            setData(next);
          }}
        />
      )}

      {activeNav === 'schedule' && (
        <AdminScheduleView
          schedule={data.schedule}
          onCreate={async (payload) => {
            const res = await api.createScheduleItem(payload);
            setData((prev) => (prev ? { ...prev, schedule: res.schedule } : prev));
          }}
          onUpdate={async (id, payload) => {
            const res = await api.updateScheduleItem(id, payload);
            setData((prev) => (prev ? { ...prev, schedule: res.schedule } : prev));
          }}
          onDelete={async (id) => {
            const res = await api.deleteScheduleItem(id);
            setData((prev) => (prev ? { ...prev, schedule: res.schedule } : prev));
          }}
        />
      )}

      {activeNav === 'requests' && (
        <AdminRequestsView
          requests={data.requests}
          onUpdateRequest={async (id, payload) => {
            const res = await api.updateParticipantRequest(id, payload);
            setData((prev) => (prev ? { ...prev, requests: res.requests } : prev));
          }}
        />
      )}

      {activeNav === 'contacts' && (
        <AdminContactsView
          messages={data.contactMessages}
          onUpdateMessage={async (id, payload) => {
            const res = await api.updateContactMessage(id, payload);
            setData((prev) => (prev ? { ...prev, contactMessages: res.contactMessages } : prev));
          }}
        />
      )}

      {activeNav === 'announcements' && (
        <AdminAnnouncementsView
          announcements={data.announcements}
          onCreate={async (payload) => {
            const res = await api.createAnnouncement(payload);
            setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
          }}
          onUpdate={async (id, payload) => {
            const res = await api.updateAnnouncement(id, payload);
            setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
          }}
          onDelete={async (id) => {
            const res = await api.deleteAnnouncement(id);
            setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
          }}
        />
      )}

      {activeNav === 'volunteers' && (
        <AdminVolunteersView
          volunteers={data.volunteers}
          onCreateVolunteer={async (payload) => {
            const res = await api.createVolunteer(payload);
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    volunteers: res.volunteers,
                    stats: { ...prev.stats, totalVolunteers: res.volunteers.length },
                  }
                : prev
            );
          }}
          onUpdateVolunteer={async (id, payload) => {
            const res = await api.updateVolunteer(id, payload);
            setData((prev) => (prev ? { ...prev, volunteers: res.volunteers } : prev));
          }}
          onDeleteVolunteer={async (id) => {
            const res = await api.deleteVolunteer(id);
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    volunteers: res.volunteers,
                    stats: { ...prev.stats, totalVolunteers: res.volunteers.length },
                  }
                : prev
            );
          }}
        />
      )}

      {activeNav === 'profile' && (
        <AdminProfileView
          admin={data.admin}
          onUpdateProfile={async (payload) => {
            const res = await api.updateAdminProfile(payload);
            setData((prev) => (prev ? { ...prev, admin: res.admin } : prev));
          }}
          onChangePassword={async (payload) => {
            const res = await api.changeAdminPassword(payload);
            setData((prev) => (prev ? { ...prev, admin: res.admin } : prev));
          }}
        />
      )}
    </DashboardLayout>
  );
};
