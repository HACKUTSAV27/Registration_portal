import React from 'react';
import { useTheme } from '../context/ThemeContext';

export interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  compact = false,
  className = '',
  style,
}) => {
  const { isLight, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`hu-theme-toggle ${isLight ? 'is-light' : 'is-dark'} ${compact ? 'is-compact' : ''} ${className}`.trim()}
      aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      title={isLight ? 'Switch to Dark Mode (Obsidian)' : 'Switch to Light Mode (Slate HUD)'}
      style={style}
    >
      <span className="hu-theme-toggle__track" aria-hidden="true">
        <span className="hu-theme-toggle__icon">
          {isLight ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.9" />
              <path
                d="M12 2.5V5M12 19V21.5M4.9 4.9L6.7 6.7M17.3 17.3L19.1 19.1M2.5 12H5M19 12H21.5M4.9 19.1L6.7 17.3M17.3 6.7L19.1 4.9"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11Z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
      </span>
      <span className="hu-theme-toggle__label">{isLight ? 'LIGHT' : 'DARK'}</span>
    </button>
  );
};
