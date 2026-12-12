import React, { useEffect, useState } from 'react';
import type { TeamInfo, TeamMember } from '../types/dashboard';
import { IconClose, IconTeam } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';
import { buildDefaultAvatarUrl } from '../utils/avatar';

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export interface TeamViewProps {
  team: TeamInfo;
  currentParticipantId?: string;
  onCreateTeam?: (payload: {
    name: string;
    domain?: string;
    projectName?: string;
    projectSummary?: string;
    repoUrl?: string;
  }) => Promise<void>;
  onJoinTeam?: (payload: { teamCode: string }) => Promise<void>;
  onUpdateTeam: (
    payload: Partial<Pick<TeamInfo, 'name' | 'domain' | 'projectName' | 'projectSummary' | 'repoUrl'>>
  ) => Promise<void>;
  onAddMember: (payload: {
    name: string;
    role: string;
    email: string;
  }) => Promise<{ gmailComposeUrl?: string; mailtoUrl?: string } | void>;
}

function buildGenericGmailShareUrl(team: TeamInfo): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const portalHint = origin ? ` at ${origin}` : '';
  const body = [
    `Hey! Join my team "${team.name}" for HACKUTSAV '27.`,
    '',
    `Team Code: ${team.teamCode}`,
    '',
    'Steps to join:',
    `1. Sign in / register on the HACKUTSAV '27 Participant Portal${portalHint}.`,
    '2. Go to the "My Team" tab.',
    `3. Choose "Join Team" and enter the Team Code: ${team.teamCode}`,
  ].join('\n');
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    su: `Join Team ${team.name} on HACKUTSAV '27 (Code: ${team.teamCode})`,
    body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export const TeamView: React.FC<TeamViewProps> = ({
  team,
  currentParticipantId,
  onCreateTeam,
  onJoinTeam,
  onUpdateTeam,
  onAddMember,
}) => {
  const isUnassigned = team.id === 'UNASSIGNED' || team.teamCode === 'NO-TEAM';
  const isCurrentUserLeader = currentParticipantId
    ? team.members.some((m) => m.id === currentParticipantId && m.isLeader)
    : true;

  // Create / Join setup state for unassigned participants
  const [setupMode, setSetupMode] = useState<'create' | 'join'>('create');
  const [newTeamName, setNewTeamName] = useState('');
  const [newDomain, setNewDomain] = useState('AI & AUTONOMOUS INFRASTRUCTURE');
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectSummary, setNewProjectSummary] = useState('');
  const [newRepoUrl, setNewRepoUrl] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [name, setName] = useState(team.name);
  const [domain, setDomain] = useState(team.domain);
  const [projectName, setProjectName] = useState(team.projectName);
  const [projectSummary, setProjectSummary] = useState(team.projectSummary);
  const [repoUrl, setRepoUrl] = useState(team.repoUrl);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);

  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<{
    email: string;
    gmailUrl: string;
  } | null>(null);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);

  useEffect(() => {
    setName(team.name);
    setDomain(team.domain);
    setProjectName(team.projectName);
    setProjectSummary(team.projectSummary);
    setRepoUrl(team.repoUrl);
  }, [team.name, team.domain, team.projectName, team.projectSummary, team.repoUrl]);

  const handleCreateTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateTeam) return;
    setSetupBusy(true);
    setSetupError(null);
    try {
      await onCreateTeam({
        name: newTeamName,
        domain: newDomain,
        projectName: newProjectName,
        projectSummary: newProjectSummary,
        repoUrl: newRepoUrl,
      });
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Unable to create team');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleJoinTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onJoinTeam) return;
    setSetupBusy(true);
    setSetupError(null);
    try {
      await onJoinTeam({ teamCode: joinCodeInput });
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Unable to join team');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleCopyTeamCode = async () => {
    try {
      await navigator.clipboard.writeText(team.teamCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateTeam({ name, domain, projectName, projectSummary, repoUrl });
      setFeedback('TEAM TELEMETRY UPDATED');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update team');
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim()) return;
    const invitedEmailSnapshot = memberEmail.trim();
    setInviting(true);
    setFeedback(null);
    setLastInviteLink(null);
    try {
      const result = await onAddMember({
        name: memberName,
        role: memberRole,
        email: invitedEmailSnapshot,
      });
      setMemberName('');
      setMemberRole('');
      setMemberEmail('');
      const gmailUrl = result?.gmailComposeUrl;
      if (gmailUrl) {
        setLastInviteLink({ email: invitedEmailSnapshot, gmailUrl });
        window.open(gmailUrl, '_blank', 'noopener,noreferrer');
        setFeedback(`INVITE RECORDED & GMAIL OPENED FOR ${invitedEmailSnapshot.toUpperCase()}`);
      } else {
        setFeedback('OPERATIVE INVITED TO SQUAD');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to add member');
    } finally {
      setInviting(false);
    }
  };

  if (isUnassigned) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <MetallicCard
          featured
          title="MY TEAM SETUP"
          subtitle="CREATE A NEW SQUAD OR JOIN AN EXISTING TEAM USING A TEAM CODE"
          icon={<IconTeam size={17} color="#E11D38" />}
          headerRight={<StatusIndicator label="MAX 4 MEMBERS / TEAM" tone="active" />}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <MetallicButton
                type="button"
                size="sm"
                variant={setupMode === 'create' ? 'primary' : 'ghost'}
                onClick={() => {
                  setSetupMode('create');
                  setSetupError(null);
                }}
              >
                CREATE TEAM
              </MetallicButton>
              <MetallicButton
                type="button"
                size="sm"
                variant={setupMode === 'join' ? 'primary' : 'ghost'}
                onClick={() => {
                  setSetupMode('join');
                  setSetupError(null);
                }}
              >
                JOIN TEAM
              </MetallicButton>
            </div>

            {setupMode === 'create' ? (
              <form
                onSubmit={handleCreateTeamSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
              >
                <div className="hu-three-col">
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.62rem',
                        color: '#99969A',
                        marginBottom: '6px',
                        letterSpacing: '0.14em',
                      }}
                    >
                      TEAM NAME
                    </label>
                    <input
                      className="hu-input"
                      value={newTeamName}
                      onChange={(e) => setNewTeamName(e.target.value)}
                      placeholder="e.g. CRIMSON VORTEX"
                      required
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.62rem',
                        color: '#99969A',
                        marginBottom: '6px',
                        letterSpacing: '0.14em',
                      }}
                    >
                      HACKATHON DOMAIN
                    </label>
                    <input
                      className="hu-input"
                      value={newDomain}
                      onChange={(e) => setNewDomain(e.target.value)}
                      placeholder="e.g. AI & AUTOMATION"
                      required
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.62rem',
                        color: '#99969A',
                        marginBottom: '6px',
                        letterSpacing: '0.14em',
                      }}
                    >
                      PROJECT CODENAME
                    </label>
                    <input
                      className="hu-input"
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="e.g. SENTINEL GRID"
                      required
                    />
                  </div>
                </div>

                <div className="hu-two-col">
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.62rem',
                        color: '#99969A',
                        marginBottom: '6px',
                        letterSpacing: '0.14em',
                      }}
                    >
                      PROJECT BRIEF / ABSTRACT
                    </label>
                    <textarea
                      className="hu-textarea"
                      rows={3}
                      value={newProjectSummary}
                      onChange={(e) => setNewProjectSummary(e.target.value)}
                      placeholder="Short summary of what your squad is building..."
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.62rem',
                        color: '#99969A',
                        marginBottom: '6px',
                        letterSpacing: '0.14em',
                      }}
                    >
                      GIT REPOSITORY URL (OPTIONAL)
                    </label>
                    <input
                      className="hu-input"
                      value={newRepoUrl}
                      onChange={(e) => setNewRepoUrl(e.target.value)}
                      placeholder="https://github.com/..."
                    />
                    <div style={{ marginTop: '14px' }}>
                      <MetallicButton type="submit" disabled={setupBusy}>
                        {setupBusy ? 'CREATING TEAM...' : 'CREATE TEAM & GENERATE CODE'}
                      </MetallicButton>
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleJoinTeamSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '460px' }}
              >
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.62rem',
                      color: '#99969A',
                      marginBottom: '6px',
                      letterSpacing: '0.14em',
                    }}
                  >
                    ENTER TEAM CODE FROM YOUR TEAM LEAD
                  </label>
                  <input
                    className="hu-input"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. HU27-VORTE-A4F1"
                    required
                  />
                </div>
                <div style={{ fontSize: '0.68rem', color: '#99969A', lineHeight: 1.5 }}>
                  Ask your team lead for the backend-generated Team Code (or check your Gmail invite). Each team supports up to 4 members.
                </div>
                <div>
                  <MetallicButton type="submit" disabled={setupBusy}>
                    {setupBusy ? 'JOINING TEAM...' : 'JOIN TEAM'}
                  </MetallicButton>
                </div>
              </form>
            )}

            {setupError && <div style={{ fontSize: '0.72rem', color: '#FCA5A5' }}>{setupError}</div>}
          </div>
        </MetallicCard>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="MY TEAM COMMAND"
        subtitle={`${team.teamCode} // ${team.tableNumber} // MENTOR: ${team.mentorAssigned}`}
        icon={<IconTeam size={17} color="#E11D38" />}
        headerRight={<StatusIndicator label={`${team.members.length} / ${team.maxMembers} MEMBERS`} tone="active" />}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '12px 14px',
            marginBottom: '16px',
            background: 'rgba(48, 0, 9, 0.36)',
            border: '1px solid rgba(225, 29, 56, 0.42)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
              TEAM JOIN CODE (SHARE WITH UP TO {team.maxMembers} MEMBERS)
            </div>
            <div
              className="hu-metallic-text hu-tabular"
              style={{ fontSize: '1.08rem', fontWeight: 800, letterSpacing: '0.14em', marginTop: '4px' }}
            >
              {team.teamCode}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <MetallicButton type="button" size="sm" variant="secondary" onClick={handleCopyTeamCode}>
              {codeCopied ? 'CODE COPIED' : 'COPY CODE'}
            </MetallicButton>
            {isCurrentUserLeader && team.members.length < team.maxMembers && (
              <a
                href={buildGenericGmailShareUrl(team)}
                target="_blank"
                rel="noopener noreferrer"
                className="hu-btn hu-btn--primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '8px 14px',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textDecoration: 'none',
                }}
              >
                SHARE CODE VIA GMAIL
              </a>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveTeam} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="hu-three-col">
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                TEAM NAME
              </label>
              <input
                className="hu-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!isCurrentUserLeader}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                HACKATHON DOMAIN
              </label>
              <input
                className="hu-input"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                disabled={!isCurrentUserLeader}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                PROJECT CODENAME
              </label>
              <input
                className="hu-input"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                disabled={!isCurrentUserLeader}
                required
              />
            </div>
          </div>

          <div className="hu-two-col">
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                PROJECT BRIEF / ABSTRACT
              </label>
              <textarea
                className="hu-textarea"
                rows={3}
                value={projectSummary}
                onChange={(e) => setProjectSummary(e.target.value)}
                disabled={!isCurrentUserLeader}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                GIT REPOSITORY URL
              </label>
              <input
                className="hu-input"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                disabled={!isCurrentUserLeader}
              />
              <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {isCurrentUserLeader ? (
                  <MetallicButton type="submit" disabled={saving}>
                    {saving ? 'SAVING...' : 'SAVE PROJECT SPEC'}
                  </MetallicButton>
                ) : (
                  <span style={{ fontSize: '0.64rem', color: '#99969A', letterSpacing: '0.08em' }}>
                    Only the Team Lead can edit team specifications or send invites.
                  </span>
                )}
                {feedback && (
                  <span style={{ fontSize: '0.68rem', color: '#D8D2C5', letterSpacing: '0.1em' }}>
                    {feedback}
                  </span>
                )}
              </div>
            </div>
          </div>
        </form>
      </MetallicCard>

      <div className="hu-two-col">
        {team.members.map((m) => (
          <MetallicCard key={m.id} interactive>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <button
                type="button"
                className="hu-avatar-trigger"
                onClick={() => setSelectedMember(m)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  minWidth: 0,
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <img
                  src={m.avatarUrl}
                  alt={m.name}
                  onError={(e) => {
                    e.currentTarget.src = buildDefaultAvatarUrl(m.name, m.isLeader);
                  }}
                  className="hu-avatar-frame"
                  style={{
                    width: '56px',
                    height: '56px',
                    flexShrink: 0,
                    border: m.isLeader ? '2px solid #E11D38' : '1.5px solid rgba(216, 210, 197, 0.42)',
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#D8D2C5' }}>{m.name}</div>
                  <div style={{ fontSize: '0.66rem', color: '#E11D38', marginTop: '3px', letterSpacing: '0.08em' }}>
                    {m.role}
                  </div>
                  <div style={{ fontSize: '0.58rem', color: '#99969A', marginTop: '4px', letterSpacing: '0.1em' }}>
                    VIEW PUBLIC PROFILE
                  </div>
                </div>
              </button>
              <StatusIndicator
                compact
                label={m.isLeader ? 'TEAM LEAD' : m.status}
                tone={m.status === 'Confirmed' ? 'confirmed' : 'pending'}
              />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
              {(Array.isArray(m.skills) ? m.skills : []).map((skill) => (
                <span
                  key={skill}
                  style={{
                    fontSize: '0.58rem',
                    padding: '3px 8px',
                    background: 'rgba(181, 18, 42, 0.14)',
                    border: '1px solid rgba(181, 18, 42, 0.4)',
                    color: '#D8D2C5',
                    letterSpacing: '0.08em',
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
          </MetallicCard>
        ))}
      </div>

      {/* Public Team Member Profile Modal (No Private Account Fields Exposed) */}
      {selectedMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Public profile for ${selectedMember.name}`}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
            background: 'rgba(5, 5, 6, 0.84)',
            backdropFilter: 'blur(6px)',
          }}
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="hu-card hu-card--featured"
            style={{ width: 'min(100%, 460px)', padding: '22px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <img
                  src={selectedMember.avatarUrl}
                  alt={selectedMember.name}
                  onError={(e) => {
                    e.currentTarget.src = buildDefaultAvatarUrl(selectedMember.name, selectedMember.isLeader);
                  }}
                  className="hu-avatar-frame"
                  style={{
                    width: '72px',
                    height: '72px',
                    border: '2px solid #E11D38',
                    boxShadow: '0 0 18px rgba(225, 29, 56, 0.4)',
                  }}
                />
                <div>
                  <div className="hu-metallic-text" style={{ fontSize: '1.08rem', fontWeight: 800 }}>
                    {selectedMember.name}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#E11D38', marginTop: '3px', letterSpacing: '0.1em' }}>
                    {selectedMember.role}
                  </div>
                  <div style={{ marginTop: '6px' }}>
                    <StatusIndicator
                      compact
                      label={selectedMember.isLeader ? 'TEAM LEAD' : selectedMember.status}
                      tone={selectedMember.status === 'Confirmed' ? 'confirmed' : 'pending'}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                aria-label="Close teammate profile"
                style={{
                  background: 'rgba(181, 18, 42, 0.16)',
                  border: '1px solid rgba(181, 18, 42, 0.45)',
                  color: '#D8D2C5',
                  width: '30px',
                  height: '30px',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <IconClose size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px', fontSize: '0.72rem' }}>
              {selectedMember.college && (
                <div>
                  <span style={{ color: '#99969A', fontSize: '0.6rem', letterSpacing: '0.12em' }}>INSTITUTION: </span>
                  <span style={{ color: '#D8D2C5' }}>{selectedMember.college}</span>
                </div>
              )}
              {selectedMember.branch && (
                <div>
                  <span style={{ color: '#99969A', fontSize: '0.6rem', letterSpacing: '0.12em' }}>TRACK / BRANCH: </span>
                  <span style={{ color: '#D8D2C5' }}>{selectedMember.branch}</span>
                </div>
              )}
              {(() => {
                const safeGithub = getSafeExternalUrl(selectedMember.github);
                if (!safeGithub) return null;
                return (
                  <div>
                    <span style={{ color: '#99969A', fontSize: '0.6rem', letterSpacing: '0.12em' }}>GITHUB: </span>
                    <a
                      href={safeGithub}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#E11D38', textDecoration: 'underline' }}
                    >
                      {safeGithub}
                    </a>
                  </div>
                );
              })()}
              {selectedMember.bio && (
                <p style={{ margin: '4px 0 0', color: 'rgba(216,210,197,0.82)', lineHeight: 1.5 }}>
                  {selectedMember.bio}
                </p>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                {(Array.isArray(selectedMember.skills) ? selectedMember.skills : []).map((skill) => (
                  <span
                    key={skill}
                    style={{
                      fontSize: '0.58rem',
                      padding: '3px 8px',
                      background: 'rgba(48, 0, 9, 0.7)',
                      border: '1px solid rgba(181, 18, 42, 0.5)',
                      color: '#D8D2C5',
                    }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {isCurrentUserLeader && team.members.length < team.maxMembers && (
        <MetallicCard
          title="INVITE TEAMMATE VIA GMAIL"
          subtitle={`TEAM CODE: ${team.teamCode} // CAPACITY REMAINING: ${team.maxMembers - team.members.length}`}
        >
          <form onSubmit={handleInvite} className="hu-three-col" style={{ alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                MEMBER NAME
              </label>
              <input
                className="hu-input"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Full Name"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                ROLE
              </label>
              <input
                className="hu-input"
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value)}
                placeholder="e.g. Backend Engineer"
              />
            </div>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <input
                type="email"
                className="hu-input"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="teammate@gmail.com"
                required
              />
              <MetallicButton type="submit" disabled={inviting} style={{ flexShrink: 0 }}>
                {inviting ? 'SENDING...' : 'INVITE VIA GMAIL'}
              </MetallicButton>
            </div>
          </form>
          {lastInviteLink && (
            <div
              style={{
                marginTop: '12px',
                padding: '10px 12px',
                background: 'rgba(48, 0, 9, 0.35)',
                border: '1px solid rgba(225, 29, 56, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '0.68rem', color: '#D8D2C5' }}>
                Invite slot reserved for <strong>{lastInviteLink.email}</strong> with Team Code{' '}
                <strong>{team.teamCode}</strong>.
              </span>
              <a
                href={lastInviteLink.gmailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hu-btn hu-btn--primary"
                style={{
                  padding: '6px 12px',
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textDecoration: 'none',
                }}
              >
                OPEN GMAIL COMPOSE →
              </a>
            </div>
          )}
        </MetallicCard>
      )}
    </div>
  );
};
