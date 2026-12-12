import React from 'react';
import { MetallicButton } from '../components/MetallicButton';
import { AboutPage } from './AboutPage';

export interface AboutViewProps {
  onBackToDashboard?: () => void;
  onGoRegister?: () => void;
}

/**
 * Dashboard-embedded wrapper around the team's AboutPage component.
 */
export const AboutView: React.FC<AboutViewProps> = ({
  onBackToDashboard,
  onGoRegister,
}) => {
  return (
    <div className="hu-about--embedded">
      {onBackToDashboard && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '6px' }}>
          <MetallicButton size="sm" variant="secondary" onClick={onBackToDashboard}>
            ← BACK TO DASHBOARD
          </MetallicButton>
        </div>
      )}
      <AboutPage
        onBackHome={onBackToDashboard ?? (() => {})}
        onRegister={onGoRegister ?? onBackToDashboard ?? (() => {})}
      />
    </div>
  );
};
