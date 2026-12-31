import React, { useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import {
  IconAnnouncements,
  IconCalendar,
  IconClose,
  IconContact,
  IconDashboard,
  IconLogout,
  IconPayment,
  IconProfile,
  IconShield,
  IconTeam,
  IconTicket,
} from './HudIcons';

export interface SidebarNavItem {
  id: string;
  label: string;
  badge?: number;
  icon: (color: string) => React.ReactNode;
}

export interface DashboardSidebarProps {
  activeNav: string;
  unreadAnnouncements?: number;
  pendingTeamRequests?: number;
  navItems?: SidebarNavItem[];
  sectionTitle?: string;
  mobileOpen: boolean;
  onSelectNav: (nav: string) => void;
  onLogout: () => void;
  onCloseMobile: () => void;
}

export const DEFAULT_PARTICIPANT_NAV_ITEMS: SidebarNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: (c) => <IconDashboard color={c} /> },
  { id: 'team', label: 'My Team', icon: (c) => <IconTeam color={c} /> },
  { id: 'profile', label: 'My Profile', icon: (c) => <IconProfile color={c} /> },
  { id: 'ticket', label: 'My Ticket', icon: (c) => <IconTicket color={c} /> },
  { id: 'payment', label: 'Payment & Registration', icon: (c) => <IconPayment color={c} /> },
  { id: 'schedule', label: 'Event Schedule', icon: (c) => <IconCalendar color={c} /> },
  { id: 'announcements', label: 'Announcements', icon: (c) => <IconAnnouncements color={c} /> },
  { id: 'contact', label: 'Contact Organizers', icon: (c) => <IconContact color={c} /> },
  { id: 'about', label: 'About', icon: (c) => <IconShield color={c} /> },
];

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  activeNav,
  unreadAnnouncements = 0,
  pendingTeamRequests = 0,
  navItems = DEFAULT_PARTICIPANT_NAV_ITEMS,
  sectionTitle = 'SYSTEM MODULES',
  mobileOpen,
  onSelectNav,
  onLogout,
  onCloseMobile,
}) => {
  const { isLight } = useTheme();

  // Lock background page scroll while mobile slide-out drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
    };
  }, [mobileOpen]);
  const renderSidebarBody = (isDrawer: boolean) => (
    <nav
      aria-label="Participant navigation"
      className="hu-sidebar-nav"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '18px 14px',
        background: 'linear-gradient(180deg, rgba(16, 4, 7, 0.92) 0%, rgba(5, 5, 6, 0.96) 100%)',
        borderRight: '1px solid rgba(181, 18, 42, 0.36)',
        boxShadow: '8px 0 32px rgba(0, 0, 0, 0.65)',
      }}
    >
      {isDrawer && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
            paddingBottom: '12px',
            borderBottom: '1px solid rgba(181, 18, 42, 0.3)',
          }}
        >
          <span
            className="hu-metallic-text"
            style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.16em' }}
          >
            COMMAND RAIL
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation drawer"
            style={{
              background: 'rgba(181, 18, 42, 0.16)',
              border: '1px solid rgba(181, 18, 42, 0.45)',
              color: '#D8D2C5',
              width: '32px',
              height: '32px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <IconClose size={15} />
          </button>
        </div>
      )}

      <div
        style={{
          fontSize: '0.58rem',
          fontWeight: 600,
          letterSpacing: '0.2em',
          color: '#99969A',
          padding: '0 10px 10px',
        }}
      >
        {sectionTitle}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
        }}
      >
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          const iconColor = isActive
            ? isLight
              ? '#C8102E'
              : '#E11D38'
            : isLight
            ? '#5F585E'
            : '#99969A';
          const badgeCount =
            item.badge !== undefined
              ? item.badge
              : item.id === 'announcements'
              ? unreadAnnouncements
              : item.id === 'team'
              ? pendingTeamRequests
              : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onCloseMobile();
                onSelectNav(item.id);
              }}
              aria-current={isActive ? 'page' : undefined}
              className="hu-nav-item"
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                width: '100%',
                padding: '11px 12px',
                background: isActive
                  ? 'linear-gradient(90deg, rgba(181, 18, 42, 0.28) 0%, rgba(48, 0, 9, 0.35) 100%)'
                  : 'rgba(10, 6, 8, 0.4)',
                border: isActive
                  ? '1px solid rgba(225, 29, 56, 0.65)'
                  : '1px solid rgba(153, 150, 154, 0.14)',
                color: isActive ? '#F3EFE8' : '#99969A',
                fontSize: '0.7rem',
                fontWeight: isActive ? 700 : 500,
                letterSpacing: '0.11em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                textAlign: 'left',
                clipPath:
                  'polygon(0 5px, 5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%)',
                boxShadow: isActive ? '0 0 20px rgba(181, 18, 42, 0.25)' : 'none',
                transition: 'all 180ms ease',
              }}
            >
              {/* Active Indicator Bar */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="hu-nav-active-bar"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '4px',
                    bottom: '4px',
                    width: '3px',
                    background: '#E11D38',
                    boxShadow: '0 0 10px #E11D38',
                  }}
                />
              )}
              <span style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
                <span style={{ display: 'inline-flex', flexShrink: 0 }}>{item.icon(iconColor)}</span>
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.label}
                </span>
              </span>

              {badgeCount > 0 && (
                <span
                  className="hu-tabular hu-badge-accent"
                  style={{
                    fontSize: '0.58rem',
                    fontWeight: 700,
                    padding: '2px 6px',
                    background: '#B5122A',
                    color: '#F3EFE8',
                  }}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 10. Logout */}
      <div
        style={{
          paddingTop: '14px',
          borderTop: '1px solid rgba(var(--hu-accent-deep-rgb), 0.25)',
          marginTop: '12px',
        }}
      >
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onLogout();
          }}
          className="hu-nav-item hu-logout-btn"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '11px',
            width: '100%',
            padding: '11px 12px',
            background: 'rgba(48, 0, 9, 0.35)',
            border: '1px solid rgba(181, 18, 42, 0.42)',
            color: '#D8D2C5',
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            cursor: 'pointer',
            clipPath:
              'polygon(0 5px, 5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%)',
            transition: 'all 180ms ease',
          }}
        >
          <IconLogout color={isLight ? '#B5122A' : '#E11D38'} />
          <span>Logout</span>
        </button>
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop Persistent Rail */}
      <aside className="hu-desktop-sidebar">{renderSidebarBody(false)}</aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            display: 'flex',
          }}
        >
          <div
            onClick={onCloseMobile}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(5, 5, 6, 0.78)',
              backdropFilter: 'blur(4px)',
            }}
          />
          <div
            style={{
              position: 'relative',
              width: '272px',
              maxWidth: '84vw',
              height: '100%',
              zIndex: 1,
            }}
          >
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
};
