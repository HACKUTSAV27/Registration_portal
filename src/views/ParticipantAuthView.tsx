import React, { useEffect, useState } from 'react';
import { HackUtsavLogo } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import type { RegisterParticipantPayload } from '../services/api';

export interface ParticipantAuthViewProps {
  onLogin: (payload: { email: string; password: string }) => Promise<void>;
  onRegister: (payload: RegisterParticipantPayload) => Promise<void>;
  onBackHome: () => void;
  initialMode?: 'login' | 'register';
  initialEmail?: string;
  initialName?: string;
  backLabel?: string;
}

export const ParticipantAuthView: React.FC<ParticipantAuthViewProps> = ({
  onLogin,
  onRegister,
  onBackHome,
  initialMode = 'login',
  initialEmail = '',
  initialName = '',
  backLabel = '← BACK TO SIGN IN',
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Login state
  const [loginEmail, setLoginEmail] = useState(initialEmail);
  const [loginPassword, setLoginPassword] = useState('');

  // Registration state
  const [regForm, setRegForm] = useState<RegisterParticipantPayload>({
    name: initialName,
    email: initialEmail,
    password: '',
    phone: '',
    college: '',
    branch: 'Computer Science & Engineering',
    year: '3rd Year (B.Tech)',
    role: 'PARTICIPANT // BUILDER',
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!initialEmail) return;
    setLoginEmail((prev) => prev || initialEmail);
    setRegForm((prev) => (prev.email ? prev : { ...prev, email: initialEmail }));
  }, [initialEmail]);

  useEffect(() => {
    if (!initialName) return;
    setRegForm((prev) => (prev.name ? prev : { ...prev, name: initialName }));
  }, [initialName]);

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onLogin({ email: loginEmail, password: loginPassword });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onRegister(regForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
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
        padding: '24px 16px',
      }}
    >
      <div style={{ position: 'fixed', top: '16px', right: '18px', zIndex: 45 }}>
        <ThemeToggleButton compact />
      </div>
      <MetallicCard
        featured
        style={{
          width: mode === 'login' ? 'min(100%, 460px)' : 'min(100%, 720px)',
          padding: '26px 24px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px', marginBottom: '18px' }}>
          <HackUtsavLogo size={46} />
          <div className="hu-metallic-text" style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '0.16em' }}>
            HACKUTSAV &apos;27
          </div>
          <div style={{ fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.2em', color: 'var(--hu-crimson-bright)' }}>
            PARTICIPANT ACCESS PORTAL
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <MetallicButton
              type="button"
              size="sm"
              variant={mode === 'login' ? 'primary' : 'ghost'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              EXISTING PARTICIPANT LOGIN
            </MetallicButton>
            <MetallicButton
              type="button"
              size="sm"
              variant={mode === 'register' ? 'primary' : 'ghost'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
            >
              NEW REGISTRATION
            </MetallicButton>
          </div>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleSubmitLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.12em' }}>
                REGISTERED EMAIL OR PARTICIPANT ID
              </label>
              <input
                className="hu-input"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="e.g. aarav.sharma@nextgen.edu.in"
                autoComplete="username"
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.12em' }}>
                PASSWORD
              </label>
              <input
                type="password"
                className="hu-input"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            {error && <div style={{ fontSize: '0.68rem', color: '#FCA5A5' }}>{error}</div>}

            <MetallicButton type="submit" disabled={busy} style={{ width: '100%' }}>
              {busy ? 'AUTHENTICATING...' : 'SIGN IN TO PARTICIPANT DASHBOARD'}
            </MetallicButton>
          </form>
        ) : (
          <form onSubmit={handleSubmitRegister} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="hu-three-col">
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>FULL NAME</label>
                <input
                  className="hu-input"
                  value={regForm.name}
                  onChange={(e) => setRegForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>EMAIL ADDRESS</label>
                <input
                  type="email"
                  className="hu-input"
                  value={regForm.email}
                  onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>PASSWORD (MIN 6 CHARS)</label>
                <input
                  type="password"
                  className="hu-input"
                  value={regForm.password}
                  onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="hu-three-col">
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>PHONE NUMBER</label>
                <input
                  className="hu-input"
                  value={regForm.phone}
                  onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98..."
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>INSTITUTION / COLLEGE</label>
                <input
                  className="hu-input"
                  value={regForm.college}
                  onChange={(e) => setRegForm((f) => ({ ...f, college: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>DEPARTMENT &amp; YEAR</label>
                <input
                  className="hu-input"
                  value={regForm.branch}
                  onChange={(e) => setRegForm((f) => ({ ...f, branch: e.target.value }))}
                />
              </div>
            </div>

            {error && <div style={{ fontSize: '0.68rem', color: '#FCA5A5' }}>{error}</div>}

            <div style={{ fontSize: '0.66rem', color: '#99969A', letterSpacing: '0.06em' }}>
              You can create a new team or join an existing team with a Team Code on the{' '}
              <strong style={{ color: '#D8D2C5' }}>My Team</strong> page right after registration.
            </div>

            <MetallicButton type="submit" disabled={busy} style={{ width: '100%' }}>
              {busy ? 'CREATING ACCOUNT...' : 'REGISTER & OPEN PARTICIPANT DASHBOARD'}
            </MetallicButton>
          </form>
        )}

        <div style={{ marginTop: '16px', textAlign: 'center' }}>
          <button
            type="button"
            onClick={onBackHome}
            style={{ background: 'none', border: 'none', color: '#99969A', cursor: 'pointer', fontSize: '0.64rem', letterSpacing: '0.1em' }}
          >
            {backLabel}
          </button>
        </div>
      </MetallicCard>
    </div>
  );
};
