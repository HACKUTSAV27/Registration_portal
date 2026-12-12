import React from 'react';
import { HackUtsavLogo, IconShield, IconTeam } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';

export interface EntryPortalPageProps {
  onSelectCrew: () => void;
  onSelectParticipant: () => void;
}

/**
 * Unified Access-Selection Page for HACKUTSAV '27.
 * Displays ONLY the two public access pathways: CREW and PARTICIPANT.
 * Administrator access remains isolated on /admin/login.
 */
export const EntryPortalPage: React.FC<EntryPortalPageProps> = ({
  onSelectCrew,
  onSelectParticipant,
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
      <div style={{ width: 'min(100%, 920px)', display: 'flex', flexDirection: 'column', gap: '28px' }}>
        {/* Central Brand Header */}
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <div style={{ filter: 'drop-shadow(0 0 18px rgba(var(--hu-accent-rgb), 0.5))' }}>
            <HackUtsavLogo size={58} />
          </div>
          <div
            style={{
              fontSize: '0.66rem',
              fontWeight: 700,
              letterSpacing: '0.26em',
              color: 'var(--hu-crimson-bright)',
            }}
          >
            SELECT AUTHORIZED ACCESS PORTAL
          </div>
          <h1
            className="hu-metallic-text"
            style={{
              margin: 0,
              fontSize: 'clamp(1.75rem, 3.8vw, 2.75rem)',
              fontWeight: 900,
              letterSpacing: '0.18em',
            }}
          >
            HACKUTSAV &apos;27
          </h1>
          <div style={{ fontSize: '0.72rem', color: '#99969A', letterSpacing: '0.14em' }}>
            19 FEBRUARY 2027 · 24 HRS - 50,000/-
          </div>
        </div>

        {/* Two Prominent Access Pathways: 1. CREW  2. PARTICIPANT */}
        <div className="hu-two-col" style={{ gap: '22px' }}>
          {/* 1. CREW */}
          <MetallicCard
            featured
            interactive
            style={{
              padding: '26px 24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '18px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '44px',
                    height: '44px',
                    background: 'rgba(var(--hu-accent-deep-rgb), 0.2)',
                    border: '1px solid rgba(var(--hu-accent-rgb), 0.6)',
                  }}
                >
                  <IconShield size={22} color="var(--hu-crimson-bright)" />
                </span>
                <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.18em', color: 'var(--hu-crimson-bright)' }}>
                  AUTHORIZED VOLUNTEERS
                </span>
              </div>

              <h2
                className="hu-metallic-text"
                style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, letterSpacing: '0.16em' }}
              >
                1. CREW
              </h2>

              <p style={{ margin: 0, fontSize: '0.76rem', color: 'rgba(216,210,197,0.82)', lineHeight: 1.6 }}>
                Enter the <strong>HACKCREW</strong> Volunteer Command Center. Sign in with your registered
                crew email and password to view live event schedules, duty zones, and the shared hackathon timer.
              </p>
            </div>

            <MetallicButton variant="secondary" onClick={onSelectCrew} style={{ width: '100%' }}>
              ENTER AS CREW →
            </MetallicButton>
          </MetallicCard>

          {/* 2. PARTICIPANT */}
          <MetallicCard
            featured
            interactive
            style={{
              padding: '26px 24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '18px',
              background:
                'linear-gradient(155deg, rgba(var(--hu-panel-tint-rgb), 0.56) 0%, rgba(10, 5, 7, 0.92) 70%, rgba(5, 5, 6, 0.96) 100%)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '44px',
                    height: '44px',
                    background: 'rgba(var(--hu-accent-rgb), 0.22)',
                    border: '1px solid rgba(216, 210, 197, 0.45)',
                  }}
                >
                  <IconTeam size={22} color="#D8D2C5" />
                </span>
                <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.18em', color: '#D8D2C5' }}>
                  COMPETITORS &amp; SQUADS
                </span>
              </div>

              <h2
                className="hu-metallic-text"
                style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, letterSpacing: '0.16em' }}
              >
                2. PARTICIPANT
              </h2>

              <p style={{ margin: 0, fontSize: '0.76rem', color: 'rgba(216,210,197,0.82)', lineHeight: 1.6 }}>
                Register a new HackUtsav &apos;27 participant account or sign in to manage your squad,
                QR gate ticket, payment verification, schedule, and team profile.
              </p>
            </div>

            <MetallicButton onClick={onSelectParticipant} style={{ width: '100%' }}>
              ENTER AS PARTICIPANT →
            </MetallicButton>
          </MetallicCard>
        </div>
      </div>
    </div>
  );
};
