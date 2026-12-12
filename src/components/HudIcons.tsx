import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
  color?: string;
}

export const HackUtsavLogo: React.FC<IconProps> = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="huLogoCrimson" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--hu-crimson-bright, #E11D38)" />
        <stop offset="55%" stopColor="var(--hu-crimson, #B5122A)" />
        <stop offset="100%" stopColor="var(--hu-burgundy, #300009)" />
      </linearGradient>
      <linearGradient id="huLogoSilver" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--hu-silver-highlight, #F3EFE8)" />
        <stop offset="100%" stopColor="var(--hu-muted-silver, #99969A)" />
      </linearGradient>
    </defs>
    <polygon
      points="20,2 35,10 38,20 35,30 20,38 5,30 2,20 5,10"
      fill="var(--hu-burgundy-soft, rgba(48,0,9,0.7))"
      stroke="url(#huLogoCrimson)"
      strokeWidth="2"
    />
    <polygon
      points="20,7 31,13 31,27 20,33 9,27 9,13"
      fill="none"
      stroke="rgba(216,210,197,0.34)"
      strokeWidth="1"
    />
    <path
      d="M14 13V27M26 13V27M14 20H26"
      stroke="url(#huLogoSilver)"
      strokeWidth="2.4"
      strokeLinecap="square"
    />
    <circle cx="20" cy="20" r="2.2" fill="var(--hu-crimson-bright, #E11D38)" />
  </svg>
);

export const IconDashboard: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="3,3 11,3 11,11 3,11" stroke={color} strokeWidth="1.7" />
    <polygon points="13,3 21,3 21,8 13,8" stroke={color} strokeWidth="1.7" />
    <polygon points="13,10 21,10 21,21 13,21" stroke={color} strokeWidth="1.7" />
    <polygon points="3,13 11,13 11,21 3,21" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconTeam: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="9,4 13,4 14,7 13,11 9,11 8,7" stroke={color} strokeWidth="1.7" />
    <path d="M4 20V16.5L7 14H15L18 16.5V20" stroke={color} strokeWidth="1.7" />
    <path d="M17 6.5L20 7.5V11L17.5 12" stroke={color} strokeWidth="1.5" />
    <path d="M19 14.5L21.5 16V20" stroke={color} strokeWidth="1.5" />
  </svg>
);

export const IconProfile: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="12,3 16,5 16,10 12,12 8,10 8,5" stroke={color} strokeWidth="1.7" />
    <path d="M4.5 21V17L8.5 14.5H15.5L19.5 17V21" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconTicket: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M3 7H21V10.5C19.6 10.5 19.6 13.5 21 13.5V17H3V13.5C4.4 13.5 4.4 10.5 3 10.5V7Z"
      stroke={color}
      strokeWidth="1.7"
    />
    <line x1="9" y1="8" x2="9" y2="16" stroke={color} strokeWidth="1.4" strokeDasharray="2 2" />
    <rect x="12.5" y="10" width="5" height="4" stroke={color} strokeWidth="1.4" />
  </svg>
);

export const IconPayment: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="2,6 20,6 22,8 22,18 4,18 2,16" stroke={color} strokeWidth="1.7" />
    <line x1="2" y1="10.5" x2="22" y2="10.5" stroke={color} strokeWidth="1.7" />
    <line x1="6" y1="14.5" x2="11" y2="14.5" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconCalendar: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="3,5 21,5 21,21 3,21" stroke={color} strokeWidth="1.7" />
    <line x1="3" y1="10" x2="21" y2="10" stroke={color} strokeWidth="1.7" />
    <line x1="8" y1="2.5" x2="8" y2="6.5" stroke={color} strokeWidth="1.7" />
    <line x1="16" y1="2.5" x2="16" y2="6.5" stroke={color} strokeWidth="1.7" />
    <rect x="7" y="13" width="3.5" height="3.5" fill={color} />
  </svg>
);

