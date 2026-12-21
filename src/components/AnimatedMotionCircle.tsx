import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { SharedEventTimer } from '../types/dashboard';
import { computeLiveEventTimerDisplay, computeRegistrationCountdown } from '../utils/countdown';
import { HackUtsavLogo } from './HudIcons';

export interface AnimatedMotionCircleProps {
  mode?: 'registration' | 'eventTimer';
  registrationOpenISO?: string;
  registrationCloseISO?: string;
  eventTimer?: SharedEventTimer;
  clockSkewMs?: number;
  headingText?: string;
}

interface RingConfig {
  id: string;
  speedDegPerSec: number; // Strictly > 0: clockwise ONLY
  initialAngle: number;
}

const RINGS: RingConfig[] = [
  { id: 'ring-outer-perimeter', speedDegPerSec: 24, initialAngle: 8 },
  { id: 'ring-armor-plates', speedDegPerSec: 46, initialAngle: 52 },
  { id: 'ring-metallic-reflect', speedDegPerSec: 62, initialAngle: 120 },
  { id: 'ring-vernier-ticks', speedDegPerSec: 17, initialAngle: 165 },
  { id: 'ring-energy-segments', speedDegPerSec: 74, initialAngle: 230 },
  { id: 'ring-inner-bezel', speedDegPerSec: 34, initialAngle: 305 },
  { id: 'ring-micro-particles', speedDegPerSec: 54, initialAngle: 40 },
];

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * AnimatedMotionCircle
 * Signature futuristic HUD circular mechanism embedded directly in the live background.
 * - No solid card or opaque box; background waves & particles flow around and through.
 * - Spacious central safe zone with transparent black slit-glass text backing.
 * - Strictly clockwise rotation on all 7 concentric layers with mouse-proximity modulation.
 * - Real-time circular registration-period progress arc + subtle second-tick visual feedback.
 */
