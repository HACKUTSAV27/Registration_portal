import React, { useState } from 'react';
import type { Announcement, Participant } from '../types/dashboard';
import { DashboardHeader } from './DashboardHeader';
import {
  DashboardSidebar,
  DEFAULT_PARTICIPANT_NAV_ITEMS,
  type SidebarNavItem,
} from './DashboardSidebar';
import { IconMenu } from './HudIcons';
import { NotificationPanel } from './NotificationPanel';
import { scrollPageToTop } from '../utils/scroll';

export interface DashboardLayoutProps<T extends string = string> {
  participant?: Participant;
  brandTitle?: string;
  brandSubtitle?: string;
  userName?: string;
  userRole?: string;
  userAvatarUrl?: string;
  announcements?: Announcement[];
  pendingTeamRequests?: number;
  navItems?: SidebarNavItem[];
  sectionTitle?: string;
  showNotifications?: boolean;
  countdownConfig?: {
    registrationOpenISO: string;
    registrationCloseISO: string;
  };
  activeNav: T;
  onSelectNav: (nav: T) => void;
  onMarkAnnouncementRead?: (id: string) => void;
  onMarkAllAnnouncementsRead?: () => void;
  onGoProfile?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export function DashboardLayout<T extends string = string>({
  participant,
  brandTitle,
  brandSubtitle,
  userName,
  userRole,
  userAvatarUrl,
  announcements = [],
  pendingTeamRequests = 0,
  navItems,
  sectionTitle,
  showNotifications = true,
  countdownConfig,
  activeNav,
  onSelectNav,
  onMarkAnnouncementRead,
  onMarkAllAnnouncementsRead,
  onGoProfile,
  onLogout,
  children,
}: DashboardLayoutProps<T>) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = announcements.filter((a) => !a.read).length;

  const handleSelectNav = (next: T) => {
    const wasMobileDrawerOpen = mobileMenuOpen;
    setMobileMenuOpen(false);
    onSelectNav(next);
    if (wasMobileDrawerOpen) {
      // Wait for drawer unmount & body overflow unlock before resetting viewport scroll
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => scrollPageToTop('auto'));
      });
    } else {
      scrollPageToTop('auto');
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1,
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <DashboardHeader
        participant={participant}
        brandTitle={brandTitle}
        brandSubtitle={brandSubtitle}
        userName={userName}
        userRole={userRole}
        userAvatarUrl={userAvatarUrl}
        showNotifications={showNotifications}
        countdownConfig={countdownConfig}
        unreadCount={unreadCount}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        onToggleNotifications={() => setNotifOpen((v) => !v)}
        onGoProfile={() => (onGoProfile ? onGoProfile() : onSelectNav('profile' as T))}
      />

      {showNotifications && (
        <NotificationPanel
          open={notifOpen}
          announcements={announcements}
          onClose={() => setNotifOpen(false)}
          onMarkRead={(id) => onMarkAnnouncementRead?.(id)}
          onMarkAllRead={() => onMarkAllAnnouncementsRead?.()}
          onViewAll={() => onSelectNav('announcements' as T)}
        />
      )}

      <div className="hu-shell-body">
        <DashboardSidebar
          activeNav={activeNav}
          unreadAnnouncements={unreadCount}
          pendingTeamRequests={pendingTeamRequests}
          navItems={navItems}
          sectionTitle={sectionTitle}
          mobileOpen={mobileMenuOpen}
          onSelectNav={(nav) => handleSelectNav(nav as T)}
          onLogout={onLogout}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="hu-main-workspace">
          <div style={{ maxWidth: '1460px', margin: '0 auto', width: '100%' }}>{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Quick Navigation Bar (phones <= 767px) */}
      <nav className="hu-mobile-bottom-nav" aria-label="Quick navigation">
        {(navItems ?? DEFAULT_PARTICIPANT_NAV_ITEMS).slice(0, 4).map((item) => {
          const isActive = activeNav === item.id;
          const badge =
            item.badge !== undefined
              ? item.badge
              : item.id === 'announcements'
              ? unreadCount
              : item.id === 'team'
              ? pendingTeamRequests
              : 0;
          return (
            <button
              key={item.id}
              type="button"
              className={`hu-mobile-bottom-nav__btn ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleSelectNav(item.id as T)}
            >
              <span className="hu-mobile-bottom-nav__icon">
                {item.icon(isActive ? 'var(--hu-crimson-bright)' : 'currentColor')}
                {badge > 0 && <span className="hu-mobile-bottom-nav__badge">{badge}</span>}
              </span>
              <span className="hu-mobile-bottom-nav__label">
                {item.label.split(' ')[0]}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className="hu-mobile-bottom-nav__btn"
          aria-label="Open full navigation menu"
          onClick={() => setMobileMenuOpen(true)}
        >
          <span className="hu-mobile-bottom-nav__icon">
            <IconMenu size={18} />
          </span>
          <span className="hu-mobile-bottom-nav__label">More</span>
        </button>
      </nav>
    </div>
  );
}
