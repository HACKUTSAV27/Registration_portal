import React from 'react';
import type { FoodItem, Participant } from '../types/dashboard';
import { IconFood } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';

export interface FoodScheduleViewProps {
  foodSchedule: FoodItem[];
  participant: Participant;
  onToggleConfirm: (id: string) => Promise<void>;
}

export const FoodScheduleView: React.FC<FoodScheduleViewProps> = ({
  foodSchedule,
  participant,
  onToggleConfirm,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="FOOD & REFUEL SCHEDULE"
        subtitle={`ACTIVE DIETARY PROFILE: ${participant.dietaryPreference.toUpperCase()} // PASS ID: ${participant.id}`}
        icon={<IconFood size={17} color="#E11D38" />}
        headerRight={<StatusIndicator label="MEAL PASS ACTIVE" tone="confirmed" />}
      >
        <div className="hu-three-col">
          {foodSchedule.map((slot) => (
            <MetallicCard
              key={slot.id}
              interactive
              title={slot.mealType}
              subtitle={`${slot.day}`}
              headerRight={
                <StatusIndicator
                  compact
                  label={slot.preferenceConfirmed ? 'RESERVED' : 'OPTED OUT'}
                  tone={slot.preferenceConfirmed ? 'confirmed' : 'pending'}
                />
              }
              style={{ padding: '16px' }}
            >
              <div className="hu-tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#E11D38' }}>
                {slot.time}
              </div>
              <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '4px', marginBottom: '12px' }}>
                {slot.venue}
              </div>

              <ul
                style={{
                  margin: '0 0 14px',
                  paddingLeft: '16px',
                  fontSize: '0.7rem',
                  color: '#D8D2C5',
                  lineHeight: 1.65,
                }}
              >
                {slot.menu.map((dish) => (
                  <li key={dish}>{dish}</li>
                ))}
              </ul>

              <MetallicButton
                size="sm"
                variant={slot.preferenceConfirmed ? 'secondary' : 'primary'}
                style={{ width: '100%' }}
                onClick={() => onToggleConfirm(slot.id)}
              >
                {slot.preferenceConfirmed ? 'OPT OUT OF SLOT' : 'CONFIRM MEAL SLOT'}
              </MetallicButton>
            </MetallicCard>
          ))}
        </div>
      </MetallicCard>
    </div>
  );
};