export const IconFood: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M6 3V11M9 3V11M6 7H9M7.5 11V21" stroke={color} strokeWidth="1.7" />
    <path d="M15 3C17.5 3 19 5.2 19 8.2C19 10.5 17.8 12 16 12.5V21" stroke={color} strokeWidth="1.7" />
    <line x1="15" y1="3" x2="15" y2="12.5" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconAnnouncements: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="4,9 10,9 19,4 19,20 10,15 4,15" stroke={color} strokeWidth="1.7" />
    <path d="M7 15L8.5 20.5H11L10 15" stroke={color} strokeWidth="1.5" />
  </svg>
);

export const IconContact: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="3,4 21,4 21,16 9,16 4,20 4,16 3,16" stroke={color} strokeWidth="1.7" />
    <line x1="7.5" y1="9" x2="16.5" y2="9" stroke={color} strokeWidth="1.6" />
    <line x1="7.5" y1="12" x2="13" y2="12" stroke={color} strokeWidth="1.6" />
  </svg>
);

export const IconLogout: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M14 4H5V20H14" stroke={color} strokeWidth="1.7" />
    <path d="M10 12H21M17.5 8.5L21 12L17.5 15.5" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconLightning: React.FC<IconProps> = ({ size = 20, color = '#E11D38' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon
      points="13,2 4,13 11,13 9,22 20,10 13,10"
      fill="rgba(225, 29, 56, 0.22)"
      stroke={color}
      strokeWidth="1.8"
      strokeLinejoin="miter"
    />
  </svg>
);

export const IconBell: React.FC<IconProps> = ({ size = 19, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M6 16V10C6 6.7 8.7 4 12 4C15.3 4 18 6.7 18 10V16L20 18H4L6 16Z" stroke={color} strokeWidth="1.7" />
    <path d="M10 19C10.4 20.2 11.1 20.8 12 20.8C12.9 20.8 13.6 20.2 14 19" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconMenu: React.FC<IconProps> = ({ size = 20, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <line x1="3" y1="6" x2="21" y2="6" stroke={color} strokeWidth="1.8" />
    <line x1="3" y1="12" x2="17" y2="12" stroke={color} strokeWidth="1.8" />
    <line x1="3" y1="18" x2="21" y2="18" stroke={color} strokeWidth="1.8" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <line x1="5" y1="5" x2="19" y2="19" stroke={color} strokeWidth="1.8" />
    <line x1="19" y1="5" x2="5" y2="19" stroke={color} strokeWidth="1.8" />
  </svg>
);

export const IconTimer: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="13" r="8" stroke={color} strokeWidth="1.7" />
    <line x1="9" y1="2.5" x2="15" y2="2.5" stroke={color} strokeWidth="1.7" />
    <line x1="12" y1="2.5" x2="12" y2="5" stroke={color} strokeWidth="1.7" />
    <path d="M12 9V13L15 15" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconUsers: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="9" cy="8" r="3.2" stroke={color} strokeWidth="1.7" />
    <path d="M3 20V16.5L6.5 14H11.5L15 16.5V20" stroke={color} strokeWidth="1.7" />
    <circle cx="16.5" cy="9" r="2.5" stroke={color} strokeWidth="1.5" />
    <path d="M16.5 14.2H19L21 16V20" stroke={color} strokeWidth="1.5" />
  </svg>
);

export const IconShield: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="12,2.5 20,6 20,12.5 12,21.5 4,12.5 4,6" stroke={color} strokeWidth="1.7" />
    <path d="M9.5 12L11.2 13.8L15 9.8" stroke={color} strokeWidth="1.7" />
  </svg>
);

export const IconRequests: React.FC<IconProps> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="4,3 17,3 20,6 20,21 4,21" stroke={color} strokeWidth="1.7" />
    <line x1="8" y1="9" x2="16" y2="9" stroke={color} strokeWidth="1.6" />
    <line x1="8" y1="13" x2="16" y2="13" stroke={color} strokeWidth="1.6" />
    <line x1="8" y1="17" x2="12" y2="17" stroke={color} strokeWidth="1.6" />
  </svg>
);
