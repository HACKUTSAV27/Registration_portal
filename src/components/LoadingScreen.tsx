import React, { useEffect, useState } from 'react';
import { HackUtsavLogo } from './HudIcons';

export interface LoadingScreenProps {
  title?: string;
  subtitle?: string;
  fadingOut?: boolean;
  onSkip?: () => void;
}

/**
 * Full-screen branded loading & splash screen featuring the official HACKUTSAV'27
 * metallic gear/atom animation (/brand/loading-animation.mp4), orbiting HUD reticle,
 * progress scanline bar, and graceful static logo fallback.
 */
export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  title = "HACKUTSAV'27",
  subtitle = 'INITIALIZING PORTAL...',
  fadingOut = false,
  onSkip,
}) => {
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const showVideo = !videoFailed && !reducedMotion;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={subtitle}
      className={`hu-loader-overlay ${fadingOut ? 'is-fading' : ''}`}
      onClick={onSkip}
    >
      <div className="hu-loader-core">
        {/* Orbiting HUD Reticle + Official Video Emblem */}
        <div className="hu-loader-stage">
          <svg
            className="hu-loader-ring"
            viewBox="0 0 260 260"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="130"
              cy="130"
              r="124"
              stroke="rgba(var(--hu-accent-rgb), 0.35)"
              strokeWidth="1.2"
              strokeDasharray="14 10 4 10"
            />
            <circle
              cx="130"
              cy="130"
              r="116"
              stroke="rgba(var(--hu-accent-rgb), 0.65)"
              strokeWidth="2"
              strokeDasharray="48 160"
              strokeLinecap="round"
            />
          </svg>

          <div className="hu-loader-media-frame">
            {showVideo ? (
              <video
                className="hu-loader-video"
                src="/brand/loading-animation.mp4"
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                onError={() => setVideoFailed(true)}
              />
            ) : (
              <div className="hu-loader-fallback">
                <HackUtsavLogo size={132} />
              </div>
            )}
          </div>
        </div>

        {/* Brand Identity & Live Progress Scanline */}
        <div className="hu-loader-meta">
          <div className="hu-metallic-text hu-loader-title">{title}</div>
          <div className="hu-loader-subtitle">{subtitle}</div>

          <div className="hu-loader-bar" aria-hidden="true">
            <span className="hu-loader-bar-fill" />
          </div>

          {onSkip && (
            <button
              type="button"
              className="hu-loader-skip"
              onClick={(e) => {
                e.stopPropagation();
                onSkip();
              }}
            >
              SKIP INTRO →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
