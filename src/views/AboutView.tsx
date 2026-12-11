import React from 'react';
import { HackUtsavLogo, IconShield } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';

export interface AboutViewProps {
  onBackToDashboard?: () => void;
}

/**
 * Placeholder About Page View.
 * Replace this file with the finalized About page from your team when ready.
 */
export const AboutView: React.FC<AboutViewProps> = ({ onBackToDashboard }) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="ABOUT HACKUTSAV '27"
        subtitle="EVENT OVERVIEW // PAGE SLOT READY"
        icon={<IconShield size={17} color="#E11D38" />}
        headerRight={
          onBackToDashboard ? (
            <MetallicButton size="sm" variant="secondary" onClick={onBackToDashboard}>
              ← BACK TO DASHBOARD
            </MetallicButton>
          ) : undefined
        }
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '14px',
            padding: '24px 12px',
          }}
        >
          <HackUtsavLogo size={52} />
          <div className="hu-metallic-text" style={{ fontSize: '1.25rem', fontWeight: 900, letterSpacing: '0.16em' }}>
            HACKUTSAV &apos;27
          </div>
          <p style={{ margin: 0, maxWidth: '580px', fontSize: '0.78rem', color: '#D8D2C5', lineHeight: 1.7 }}>
            This About page slot is wired into the Participant Dashboard and sidebar navigation.
            Replace <code style={{ color: '#FCA5A5' }}>src/views/AboutView.tsx</code> with the finalized
            About page component when ready.
          </p>
        </div>
      </MetallicCard>
    </div>
  );
};
