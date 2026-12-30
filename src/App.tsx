import React, { useEffect, useState } from 'react';
import { DashboardLayout } from './components/DashboardLayout';
import { GlobalBackground } from './components/GlobalBackground';
import { LoadingScreen } from './components/LoadingScreen';
import { MetallicButton } from './components/MetallicButton';
import { MetallicCard } from './components/MetallicCard';
import { api, type RegisterParticipantPayload } from './services/api';
import { scrollPageToTop } from './utils/scroll';
import type {
  DashboardPayload,
  GatewayAccountInfo,
  NavSection,
  SharedEventTimer,
  UserRole,
} from './types/dashboard';
import type { TeamTicketData } from './types/tickets';
import { AdminPortal } from './views/admin/AdminPortal';
import { AboutView } from './views/AboutView';
import { EventDetailsPage } from './views/EventDetailsPage';
import { AnnouncementsView } from './views/AnnouncementsView';
import { ContactView } from './views/ContactView';
import { DashboardOverview } from './views/DashboardOverview';
import { GatewayAuthView } from './views/GatewayAuthView';
import { LandingPageView } from './views/LandingPageView';
import { PublicLandingPage } from './views/PublicLandingPage';
import { ParticipantAuthView } from './views/ParticipantAuthView';
import { PaymentView } from './views/PaymentView';
import { ProfileView } from './views/ProfileView';
import { ScheduleView } from './views/ScheduleView';
import { TeamTicketView } from './views/TeamTicketView';
import { TeamView } from './views/TeamView';
import { VolunteerPortal } from './views/volunteer/VolunteerPortal';

