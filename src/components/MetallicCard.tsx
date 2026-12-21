import React from 'react';

export interface MetallicCardProps {
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  featured?: boolean;
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * MetallicCard
 * Angular HUD container with dark translucent obsidian-burgundy surface,
 * chamfered corners, metallic crimson/silver outline, and corner reticle ticks.
 */
export const MetallicCard: React.FC<MetallicCardProps> = ({
  title,
  subtitle,
  icon,
  headerRight,
  featured = false,
  interactive = false,
  className = '',
  style,
  children,
}) => {
  return (
    <section
      className={`hu-card ${featured ? 'hu-card--featured' : ''} ${
        interactive ? 'hu-card--interactive' : ''
      } ${className}`}
      style={{
        padding: '18px 20px',
        ...style,
      }}
    >
      {/* Subtle HUD Corner Brackets */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 5,
          left: 5,
          width: 9,
          height: 9,
          borderTop: '1.5px solid rgba(var(--hu-accent-rgb), 0.72)',
          borderLeft: '1.5px solid rgba(var(--hu-accent-rgb), 0.72)',
          pointerEvents: 'none',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 5,
          right: 5,
          width: 9,
          height: 9,
          borderBottom: '1.5px solid rgba(216, 210, 197, 0.48)',
          borderRight: '1.5px solid rgba(216, 210, 197, 0.48)',
          pointerEvents: 'none',
        }}
      />

      {(title || icon || headerRight) && (
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            {icon && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '30px',
                  height: '30px',
                  background: 'rgba(var(--hu-accent-deep-rgb), 0.14)',
                  border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.45)',
                  color: 'var(--hu-crimson-bright)',
                  flexShrink: 0,
                }}
              >
                {icon}
              </span>
            )}
            <div style={{ minWidth: 0 }}>
              {title && (
                <h2
                  style={{
                    margin: 0,
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--hu-cream-silver)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <div
                  style={{
                    fontSize: '0.64rem',
                    fontWeight: 500,
                    letterSpacing: '0.12em',
                    color: 'var(--hu-muted-silver)',
                    marginTop: '3px',
                    textTransform: 'uppercase',
                  }}
                >
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          {headerRight && <div style={{ flexShrink: 0 }}>{headerRight}</div>}
        </header>
      )}

      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </section>
  );
};
