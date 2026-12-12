import React from 'react';

export interface MetallicButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
}

export const MetallicButton: React.FC<MetallicButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  style,
  disabled,
  ...rest
}) => {
  const padding = size === 'sm' ? '7px 13px' : '10px 18px';
  const fontSize = size === 'sm' ? '0.68rem' : '0.75rem';

  const variantStyles: Record<'primary' | 'secondary' | 'ghost', React.CSSProperties> = {
    primary: {
      background: 'linear-gradient(135deg, #E11D38 0%, #B5122A 54%, #520410 100%)',
      color: '#F3EFE8',
      border: '1px solid rgba(216, 210, 197, 0.35)',
      boxShadow: '0 6px 20px -6px rgba(225, 29, 56, 0.65)',
    },
    secondary: {
      background: 'rgba(18, 6, 9, 0.85)',
      color: '#D8D2C5',
      border: '1px solid rgba(181, 18, 42, 0.6)',
      boxShadow: 'inset 0 1px 0 rgba(216, 210, 197, 0.12)',
    },
    ghost: {
      background: 'rgba(216, 210, 197, 0.05)',
      color: '#99969A',
      border: '1px solid rgba(153, 150, 154, 0.28)',
    },
  };

  return (
    <button
      {...rest}
      className={`hu-btn hu-btn--${variant} ${rest.className ?? ''}`.trim()}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        padding,
        fontSize,
        fontWeight: 700,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        clipPath: 'polygon(0 6px, 6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)',
        transition: 'transform 160ms ease, filter 160ms ease, box-shadow 160ms ease',
        ...variantStyles[variant],
        ...style,
      }}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
};
