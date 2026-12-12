import React from 'react';
import { HackUtsavLogo, IconShield } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

export interface LandingPageViewProps {
  accountName?: string;
  accountEmail?: string;
  onLogout: () => Promise<void>;
}

/**
 * Dedicated HackUtsav '27 Landing Page View.
 * Rendered exclusively when a volunteer has been demoted or is awaiting
 * administrator promotion — operational crew, participant, and admin
 * views remain inaccessible. Plug the full event landing page content here.
 */
export const LandingPageView: React.FC<LandingPageViewProps> = ({
  accountName,
  accountEmail,
  onLogout,
}) => {
  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1,
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '28px 18px',
      }}
    >
      <div style={{ width: 'min(100%, 840px)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* Top Minimal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <HackUtsavLogo size={38} />
            <div>
              <div className="hu-metallic-text" style={{ fontSize: '1rem', fontWeight: 900, letterSpacing: '0.16em' }}>
                HACKUTSAV &apos;27
              </div>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
                OFFICIAL EVENT LANDING VIEW
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ThemeToggleButton compact />
            <MetallicButton size="sm" variant="ghost" onClick={() => void onLogout()}>
              SIGN OUT
            </MetallicButton>
          </div>
        </div>

        {/* Hero Landing Card */}
        <MetallicCard featured style={{ padding: '32px 26px', textAlign: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
            <div style={{ filter: 'drop-shadow(0 0 18px rgba(var(--hu-accent-rgb), 0.45))' }}>
              <HackUtsavLogo size={58} />
            </div>

            <StatusIndicator label="PUBLIC LANDING VIEW // NO CREW PORTAL ACCESS" tone="pending" />

            <h1
              className="hu-metallic-text"
              style={{
                margin: 0,
                fontSize: 'clamp(1.7rem, 3.6vw, 2.55rem)',
                fontWeight: 900,
                letterSpacing: '0.16em',
              }}
            >
              HACKUTSAV &apos;27
            </h1>

            <p
              style={{
                margin: 0,
                maxWidth: '600px',
                fontSize: '0.82rem',
                color: '#D8D2C5',
                lineHeight: 1.7,
              }}
            >
              24 Hours of Autonomous Software Engineering, Rapid Prototyping, and Hardware Innovation
              — 19 February 2027 · Prize Pool ₹50,000/-.
            </p>

            <div
              style={{
                width: '100%',
                maxWidth: '580px',
                marginTop: '6px',
                padding: '14px 16px',
                background: 'rgba(var(--hu-accent-deep-rgb), 0.08)',
                border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.34)',
                fontSize: '0.7rem',
                color: '#99969A',
                lineHeight: 1.6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#FCA5A5', fontWeight: 700, letterSpacing: '0.1em', marginBottom: '4px' }}>
                <IconShield size={14} color="var(--hu-crimson-bright)" />
                VOLUNTEER ACCESS RESTRICTED TO LANDING PAGE
              </div>
              <div>
                Signed in as <strong style={{ color: '#D8D2C5' }}>{accountName || accountEmail || 'Guest'}</strong>
                {accountEmail ? ` (${accountEmail})` : ''}. Volunteer command privileges are currently
                paused or awaiting promotion by the Administrator.
              </div>
            </div>
          </div>
        </MetallicCard>

        {/* Event Snapshot Highlights */}
        <div className="hu-three-col" style={{ gap: '14px' }}>
          <MetallicCard>
            <div style={{ fontSize: '0.58rem', color: 'var(--hu-crimson-bright)', fontWeight: 700, letterSpacing: '0.16em' }}>
              SCHEDULE
            </div>
            <div className="hu-metallic-text" style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '6px' }}>
              19–20 FEB 2027
            </div>
            <div style={{ fontSize: '0.68rem', color: '#99969A', marginTop: '4px' }}>
              24-Hour Non-Stop Flagship Sprint
            </div>
          </MetallicCard>

          <MetallicCard>
            <div style={{ fontSize: '0.58rem', color: 'var(--hu-crimson-bright)', fontWeight: 700, letterSpacing: '0.16em' }}>
              ARENA
            </div>
            <div className="hu-metallic-text" style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '6px' }}>
              MAIN CAMPUS
            </div>
            <div style={{ fontSize: '0.68rem', color: '#99969A', marginTop: '4px' }}>
              Main Innovation Arena &amp; Mentorship Bays
            </div>
          </MetallicCard>

          <MetallicCard>
            <div style={{ fontSize: '0.58rem', color: 'var(--hu-crimson-bright)', fontWeight: 700, letterSpacing: '0.16em' }}>
              PRIZE POOL
            </div>
            <div className="hu-metallic-text" style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '6px' }}>
              ₹50,000/-
            </div>
            <div style={{ fontSize: '0.68rem', color: '#99969A', marginTop: '4px' }}>
              Multiple Innovation Tracks &amp; Awards
            </div>
          </MetallicCard>
        </div>
      </div>
    </div>
  );
};
