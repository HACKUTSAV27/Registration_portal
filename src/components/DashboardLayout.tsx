import React, { useState } from 'react';
import type { Announcement, Participant } from '../types/dashboard';
import { DashboardHeader } from './DashboardHeader';
import { DashboardSidebar, type SidebarNavItem } from './DashboardSidebar';
import { NotificationPanel } from './NotificationPanel';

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
          onSelectNav={(nav) => onSelectNav(nav as T)}
          onLogout={onLogout}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="hu-main-workspace">
          <div style={{ maxWidth: '1460px', margin: '0 auto', width: '100%' }}>{children}</div>
        </main>
      </div>
    </div>
  );
}
