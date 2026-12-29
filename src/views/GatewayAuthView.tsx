import React, { useEffect, useRef, useState } from 'react';
import { HackUtsavLogo } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { api } from '../services/api';
import type { PortalLoginRole } from '../types/dashboard';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
            }
          ) => void;
        };
      };
    };
  }
}

export interface GatewayAuthPayload {
  email: string;
  password: string;
  acceptedTerms: boolean;
  portalRole: PortalLoginRole;
}

export interface GatewayAuthViewProps {
  onLogin: (payload: GatewayAuthPayload) => Promise<void>;
  onSignup: (payload: GatewayAuthPayload) => Promise<void>;
  onGoogleAuth: (payload: {
    credential: string;
    acceptedTerms: boolean;
    portalRole: PortalLoginRole;
  }) => Promise<void>;
  onBackHome?: () => void;
}

const GoogleGIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.95 3.71-8.7z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.71-2.88c-.98.66-2.23 1.06-3.57 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
  </svg>
);

/**
 * Portal Entry Gateway (Sign In / Sign Up) displayed prior to EntryPortalPage.
 * Supports site-specific credentials (email + password) and official Google
 * Identity Services OAuth sign-in alongside Terms & Conditions agreement.
 */
export const GatewayAuthView: React.FC<GatewayAuthViewProps> = ({
  onLogin,
  onSignup,
  onGoogleAuth,
  onBackHome,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [portalRole, setPortalRole] = useState<PortalLoginRole>('participant');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsNote, setShowTermsNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [googleClientId, setGoogleClientId] = useState<string>(
    () =>
      (
        (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
          ?.VITE_GOOGLE_CLIENT_ID || ''
      ).trim()
  );
  const [googleReady, setGoogleReady] = useState(false);
  const [pendingGoogleCredential, setPendingGoogleCredential] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const acceptedTermsRef = useRef(acceptedTerms);
  const onGoogleAuthRef = useRef(onGoogleAuth);
  const portalRoleRef = useRef(portalRole);

  acceptedTermsRef.current = acceptedTerms;
  onGoogleAuthRef.current = onGoogleAuth;
  portalRoleRef.current = portalRole;

  useEffect(() => {
    let active = true;
    api
      .getGatewayConfig()
      .then((cfg) => {
        if (!active) return;
        if (cfg.googleClientId) {
          setGoogleClientId(cfg.googleClientId);
        }
      })
      .catch(() => {
        // Fallback to build-time VITE_GOOGLE_CLIENT_ID if set
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId) return;
    let cancelled = false;

    const initGis = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          const credential = response?.credential;
          if (!credential) {
            setError('Google did not return a sign-in credential.');
            return;
          }
          if (!acceptedTermsRef.current) {
            setPendingGoogleCredential(credential);
            setError('Please check the Terms & Conditions box above to complete Google Sign-In.');
            return;
          }
          setBusy(true);
          setError(null);
          try {
            await onGoogleAuthRef.current({
              credential,
              acceptedTerms: true,
              portalRole: portalRoleRef.current,
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Google Sign-In failed');
          } finally {
            setBusy(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      const width = Math.min(392, Math.max(240, googleBtnRef.current.clientWidth || 360));
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'rectangular',
        text: 'continue_with',
        width,
      });
      setGoogleReady(true);
    };

    if (window.google?.accounts?.id) {
      initGis();
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener('load', initGis);
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', initGis);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGis;
    script.onerror = () => {
      if (!cancelled) {
        setGoogleReady(false);
      }
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [googleClientId, mode]);

  const completePendingGoogleSignIn = async () => {
    if (!pendingGoogleCredential) return;
    if (!acceptedTerms) {
      setError('Please check the Terms & Conditions box above to continue.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onGoogleAuth({
        credential: pendingGoogleCredential,
        acceptedTerms: true,
        portalRole,
      });
      setPendingGoogleCredential(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (mode === 'signup') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
    } else if (!cleanEmail) {
      setError('Please enter your email address or account ID.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms & Conditions to continue.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const payload: GatewayAuthPayload = {
        email: cleanEmail,
        password,
        acceptedTerms,
        portalRole,
      };
      if (mode === 'login') {
        await onLogin(payload);
      } else {
        await onSignup(payload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1,
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 'calc(64px + env(safe-area-inset-top)) 14px calc(28px + env(safe-area-inset-bottom))',
      }}
    >
      {onBackHome && (
        <div style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top))', left: '14px', zIndex: 45 }}>
          <MetallicButton size="sm" variant="secondary" onClick={onBackHome}>
            ← HOME
          </MetallicButton>
        </div>
      )}
      <div style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top))', right: '14px', zIndex: 45 }}>
        <ThemeToggleButton compact />
      </div>
      <MetallicCard
        featured
        style={{
          width: 'min(100%, 460px)',
          padding: '24px 18px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '8px',
            marginBottom: '20px',
          }}
        >
          <div style={{ filter: 'drop-shadow(0 0 16px rgba(var(--hu-accent-rgb), 0.45))' }}>
            <HackUtsavLogo size={50} />
          </div>
          <div
            style={{
              fontSize: '0.6rem',
              fontWeight: 700,
              letterSpacing: '0.22em',
              color: 'var(--hu-crimson-bright)',
            }}
          >
            PORTAL ACCESS GATEWAY
          </div>
          <h1
            className="hu-metallic-text"
            style={{
              margin: 0,
              fontSize: '1.38rem',
              fontWeight: 900,
              letterSpacing: '0.16em',
            }}
          >
            HACKUTSAV&apos;27
          </h1>
          <div style={{ fontSize: '0.68rem', color: '#99969A', letterSpacing: '0.08em' }}>
            {mode === 'login'
              ? 'Select your role and sign in with your portal account or Google'
              : 'Select your role and create a portal account or continue with Google'}
          </div>

          <div style={{ width: '100%', marginTop: '8px' }}>
            <div
              style={{
                fontSize: '0.56rem',
                fontWeight: 700,
                letterSpacing: '0.16em',
                color: '#99969A',
                marginBottom: '6px',
                textAlign: 'left',
              }}
            >
              ACCESS ROLE
            </div>
            <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
              <MetallicButton
                type="button"
                size="sm"
                variant={portalRole === 'participant' ? 'primary' : 'ghost'}
                onClick={() => {
                  setPortalRole('participant');
                  setError(null);
                }}
                style={{ flex: 1 }}
              >
                PARTICIPANT
              </MetallicButton>
              <MetallicButton
                type="button"
                size="sm"
                variant={portalRole === 'volunteer' ? 'primary' : 'ghost'}
                onClick={() => {
                  setPortalRole('volunteer');
                  setError(null);
                }}
                style={{ flex: 1 }}
              >
                VOLUNTEER
              </MetallicButton>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', width: '100%' }}>
            <MetallicButton
              type="button"
              size="sm"
              variant={mode === 'login' ? 'primary' : 'ghost'}
              onClick={() => switchMode('login')}
              style={{ flex: 1 }}
            >
              SIGN IN
            </MetallicButton>
            <MetallicButton
              type="button"
              size="sm"
              variant={mode === 'signup' ? 'primary' : 'ghost'}
              onClick={() => switchMode('signup')}
              style={{ flex: 1 }}
            >
              SIGN UP
            </MetallicButton>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {/* Email Section */}
          <div>
            <label
              htmlFor="gateway-email"
              style={{
                display: 'block',
                fontSize: '0.62rem',
                fontWeight: 600,
                color: '#99969A',
                marginBottom: '6px',
                letterSpacing: '0.14em',
              }}
            >
              {mode === 'login' ? 'EMAIL OR ACCOUNT ID' : 'EMAIL ADDRESS'}
            </label>
            <input
              id="gateway-email"
              type={mode === 'login' ? 'text' : 'email'}
              className="hu-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={mode === 'login' ? 'name@example.com or account ID' : 'name@example.com'}
              autoComplete={mode === 'login' ? 'username' : 'email'}
              required
            />
          </div>

          {/* Password Section */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '6px',
              }}
            >
              <label
                htmlFor="gateway-password"
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 600,
                  color: '#99969A',
                  letterSpacing: '0.14em',
                }}
              >
                {mode === 'signup' ? 'PASSWORD (MIN 6 CHARS)' : 'PASSWORD'}
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: '#99969A',
                  fontSize: '0.58rem',
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  cursor: 'pointer',
                }}
              >
                {showPassword ? 'HIDE' : 'SHOW'}
              </button>
            </div>
            <input
              id="gateway-password"
              type={showPassword ? 'text' : 'password'}
              className="hu-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'Create a portal password' : 'Enter your password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </div>

          {/* Terms & Conditions Checkbox (immediately after password section) */}
          <div
            style={{
              padding: '10px 12px',
              background: 'var(--hu-well-bg)',
              border: acceptedTerms
                ? '1px solid rgba(216, 210, 197, 0.36)'
                : '1px solid rgba(153, 150, 154, 0.22)',
              clipPath: 'polygon(0 6px, 6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)',
            }}
          >
            <label
              htmlFor="gateway-terms"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                cursor: 'pointer',
                fontSize: '0.68rem',
                lineHeight: 1.48,
                color: '#D8D2C5',
              }}
            >
              <input
                id="gateway-terms"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  if (e.target.checked && error?.includes('Terms & Conditions')) {
                    setError(null);
                  }
                }}
                style={{
                  marginTop: '2px',
                  width: '15px',
                  height: '15px',
                  accentColor: 'var(--hu-crimson-bright)',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              />
              <span>
                I agree to the{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowTermsNote((prev) => !prev);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'var(--hu-crimson-bright)',
                    fontSize: 'inherit',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Terms &amp; Conditions
                </button>{' '}
                for accessing the HACKUTSAV&apos;27 portal.
              </span>
            </label>

            {showTermsNote && (
              <div
                style={{
                  marginTop: '8px',
                  paddingTop: '8px',
                  borderTop: '1px solid rgba(153, 150, 154, 0.18)',
                  fontSize: '0.62rem',
                  lineHeight: 1.5,
                  color: '#99969A',
                }}
              >
                Use a dedicated HACKUTSAV&apos;27 portal password or official Google OAuth sign-in.
                Credentials are verified securely on the portal server for event access.
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              style={{
                fontSize: '0.68rem',
                color: '#FCA5A5',
                padding: '8px 10px',
                background: 'rgba(var(--hu-accent-rgb), 0.14)',
                border: '1px solid rgba(var(--hu-accent-rgb), 0.5)',
              }}
            >
              {error}
            </div>
          )}

          <MetallicButton type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy
              ? mode === 'login'
                ? 'SIGNING IN...'
                : 'CREATING ACCOUNT...'
              : mode === 'login'
              ? 'SIGN IN & CONTINUE →'
              : 'SIGN UP & CONTINUE →'}
          </MetallicButton>
        </form>

        {/* Divider & Official Google Sign-In Section */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            margin: '16px 0 14px',
          }}
        >
          <span style={{ flex: 1, height: '1px', background: 'rgba(153, 150, 154, 0.24)' }} />
          <span style={{ fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.18em', color: '#99969A' }}>
            OR
          </span>
          <span style={{ flex: 1, height: '1px', background: 'rgba(153, 150, 154, 0.24)' }} />
        </div>

        {pendingGoogleCredential && (
          <div style={{ marginBottom: '10px' }}>
            <MetallicButton
              type="button"
              disabled={busy}
              onClick={() => void completePendingGoogleSignIn()}
              icon={<GoogleGIcon />}
              style={{ width: '100%' }}
            >
              COMPLETE GOOGLE SIGN-IN →
            </MetallicButton>
          </div>
        )}

        {googleClientId ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <div
              ref={googleBtnRef}
              style={{
                width: '100%',
                minHeight: '42px',
                display: 'flex',
                justifyContent: 'center',
              }}
            />
            {!googleReady && (
              <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.08em' }}>
                Loading Google Sign-In...
              </div>
            )}
          </div>
        ) : (
          <MetallicButton
            type="button"
            variant="secondary"
            disabled={busy}
            icon={<GoogleGIcon />}
            onClick={() =>
              setError(
                'Google Sign-In requires GOOGLE_CLIENT_ID to be configured on the server (.env or environment variable) and server restart.'
              )
            }
            style={{ width: '100%' }}
          >
            SIGN IN WITH GOOGLE
          </MetallicButton>
        )}

        <div style={{ marginTop: '16px', textAlign: 'center' }}>
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
            style={{
              background: 'none',
              border: 'none',
              color: '#99969A',
              cursor: 'pointer',
              fontSize: '0.64rem',
              letterSpacing: '0.08em',
            }}
          >
            {mode === 'login'
              ? 'NEW HERE? CREATE A PORTAL ACCOUNT'
              : 'ALREADY REGISTERED? SIGN IN INSTEAD'}
          </button>
        </div>
      </MetallicCard>
    </div>
  );
};
