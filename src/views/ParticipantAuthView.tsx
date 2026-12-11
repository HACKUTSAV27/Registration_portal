import React, { useEffect, useState } from 'react';
import { HackUtsavLogo } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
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
    role: 'TEAM LEAD // FULL-STACK',
    teamMode: 'create',
    teamName: '',
    domain: 'AI & AUTONOMOUS INFRASTRUCTURE',
    projectName: '',
    teamCode: '',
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
          <div style={{ fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.2em', color: '#E11D38' }}>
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

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.62rem', color: '#99969A', letterSpacing: '0.12em' }}>TEAM SETUP:</span>
              <MetallicButton
                type="button"
                size="sm"
                variant={regForm.teamMode === 'create' ? 'primary' : 'ghost'}
                onClick={() => setRegForm((f) => ({ ...f, teamMode: 'create' }))}
              >
                CREATE NEW TEAM
              </MetallicButton>
              <MetallicButton
                type="button"
                size="sm"
                variant={regForm.teamMode === 'join' ? 'primary' : 'ghost'}
                onClick={() => setRegForm((f) => ({ ...f, teamMode: 'join' }))}
              >
                JOIN EXISTING TEAM
              </MetallicButton>
            </div>

            {regForm.teamMode === 'create' ? (
              <div className="hu-three-col">
                <input
                  className="hu-input"
                  value={regForm.teamName}
                  onChange={(e) => setRegForm((f) => ({ ...f, teamName: e.target.value }))}
                  placeholder="Team Name"
                  required
                />
                <input
                  className="hu-input"
                  value={regForm.domain}
                  onChange={(e) => setRegForm((f) => ({ ...f, domain: e.target.value }))}
                  placeholder="Hackathon Domain"
                  required
                />
                <input
                  className="hu-input"
                  value={regForm.projectName}
                  onChange={(e) => setRegForm((f) => ({ ...f, projectName: e.target.value }))}
                  placeholder="Project Name"
                  required
                />
              </div>
            ) : (
              <input
                className="hu-input"
                value={regForm.teamCode}
                onChange={(e) => setRegForm((f) => ({ ...f, teamCode: e.target.value }))}
                placeholder="Enter Team Code (e.g. HU27-VORTEX)"
                required
              />
            )}

            {error && <div style={{ fontSize: '0.68rem', color: '#FCA5A5' }}>{error}</div>}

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