export const App: React.FC = () => {
  const [routePath, setRoutePath] = useState<string>(() => window.location.pathname || '/');
  const isPublicLandingRoute = routePath === '/' || routePath === '';
  const isVolunteerRoute = routePath.startsWith('/volunteer') || routePath.startsWith('/crew');
  const isAdminRoute = routePath.startsWith('/admin');
  const isParticipantLoginRoute = routePath === '/participant/login';
  const isParticipantDashboardRoute =
    routePath === '/participant' || routePath === '/participant/dashboard';
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [teamTickets, setTeamTickets] = useState<TeamTicketData | null>(null);
  const [clockSkewMs, setClockSkewMs] = useState(0);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gatewayChecked, setGatewayChecked] = useState(false);
  const [gatewayAuthenticated, setGatewayAuthenticated] = useState(false);
  const [gatewayAccount, setGatewayAccount] = useState<GatewayAccountInfo | null>(null);
  const [gatewayRole, setGatewayRole] = useState<UserRole | null>(null);
  const [landingOnly, setLandingOnly] = useState(false);

  // Brief branded intro splash once per browser session (instant tap/click skip)
  const [introSplashVisible, setIntroSplashVisible] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('hu_intro_seen') !== '1';
    } catch {
      return false;
    }
  });
  const [introSplashFading, setIntroSplashFading] = useState(false);

  useEffect(() => {
    if (!introSplashVisible) return;
    const fadeTimer = window.setTimeout(() => setIntroSplashFading(true), 2200);
    const hideTimer = window.setTimeout(() => {
      setIntroSplashVisible(false);
      try {
        window.sessionStorage.setItem('hu_intro_seen', '1');
      } catch {
        // ignore storage restrictions
      }
    }, 2650);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [introSplashVisible]);

  const dismissIntroSplash = () => {
    setIntroSplashFading(true);
    window.setTimeout(() => {
      setIntroSplashVisible(false);
      try {
        window.sessionStorage.setItem('hu_intro_seen', '1');
      } catch {
        // ignore
      }
    }, 320);
  };

  const defaultRouteForRole = (
    role: UserRole | null | undefined,
    isLandingOnly = false
  ): string => {
    if (role === 'admin') return '/admin';
    if (role === 'volunteer') return isLandingOnly ? '/landing' : '/volunteer';
    if (role === 'participant') return '/participant/dashboard';
    return '/participant/login';
  };

  const navigateRoute = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoutePath(nextPath);
    scrollPageToTop('auto');
  };

  useEffect(() => {
    const onPopState = () => setRoutePath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncGatewaySession = async () => {
    try {
      const res = await api.getGatewaySession();
      const authed = Boolean(res.authenticated);
      const nextRole = res.role ?? res.account?.role ?? null;
      const isLanding = Boolean(res.landingOnly ?? res.account?.landingOnly);
      setGatewayAuthenticated(authed);
      setGatewayAccount(res.account ?? null);
      setGatewayRole(nextRole);
      setLandingOnly(isLanding);
      if (authed && isLanding && !routePath.startsWith('/admin') && routePath !== '/' && routePath !== '/about') {
        navigateRoute('/landing');
      } else if (authed && !isLanding && routePath === '/landing' && nextRole === 'volunteer') {
        navigateRoute('/volunteer');
      }
    } catch {
      setGatewayAuthenticated(false);
      setGatewayAccount(null);
      setGatewayRole(null);
      setLandingOnly(false);
    } finally {
      setGatewayChecked(true);
    }
  };

  useEffect(() => {
    void syncGatewaySession();
  }, []);

  useEffect(() => {
    if (!gatewayChecked || !gatewayAuthenticated) return;
    if (routePath === '/' || routePath === '' || routePath === '/about') return;
    if (landingOnly && !isAdminRoute) {
      if (routePath !== '/landing') {
        navigateRoute('/landing');
      }
      return;
    }
    if (routePath === '/login') {
      navigateRoute(defaultRouteForRole(gatewayRole, landingOnly));
    }
  }, [gatewayChecked, gatewayAuthenticated, gatewayRole, landingOnly, routePath]);

  // Listen for Admin volunteer promote/demote events while signed in as volunteer/landing-only
  useEffect(() => {
    if (!gatewayAuthenticated || gatewayRole !== 'volunteer') return;
    const events = new EventSource('/api/events');
    events.addEventListener('roleSync', () => {
      void syncGatewaySession();
    });
    return () => events.close();
  }, [gatewayAuthenticated, gatewayRole]);

  const loadTeamTickets = async () => {
    try {
      const ticketsPayload = await api.getTeamTickets();
      setTeamTickets(ticketsPayload);
    } catch {
      // Keep prior state cleanly on transient failure
    }
  };

  const loadParticipantDashboard = async (redirectOnUnauth = true) => {
    setLoading(true);
    setError(null);
    try {
      const [payload, ticketsPayload] = await Promise.all([
        api.getDashboard(),
        api.getTeamTickets().catch(() => null),
      ]);
      setData(payload);
      if (ticketsPayload) {
        setTeamTickets(ticketsPayload);
      }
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
          void loadTeamTickets();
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

  const resetToGatewayLogin = async (callGatewayLogout = false) => {
    if (callGatewayLogout) {
      await api.gatewayLogout().catch(() => {});
    }
    setData(null);
    setTeamTickets(null);
    setGatewayAuthenticated(false);
    setGatewayAccount(null);
    setGatewayRole(null);
    setLandingOnly(false);
    navigateRoute('/');
  };

  const handleParticipantLogin = async (payload: { email: string; password: string }) => {
    const res = await api.login(payload);
    setData(res.dashboard);
    if (res.dashboard.eventTimer) {
      setClockSkewMs(res.dashboard.eventTimer.serverTimeMs - Date.now());
    }
    setGatewayAuthenticated(true);
    setGatewayRole('participant');
    setActiveNav('dashboard');
    navigateRoute('/participant/dashboard');
  };

  const handleParticipantRegister = async (payload: RegisterParticipantPayload) => {
    const res = await api.registerParticipant(payload);
    setData(res.dashboard);
    if (res.dashboard.eventTimer) {
      setClockSkewMs(res.dashboard.eventTimer.serverTimeMs - Date.now());
    }
    setGatewayAuthenticated(true);
    setGatewayRole('participant');
    setActiveNav('dashboard');
    navigateRoute('/participant/dashboard');
  };

  const handleParticipantLogout = async () => {
    await api.logout();
    await resetToGatewayLogin(false);
  };

  if (isPublicLandingRoute) {
    return (
      <>
        <PublicLandingPage
          authenticated={gatewayAuthenticated}
          roleLabel={gatewayRole}
          onGoLogin={() => navigateRoute('/login')}
          onGoPortal={() => navigateRoute(defaultRouteForRole(gatewayRole, landingOnly))}
          onGoAbout={() => navigateRoute('/about')}
        />
        {introSplashVisible && (
          <LoadingScreen
            title="HACKUTSAV'27"
            subtitle="NEXT ERA HACKATHON // INITIALIZING"
            fadingOut={introSplashFading}
            onSkip={dismissIntroSplash}
          />
        )}
      </>
    );
  }

  if (routePath === '/about') {
    return (
      <>
        <GlobalBackground />
        <EventDetailsPage
          onBackHome={() => navigateRoute('/')}
          onRegister={() =>
            navigateRoute(
              gatewayAuthenticated ? defaultRouteForRole(gatewayRole, landingOnly) : '/login'
            )
          }
        />
      </>
    );
  }

  if (isAdminRoute) {
    return (
      <>
        <GlobalBackground />
        <AdminPortal
          currentPath={routePath}
          onNavigateRoute={navigateRoute}
          onLogout={() => void resetToGatewayLogin(false)}
        />
      </>
    );
  }

  if (!gatewayChecked) {
    return (
      <LoadingScreen
        title="HACKUTSAV'27"
        subtitle="VERIFYING ACCESS SESSION..."
      />
    );
  }

  if (!gatewayAuthenticated) {
    const completeGatewayAuth = (res: Awaited<ReturnType<typeof api.gatewayLogin>>) => {
      const authed = Boolean(res.authenticated);
      const nextRole = res.role ?? res.account?.role ?? null;
      const isLanding = Boolean(res.landingOnly ?? res.account?.landingOnly);
      setGatewayAuthenticated(authed);
      setGatewayAccount(res.account ?? null);
      setGatewayRole(nextRole);
      setLandingOnly(isLanding);
      if (authed) {
        navigateRoute(res.redirectTo || defaultRouteForRole(nextRole, isLanding));
      }
    };

    return (
      <>
        <GlobalBackground />
        <GatewayAuthView
          onBackHome={() => navigateRoute('/')}
          onLogin={async (payload) => {
            const res = await api.gatewayLogin(payload);
            completeGatewayAuth(res);
          }}
          onSignup={async (payload) => {
            const res = await api.gatewaySignup(payload);
            completeGatewayAuth(res);
          }}
          onGoogleAuth={async (payload) => {
            const res = await api.gatewayGoogleAuth(payload);
            completeGatewayAuth(res);
          }}
        />
      </>
    );
  }

  if (landingOnly) {
    return (
      <>
        <GlobalBackground />
        <LandingPageView
          accountName={gatewayAccount?.name}
          accountEmail={gatewayAccount?.email}
          onLogout={() => resetToGatewayLogin(true)}
        />
      </>
    );
  }

  if (isVolunteerRoute) {
    return (
      <>
        <GlobalBackground />
        <VolunteerPortal
          currentPath={routePath}
          onNavigateRole={navigateRoute}
          onLogout={() => void resetToGatewayLogin(false)}
          onDemoted={() => void syncGatewaySession()}
        />
      </>
    );
  }

  if (!isParticipantLoginRoute && !isParticipantDashboardRoute) {
    return (
      <LoadingScreen
        title="ROUTING TO PORTAL"
        subtitle="REDIRECTING BASED ON ROLE..."
      />
    );
  }

  return (
    <>
      <GlobalBackground />

      {loading ? (
        <LoadingScreen
          title="COMMAND CENTER"
          subtitle="VERIFYING PARTICIPANT SESSION..."
        />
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
          onBackHome={() => void resetToGatewayLogin(true)}
          initialMode={gatewayRole === 'gateway' ? 'register' : 'login'}
          initialEmail={gatewayAccount?.email || ''}
          initialName={gatewayAccount?.name || ''}
          backLabel="← SIGN OUT TO PORTAL LOGIN"
        />
      ) : (
        <DashboardLayout
          participant={data.participant}
          announcements={data.announcements}
          countdownConfig={
            activeNav === 'payment'
              ? {
                  registrationOpenISO: data.eventConfig.registrationOpenISO,
                  registrationCloseISO: data.eventConfig.registrationCloseISO,
                }
              : undefined
          }
          pendingTeamRequests={data.team.pendingJoinRequests?.length ?? 0}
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
              currentParticipantId={data.participant.id}
              onCreateTeam={async (payload) => {
                const res = await api.createTeam(payload);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
                void loadParticipantDashboard(false);
              }}
              onJoinTeam={async (payload) => {
                const res = await api.joinTeam(payload);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
                void loadParticipantDashboard(false);
              }}
              onCancelJoinRequest={async () => {
                const res = await api.cancelJoinRequest();
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
                void loadParticipantDashboard(false);
              }}
              onApproveJoinRequest={async (requestId) => {
                const res = await api.approveJoinRequest(requestId);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
                void loadParticipantDashboard(false);
              }}
              onRejectJoinRequest={async (requestId) => {
                const res = await api.rejectJoinRequest(requestId);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
                void loadParticipantDashboard(false);
              }}
              onRemoveMember={async (memberId) => {
                const res = await api.removeTeamMember(memberId);
                setData((prev) => (prev ? { ...prev, team: res.team } : prev));
                void loadParticipantDashboard(false);
              }}
              onUpdateTeam={async (payload) => {
                const res = await api.updateTeam(payload);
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
            <TeamTicketView
              team={teamTickets?.team ?? data.team}
              passes={teamTickets?.passes ?? []}
              currentParticipantId={teamTickets?.currentParticipantId ?? data.participant.id}
              paymentStatus={teamTickets?.paymentStatus ?? data.payment.status}
              onRetryPaymentStatus={() => {
                void loadTeamTickets();
                void loadParticipantDashboard(false);
              }}
            />
          )}

          {activeNav === 'payment' && (
            <PaymentView
              payment={data.payment}
              participant={data.participant}
              team={data.team}
              ticket={data.ticket}
              eventConfig={data.eventConfig}
              onOpenTicket={() => setActiveNav('ticket')}
              onSubmitPayment={async (payload) => {
                const res = await api.submitPayment(payload);
                setData((prev) => (prev ? { ...prev, payment: res.payment } : prev));
              }}
              onPaymentVerified={(dashboard) => {
                if (dashboard) {
                  setData(dashboard);
                } else {
                  void loadParticipantDashboard(false);
                }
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

          {activeNav === 'about' && (
            <AboutView
              onBackToDashboard={() => setActiveNav('dashboard')}
              onGoRegister={() => setActiveNav('team')}
            />
          )}
        </DashboardLayout>
      )}
    </>
  );
};

export default App;
