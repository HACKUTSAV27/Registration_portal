import React, { useEffect, useState } from 'react';
import { DashboardLayout } from './components/DashboardLayout';
import { GlobalBackground } from './components/GlobalBackground';
import { HackUtsavLogo } from './components/HudIcons';
import { MetallicButton } from './components/MetallicButton';
import { MetallicCard } from './components/MetallicCard';
import { api, type RegisterParticipantPayload } from './services/api';
import type { DashboardPayload, NavSection, SharedEventTimer } from './types/dashboard';
import { AdminPortal } from './views/admin/AdminPortal';
import { AnnouncementsView } from './views/AnnouncementsView';
import { ContactView } from './views/ContactView';
import { DashboardOverview } from './views/DashboardOverview';
import { EntryPortalPage } from './views/EntryPortalPage';
import { FoodScheduleView } from './views/FoodScheduleView';
import { GatewayAuthView } from './views/GatewayAuthView';
import { ParticipantAuthView } from './views/ParticipantAuthView';
import { PaymentView } from './views/PaymentView';
import { ProfileView } from './views/ProfileView';
import { ScheduleView } from './views/ScheduleView';
import { TeamView } from './views/TeamView';
import { TicketView } from './views/TicketView';
import { VolunteerPortal } from './views/volunteer/VolunteerPortal';