export const AnimatedMotionCircle: React.FC<AnimatedMotionCircleProps> = ({
  mode = 'registration',
  registrationOpenISO = '2027-01-01T00:00:00+05:30',
  registrationCloseISO = '2027-02-14T23:59:59+05:30',
  eventTimer,
  clockSkewMs = 0,
  headingText = "HACKUTSAV'27",
}) => {
  const { isLight } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ringRefs = useRef<Array<SVGGElement | null>>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [hoverGlow, setHoverGlow] = useState<boolean>(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const regSnapshot = useMemo(
    () => computeRegistrationCountdown(nowMs, registrationOpenISO, registrationCloseISO),
    [nowMs, registrationOpenISO, registrationCloseISO]
  );

  const eventSnapshot = useMemo(() => {
    if (!eventTimer) return null;
    return computeLiveEventTimerDisplay(eventTimer, nowMs, clockSkewMs);
  }, [eventTimer, nowMs, clockSkewMs]);

  const activeDisplay =
    mode === 'eventTimer' && eventSnapshot
      ? {
          headline: eventSnapshot.headline,
          sublabel: eventSnapshot.sublabel,
          days: eventSnapshot.days,
          hours: eventSnapshot.hours,
          minutes: eventSnapshot.minutes,
          seconds: eventSnapshot.seconds,
          progressRatio: eventSnapshot.progressRatio,
          isClosed: eventSnapshot.status === 'completed',
          closedText: 'EVENT COMPLETED',
        }
      : {
          headline: regSnapshot.headline,
          sublabel: regSnapshot.sublabel,
          days: regSnapshot.days,
          hours: regSnapshot.hours,
          minutes: regSnapshot.minutes,
          seconds: regSnapshot.seconds,
          progressRatio: regSnapshot.progressRatio,
          isClosed: regSnapshot.isClosed,
          closedText: 'REGISTRATION CLOSED',
        };

  // Clockwise-only RAF animation loop with smooth mouse-proximity speed control
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchPrimary = window.matchMedia('(pointer: coarse)').matches;

    const angles = RINGS.map((r) => r.initialAngle);
    let targetFactor = isTouchPrimary ? 0.85 : 1.0;
    let currentFactor = targetFactor;
    let lastTime = performance.now();
    let rafId = 0;

    const updateTargetFromPoint = (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      const radius = Math.max(rect.width, rect.height) * 0.5;
      const influenceRadius = Math.max(radius * 2.5, 400);
      const innerZone = radius * 0.36;

      // 0.0 (full stop) at center -> smoothly accelerates up to 1.0 when far away (clockwise ONLY)
      targetFactor = smoothstep(innerZone, influenceRadius, dist);
      setHoverGlow(dist <= radius * 1.05);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      updateTargetFromPoint(e.clientX, e.clientY);
    };

    const handlePointerLeaveWindow = () => {
      targetFactor = 1.0;
      setHoverGlow(false);
    };

    const handleTouchStart = () => {
      targetFactor = 0;
      setHoverGlow(true);
    };

    const handleTouchEnd = () => {
      targetFactor = 0.85;
      setHoverGlow(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeaveWindow, { passive: true });
    const containerEl = containerRef.current;
    containerEl?.addEventListener('touchstart', handleTouchStart, { passive: true });
    containerEl?.addEventListener('touchend', handleTouchEnd, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!document.hidden) {
        const smoothing = 1 - Math.exp(-dt * 4.5);
        currentFactor += (targetFactor - currentFactor) * smoothing;
        if (targetFactor === 0 && currentFactor < 0.0015) {
          currentFactor = 0;
        }

        const baseScale = prefersReducedMotion ? 0.25 : 1.0;
        const effectiveFactor = Math.max(0, currentFactor) * baseScale;

        for (let i = 0; i < RINGS.length; i++) {
          // Strictly positive addition => clockwise rotation ONLY
          angles[i] = (angles[i] + RINGS[i].speedDegPerSec * effectiveFactor * dt) % 360;
          const groupEl = ringRefs.current[i];
          if (groupEl) {
            groupEl.style.transform = `rotate(${angles[i].toFixed(3)}deg)`;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeaveWindow);
      containerEl?.removeEventListener('touchstart', handleTouchStart);
      containerEl?.removeEventListener('touchend', handleTouchEnd);
    };
  }, []);

  // Precompute outer degree ticks (48 divisions) and inner vernier ticks (120 divisions)
  const outerTicks = useMemo(() => {
    return Array.from({ length: 48 }, (_, i) => {
      const rad = (i * 7.5 * Math.PI) / 180;
      const isCardinal = i % 12 === 0;
      const isMajor = i % 4 === 0;
      const r1 = isCardinal ? 228 : isMajor ? 233 : 237;
      const r2 = 243;
      return {
        x1: 250 + Math.cos(rad) * r1,
        y1: 250 + Math.sin(rad) * r1,
        x2: 250 + Math.cos(rad) * r2,
        y2: 250 + Math.sin(rad) * r2,
        isCardinal,
        isMajor,
      };
    });
  }, []);

  const vernierTicks = useMemo(() => {
    return Array.from({ length: 120 }, (_, i) => {
      const rad = (i * 3 * Math.PI) / 180;
      const isMajor = i % 10 === 0;
      const isMid = i % 5 === 0;
      const r1 = isMajor ? 186 : isMid ? 189 : 191;
      const r2 = 195;
      return {
        x1: 250 + Math.cos(rad) * r1,
        y1: 250 + Math.sin(rad) * r1,
        x2: 250 + Math.cos(rad) * r2,
        y2: 250 + Math.sin(rad) * r2,
        isMajor,
      };
    });
  }, []);

  // Circular Progress Arc (r = 204)
  const progressRadius = 204;
  const progressCircumference = 2 * Math.PI * progressRadius;
  const progressArcLength = progressCircumference * activeDisplay.progressRatio;
  const progressTipAngleRad = (activeDisplay.progressRatio * 360 - 90) * (Math.PI / 180);
  const progressTipX = 250 + Math.cos(progressTipAngleRad) * progressRadius;
  const progressTipY = 250 + Math.sin(progressTipAngleRad) * progressRadius;

  // Fine Second-Pulse Feedback Arc (r = 172, reflects real-time seconds 0..59)
  const secValue = Number(activeDisplay.seconds) || 0;
  const secRadius = 172;
  const secCircumference = 2 * Math.PI * secRadius;
  const secRatio = activeDisplay.isClosed ? 1 : (secValue % 60) / 60;
  const secArcLength = secCircumference * Math.max(0.02, secRatio);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={`${headingText}: ${activeDisplay.headline}, ${activeDisplay.days} days, ${activeDisplay.hours} hours, ${activeDisplay.minutes} minutes, ${activeDisplay.seconds} seconds`}
      style={{
        position: 'relative',
        width: 'min(100%, 490px)',
        aspectRatio: '1 / 1',
        margin: '0 auto',
        display: 'grid',
        placeItems: 'center',
        userSelect: 'none',
      }}
    >
      {/* Subtle Ambient Crimson Halo — intensifies smoothly on hover without obscuring background */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '4%',
          borderRadius: '50%',
          background: isLight
            ? hoverGlow
              ? 'radial-gradient(circle, rgba(200,16,46,0.14) 0%, rgba(181,18,42,0.08) 55%, rgba(243,239,233,0) 76%)'
              : 'radial-gradient(circle, rgba(181,18,42,0.09) 0%, rgba(181,18,42,0.04) 55%, rgba(243,239,233,0) 75%)'
            : hoverGlow
            ? 'radial-gradient(circle, rgba(225,29,56,0.16) 0%, rgba(181,18,42,0.14) 55%, rgba(5,5,6,0) 76%)'
            : 'radial-gradient(circle, rgba(181,18,42,0.08) 0%, rgba(48,0,9,0.12) 55%, rgba(5,5,6,0) 75%)',
          filter: 'blur(18px)',
          transition: 'background 360ms ease, opacity 360ms ease',
          pointerEvents: 'none',
        }}
      />

      {/* Concentric Clockwise Rotating Mechanical HUD Rings */}
      <svg
        viewBox="0 0 500 500"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        <defs>
          <linearGradient id="huRefinedCrimson" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isLight ? '#E11D38' : '#E11D38'} />
            <stop offset="52%" stopColor={isLight ? '#B5122A' : '#B5122A'} />
            <stop offset="100%" stopColor={isLight ? '#7A0C1D' : '#300009'} />
          </linearGradient>
          <linearGradient id="huDualCyanCrimson" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#E11D38" />
            <stop offset="50%" stopColor="#5F585E" />
            <stop offset="100%" stopColor="#B5122A" />
          </linearGradient>
          <linearGradient id="huRefinedSilver" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isLight ? '#2D272C' : '#F3EFE8'} stopOpacity="0.95" />
            <stop offset="48%" stopColor={isLight ? '#635A61' : '#D8D2C5'} stopOpacity="0.6" />
            <stop offset="100%" stopColor={isLight ? '#9A9096' : '#94A3B8'} stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="huMetallicSweep" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(243,239,232,0)" />
            <stop offset="50%" stopColor={isLight ? 'rgba(200,16,46,0.75)' : 'rgba(243,239,232,0.7)'} />
            <stop offset="100%" stopColor="rgba(225,29,56,0)" />
          </linearGradient>
          <filter id="huHudGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation={hoverGlow ? '4.2' : '2.8'} result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ring 1: Outer Perimeter Precision Ticks (r = 243) */}
        <g
          ref={(el) => {
            ringRefs.current[0] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
        >
          <circle
            cx="250"
            cy="250"
            r="243"
            fill="none"
            stroke={isLight ? 'rgba(24, 21, 24, 0.16)' : 'rgba(216, 210, 197, 0.16)'}
            strokeWidth="0.9"
            strokeDasharray="24 12 6 12"
          />
          {outerTicks.map((t, idx) => (
            <line
              key={idx}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={
                t.isCardinal
                  ? isLight
                    ? '#C8102E'
                    : '#E11D38'
                  : t.isMajor
                  ? isLight
                    ? 'rgba(38, 33, 37, 0.65)'
                    : 'rgba(216, 210, 197, 0.55)'
                  : isLight
                  ? 'rgba(95, 88, 94, 0.3)'
                  : 'rgba(153, 150, 154, 0.28)'
              }
              strokeWidth={t.isCardinal ? 2.2 : t.isMajor ? 1.2 : 0.75}
            />
          ))}
        </g>

        {/* Ring 2: Segmented Metallic Crimson Armor Plates (r = 222) */}
        <g
          ref={(el) => {
            ringRefs.current[1] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
          filter="url(#huHudGlow)"
        >
          <circle
            cx="250"
            cy="250"
            r="222"
            fill="none"
            stroke="url(#huRefinedCrimson)"
            strokeWidth={hoverGlow ? '4.6' : '3.8'}
            strokeDasharray="175 88 72 104"
          />
          <circle
            cx="250"
            cy="250"
            r="216"
            fill="none"
            stroke="rgba(216, 210, 197, 0.42)"
            strokeWidth="1"
            strokeDasharray="48 210"
          />
        </g>

        {/* Ring 3: Metallic Light Reflection Sweep Arc (r = 229) */}
        <g
          ref={(el) => {
            ringRefs.current[2] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
        >
          <circle
            cx="250"
            cy="250"
            r="229"
            fill="none"
            stroke="url(#huMetallicSweep)"
            strokeWidth="1.4"
            strokeDasharray="95 360"
          />
        </g>

        {/* Stationary Registration Period Progress Track & Active Arc (r = 204) */}
        <g aria-hidden="true">
          <circle
            cx="250"
            cy="250"
            r={progressRadius}
            fill="none"
            stroke={isLight ? 'rgba(181, 18, 42, 0.22)' : 'rgba(181, 18, 42, 0.16)'}
            strokeWidth="2.5"
          />
          {activeDisplay.progressRatio > 0 && (
            <>
              <circle
                cx="250"
                cy="250"
                r={progressRadius}
                fill="none"
                stroke={isLight ? '#C8102E' : '#E11D38'}
                strokeWidth="3"
                strokeDasharray={`${progressArcLength} ${progressCircumference}`}
                strokeLinecap="round"
                transform="rotate(-90 250 250)"
                filter="url(#huHudGlow)"
                style={{ transition: 'stroke-dasharray 500ms ease' }}
              />
              <circle
                cx={progressTipX}
                cy={progressTipY}
                r="4"
                fill={isLight ? '#FFFFFF' : '#F3EFE8'}
                stroke={isLight ? '#C8102E' : '#E11D38'}
                strokeWidth="1.5"
              />
            </>
          )}
        </g>

        {/* Ring 4: Fine 120-Division Vernier Scale (r = 186..195) */}
        <g
          ref={(el) => {
            ringRefs.current[3] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
        >
          {vernierTicks.map((t, idx) => (
            <line
              key={idx}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isMajor ? (isLight ? '#3D363B' : '#D8D2C5') : isLight ? 'rgba(95, 88, 94, 0.28)' : 'rgba(153, 150, 154, 0.3)'}
              strokeWidth={t.isMajor ? 1.4 : 0.7}
            />
          ))}
        </g>

        {/* Ring 5: Luminous Crimson Energy Segments (r = 179) */}
        <g
          ref={(el) => {
            ringRefs.current[4] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
          filter="url(#huHudGlow)"
        >
          <circle
            cx="250"
            cy="250"
            r="179"
            fill="none"
            stroke="url(#huRefinedCrimson)"
            strokeWidth="2.4"
            strokeDasharray="96 54 32 72"
          />
        </g>

        {/* Live Second-Pulse Feedback Ring (r = 172) */}
        <circle
          cx="250"
          cy="250"
          r={secRadius}
          fill="none"
          stroke={isLight ? 'rgba(200, 16, 46, 0.38)' : 'rgba(225, 29, 56, 0.36)'}
          strokeWidth="1.1"
          strokeDasharray={`${secArcLength} ${secCircumference}`}
          transform="rotate(-90 250 250)"
          style={{ transition: 'stroke-dasharray 220ms linear' }}
        />

        {/* Ring 6: Inner Metallic Containment Bezel bordering the spacious safe zone (r = 164) */}
        <g
          ref={(el) => {
            ringRefs.current[5] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
        >
          <circle
            cx="250"
            cy="250"
            r="164"
            fill="none"
            stroke="url(#huRefinedSilver)"
            strokeWidth="1.35"
            strokeDasharray="118 42 22 42"
          />
        </g>

        {/* Ring 7: Orbiting Subtle Accent & Silver Particles */}
        <g
          ref={(el) => {
            ringRefs.current[6] = el;
          }}
          style={{ transformOrigin: '250px 250px' }}
          filter="url(#huHudGlow)"
        >
          <circle cx="250" cy="14" r="2.8" fill={isLight ? '#C8102E' : '#E11D38'} />
          <circle cx="250" cy="486" r="2.2" fill={isLight ? '#4A4349' : '#D8D2C5'} />
          <circle cx="476" cy="250" r="2.4" fill={isLight ? '#B5122A' : '#E11D38'} />
          <circle cx="24" cy="250" r="2.4" fill={isLight ? '#4A4349' : '#D8D2C5'} />
          <circle cx="386" cy="114" r="2" fill={isLight ? '#C8102E' : '#E11D38'} />
          <circle cx="114" cy="386" r="2" fill={isLight ? '#7A0C1D' : '#B5122A'} />
        </g>
      </svg>

      {/* STATIONARY CENTRAL SAFE ZONE — NEVER ROTATES, NO SOLID PANEL */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '54%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: '7px',
          pointerEvents: 'none',
        }}
      >
        {/* 1. HackUtsav Emblem */}
        <div
          style={{
            filter: isLight
              ? 'drop-shadow(0 0 10px rgba(181, 18, 42, 0.35))'
              : 'drop-shadow(0 0 12px rgba(225, 29, 56, 0.55))',
            lineHeight: 0,
          }}
        >
          <HackUtsavLogo size={32} />
        </div>

        {/* 2. Event Heading with ultra-subtle black slit-glass */}
        <div
          className="hu-slit-glass--pill hu-metallic-text"
          style={{
            padding: '2px 12px',
            fontSize: 'clamp(0.74rem, 1.1vw, 0.92rem)',
            fontWeight: 800,
            letterSpacing: '0.2em',
          }}
        >
          {headingText}
        </div>

        {/* 3. Registration / Timer Phase Status */}
        <div
          className="hu-slit-glass--pill"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '2px 10px',
            fontSize: 'clamp(0.52rem, 0.72vw, 0.62rem)',
            fontWeight: 600,
            letterSpacing: '0.18em',
            color: 'var(--hu-cream-silver)',
          }}
        >
          <span
            style={{
              width: '5px',
              height: '5px',
              borderRadius: '50%',
              background: isLight ? '#C8102E' : '#E11D38',
              boxShadow: isLight ? '0 0 8px rgba(200, 16, 46, 0.65)' : '0 0 8px #E11D38',
              animation: 'huPulseDot 1.8s ease-in-out infinite',
            }}
          />
          {activeDisplay.headline}
        </div>

        {/* 4 & 5. Countdown Digits + Labels inside Nearly Invisible Black Slit-Glass */}
        {activeDisplay.isClosed ? (
          <div
            className="hu-slit-glass hu-metallic-text"
            style={{
              width: '100%',
              padding: '10px 8px',
              fontSize: 'clamp(0.86rem, 1.45vw, 1.12rem)',
              fontWeight: 800,
              letterSpacing: '0.15em',
              marginTop: '2px',
            }}
          >
            {activeDisplay.closedText}
          </div>
        ) : (
          <div
            aria-live="off"
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
              marginTop: '2px',
            }}
          >
            {/* Digits row with colons */}
            <div
              className="hu-slit-glass"
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'clamp(3px, 0.6vw, 7px)',
                padding: '7px 6px',
              }}
            >
              {[
                { key: 'd', val: activeDisplay.days },
                { key: 'h', val: activeDisplay.hours },
                { key: 'm', val: activeDisplay.minutes },
                { key: 's', val: activeDisplay.seconds },
              ].map((unit, idx) => (
                <React.Fragment key={unit.key}>
                  <span
                    key={`${unit.key}-${unit.val}`}
                    className="hu-metallic-text hu-tabular hu-digit-tick"
                    style={{
                      fontSize: 'clamp(1.02rem, 1.78vw, 1.32rem)',
                      fontWeight: 800,
                      lineHeight: 1,
                      letterSpacing: '0.05em',
                      minWidth: '1.85ch',
                      textAlign: 'center',
                    }}
                  >
                    {unit.val}
                  </span>
                  {idx < 3 && (
                    <span
                      style={{
                        color: isLight ? 'rgba(200, 16, 46, 0.85)' : 'rgba(225, 29, 56, 0.82)',
                        fontSize: 'clamp(0.9rem, 1.5vw, 1.15rem)',
                        fontWeight: 700,
                        lineHeight: 1,
                      }}
                    >
                      :
                    </span>
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Time unit labels */}
            <div
              className="hu-slit-glass--pill"
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                padding: '2px 6px',
                fontSize: 'clamp(0.42rem, 0.58vw, 0.5rem)',
                fontWeight: 600,
                letterSpacing: '0.13em',
                color: 'var(--hu-muted-silver)',
              }}
            >
              <span>DAYS</span>
              <span>HOURS</span>
              <span>MINUTES</span>
              <span>SECONDS</span>
            </div>
          </div>
        )}

        {/* Sublabel */}
        <div
          className="hu-slit-glass--pill"
          style={{
            padding: '2px 8px',
            fontSize: 'clamp(0.42rem, 0.58vw, 0.5rem)',
            fontWeight: 500,
            letterSpacing: '0.12em',
            color: isLight ? 'rgba(78, 71, 77, 0.85)' : 'rgba(216, 210, 197, 0.62)',
            marginTop: '1px',
          }}
        >
          {activeDisplay.sublabel}
        </div>
      </div>
    </div>
  );
};
