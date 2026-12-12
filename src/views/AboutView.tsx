import React from 'react';
import { MetallicButton } from '../components/MetallicButton';
import { EventDetailsPage } from './EventDetailsPage';

export interface AboutViewProps {
  onBackToDashboard?: () => void;
  onGoRegister?: () => void;
}

/**
 * Dashboard-embedded wrapper around the HACKUTSAV '27 Event Details / About page.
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
      <EventDetailsPage
        embedded
        onBackHome={onBackToDashboard}
        onRegister={onGoRegister ?? onBackToDashboard}
      />
    </div>
  );
};