export const App: React.FC = () => {
  const [routePath, setRoutePath] = useState<string>(() => window.location.pathname || '/');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [clockSkewMs, setClockSkewMs] = useState(0);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gatewayChecked, setGatewayChecked] = useState(false);
  const [gatewayAuthenticated, setGatewayAuthenticated] = useState(false);

  const navigateRoute = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoutePath(nextPath);
  };

  useEffect(() => {
    const onPopState = () => setRoutePath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getGatewaySession()
      .then((res) => {
        if (!active) return;
        setGatewayAuthenticated(Boolean(res.authenticated));
      })
      .catch(() => {
        if (!active) return;
        setGatewayAuthenticated(false);
      })
      .finally(() => {
        if (active) setGatewayChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const isVolunteerRoute = routePath.startsWith('/volunteer') || routePath.startsWith('/crew');
  const isAdminRoute = routePath.startsWith('/admin');
  const isParticipantLoginRoute = routePath === '/participant/login';
  const isParticipantDashboardRoute =
    routePath === '/participant' || routePath === '/participant/dashboard';

  const loadParticipantDashboard = async (redirectOnUnauth = true) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api.getDashboard();
      setData(payload);
      if (payload.eventTimer) {
        setClockSkewMs(payload.eventTimer.serverTimeMs - Date.now());
      }
      if (isParticipantLoginRoute) {
        navigateRoute('/participant/dashboard');
      }
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      setData(null);
      if (status === 401) {
        if (redirectOnUnauth && isParticipantDashboardRoute) {
          navigateRoute('/participant/login');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Unable to connect to HackUtsav API');
      }
    } finally {
      setLoading(false);
    }
  };

  // Sync participant auth & SSE when inside participant routes
  useEffect(() => {
    if (!isParticipantDashboardRoute && !isParticipantLoginRoute) {
      return;
    }

    void loadParticipantDashboard(true);

    const events = new EventSource('/api/events');
    events.addEventListener('roleSync', () => {
      api
        .getDashboard()
        .then((payload) => {
          setData(payload);
          if (payload.eventTimer) {
            setClockSkewMs(payload.eventTimer.serverTimeMs - Date.now());
          }
        })
        .catch(() => {
          // ignore if logged out
        });
    });
    events.addEventListener('timer', (evt) => {
      try {
        const timer = JSON.parse((evt as MessageEvent<string>).data) as SharedEventTimer;
        setClockSkewMs(timer.serverTimeMs - Date.now());
        setData((prev) => (prev ? { ...prev, eventTimer: timer } : prev));
      } catch {
        // ignore malformed timer event
      }
    });
    events.addEventListener('connected', () => {
      api
        .getTimer()
        .then((timer) => {
          setClockSkewMs(timer.serverTimeMs - Date.now());
          setData((prev) => (prev ? { ...prev, eventTimer: timer } : prev));
        })
        .catch(() => {
          // ignore
        });
    });

    return () => {
      events.close();
    };
  }, [isParticipantDashboardRoute, isParticipantLoginRoute]);

  const handleParticipantLogin = async (payload: { email: string; password: string }) => {
    const res = await api.login(payload);
    setData(res.dashboard);
    if (res.dashboard.eventTimer) {
      setClockSkewMs(res.dashboard.eventTimer.serverTimeMs - Date.now());
    }
    setActiveNav('dashboard');
    navigateRoute('/participant/dashboard');
  };

  const handleParticipantRegister = async (payload: RegisterParticipantPayload) => {
    const res = await api.registerParticipant(payload);
    setData(res.dashboard);
    if (res.dashboard.eventTimer) {
      setClockSkewMs(res.dashboard.eventTimer.serverTimeMs - Date.now());
    }
    setActiveNav('dashboard');
    navigateRoute('/participant/dashboard');
  };

  const handleParticipantLogout = async () => {
    await api.logout();
    setData(null);
    navigateRoute('/participant/login');
  };

  if (isAdminRoute) {
    return (
      <>
        <GlobalBackground />
        <AdminPortal currentPath={routePath} onNavigateRoute={navigateRoute} />
      </>
    );
  }

  if (!gatewayChecked) {
    return (
      <>
        <GlobalBackground />
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
          }}
        >
          <MetallicCard featured style={{ maxWidth: '420px', width: '100%', textAlign: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
              <HackUtsavLogo size={48} />
              <div className="hu-metallic-text" style={{ fontSize: '1rem', fontWeight: 800, letterSpacing: '0.18em' }}>
                INITIALIZING PORTAL GATEWAY
              </div>
              <div style={{ fontSize: '0.68rem', color: '#99969A', letterSpacing: '0.14em' }}>
                VERIFYING ACCESS SESSION...
              </div>
            </div>
          </MetallicCard>
        </div>
      </>
    );
  }

  if (!gatewayAuthenticated) {
    return (
      <>
        <GlobalBackground />
        <GatewayAuthView
          onLogin={async (payload) => {
            const res = await api.gatewayLogin(payload);
            setGatewayAuthenticated(Boolean(res.authenticated));
          }}
          onSignup={async (payload) => {
            const res = await api.gatewaySignup(payload);
            setGatewayAuthenticated(Boolean(res.authenticated));
          }}
          onGoogleAuth={async (payload) => {
            const res = await api.gatewayGoogleAuth(payload);
            setGatewayAuthenticated(Boolean(res.authenticated));
          }}
        />
      </>
    );
  }

  if (isVolunteerRoute) {
    return (
      <>
        <GlobalBackground />
        <VolunteerPortal currentPath={routePath} onNavigateRole={navigateRoute} />
      </>
    );
  }

  // Unified Access-Selection Page (Root /)
  if (!isParticipantLoginRoute && !isParticipantDashboardRoute) {
    return (
      <>
        <GlobalBackground />
        <EntryPortalPage
          onSelectCrew={() => navigateRoute('/volunteer/login')}
          onSelectParticipant={() => navigateRoute('/participant/login')}
        />
      </>
    );
  }

  return (
    <>
      <GlobalBackground />

      {loading ? (
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
          }}
        >
          <MetallicCard featured style={{ maxWidth: '420px', width: '100%', textAlign: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
              <HackUtsavLogo size={48} />
              <div className="hu-metallic-text" style={{ fontSize: '1rem', fontWeight: 800, letterSpacing: '0.18em' }}>
                INITIALIZING COMMAND CENTER
              </div>
              <div style={{ fontSize: '0.68rem', color: '#99969A', letterSpacing: '0.14em' }}>
                VERIFYING PARTICIPANT SESSION...
              </div>
            </div>
          </MetallicCard>
        </div>
      ) : error ? (
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
          }}
        >
          <MetallicCard featured title="CONNECTION INTERRUPTED" style={{ maxWidth: '460px', width: '100%' }}>
            <p style={{ fontSize: '0.76rem', color: '#D8D2C5', marginTop: 0 }}>{error}</p>
            <MetallicButton onClick={() => void loadParticipantDashboard(true)}>RETRY LINK</MetallicButton>
          </MetallicCard>
        </div>
      ) : !data || !data.authenticated || isParticipantLoginRoute ? (
        <ParticipantAuthView
          onLogin={handleParticipantLogin}
          onRegister={handleParticipantRegister}
          onBackHome={() => navigateRoute('/')}
        />
      ) : (
        <DashboardLayout
          participant={data.participant}
          announcements={data.announcements}
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          onMarkAnnouncementRead={async (id) => {
            const res = await api.markAnnouncementRead(id);
            setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
          }}
          onMarkAllAnnouncementsRead={async () => {
            const res = await api.markAllAnnouncementsRead();
            setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
          }}
          onLogout={() => void handleParticipantLogout()}
        >
          {activeNav === 'dashboard' && (
            <DashboardOverview
              data={data}
              clockSkewMs={clockSkewMs}
              onNavigate={setActiveNav}
              onMarkAnnouncementRead={async (id) => {
                const res = await api.markAnnouncementRead(id);
                setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
              }}
            />
          )}

          {activeNav === 'team' && (
            <TeamView
              team={data.team}
              onUpdateTeam={async (payload) => {
                const res = await api.updateTeam(payload);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
              }}
              onAddMember={async (payload) => {
                const res = await api.addTeamMember(payload);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
              }}
            />
          )}

          {activeNav === 'profile' && (
            <ProfileView
              participant={data.participant}
              onSaveProfile={async (payload) => {
                const res = await api.updateParticipant(payload);
                setData((prev) =>
                  prev ? { ...prev, participant: res.participant, team: res.team } : prev
                );
              }}
              onUploadAvatar={async (blob) => {
                const res = await api.uploadAvatar(blob);
                setData((prev) =>
                  prev ? { ...prev, participant: res.participant, team: res.team } : prev
                );
              }}
              onDeleteAvatar={async () => {
                const res = await api.deleteAvatar();
                setData((prev) =>
                  prev ? { ...prev, participant: res.participant, team: res.team } : prev
                );
              }}
            />
          )}

          {activeNav === 'ticket' && (
            <TicketView participant={data.participant} team={data.team} ticket={data.ticket} />
          )}

          {activeNav === 'payment' && (
            <PaymentView
              payment={data.payment}
              onSubmitPayment={async (payload) => {
                const res = await api.submitPayment(payload);
                setData((prev) => (prev ? { ...prev, payment: res.payment } : prev));
              }}
            />
          )}

          {activeNav === 'schedule' && (
            <ScheduleView
              schedule={data.schedule}
              onToggleBookmark={async (id) => {
                const res = await api.toggleScheduleBookmark(id);
                setData((prev) => (prev ? { ...prev, schedule: res.schedule } : prev));
              }}
            />
          )}

          {activeNav === 'food' && (
            <FoodScheduleView
              foodSchedule={data.foodSchedule}
              participant={data.participant}
              onToggleConfirm={async (id) => {
                const res = await api.toggleFoodConfirm(id);
                setData((prev) => (prev ? { ...prev, foodSchedule: res.foodSchedule } : prev));
              }}
            />
          )}

          {activeNav === 'announcements' && (
            <AnnouncementsView
              announcements={data.announcements}
              onMarkRead={async (id) => {
                const res = await api.markAnnouncementRead(id);
                setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
              }}
              onMarkAllRead={async () => {
                const res = await api.markAllAnnouncementsRead();
                setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
              }}
            />
          )}

          {activeNav === 'contact' && (
            <ContactView
              organizers={data.organizers}
              tickets={data.contactTickets}
              requests={data.participantRequests}
              onSubmitTicket={async (payload) => {
                const res = await api.submitContactTicket(payload);
                setData((prev) => (prev ? { ...prev, contactTickets: res.contactTickets } : prev));
              }}
              onSubmitRequest={async (payload) => {
                const res = await api.submitParticipantRequest(payload);
                setData((prev) =>
                  prev ? { ...prev, participantRequests: res.participantRequests } : prev
                );
              }}
            />
          )}
        </DashboardLayout>
      )}
    </>
  );
};

export default App;
