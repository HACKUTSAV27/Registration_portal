import React, { useEffect, useState } from 'react';
import type { TeamInfo, TeamMember } from '../types/dashboard';
import { IconClose, IconTeam } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';
import { SquadOfferMeter } from '../components/SquadOfferMeter';
import { getTeamFeeBreakdown } from '../utils/teamPricing';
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
  onCancelJoinRequest?: () => Promise<void>;
  onApproveJoinRequest?: (requestId: number) => Promise<void>;
  onRejectJoinRequest?: (requestId: number) => Promise<void>;
  onRemoveMember?: (memberId: string) => Promise<void>;
  onUpdateTeam: (
    payload: Partial<Pick<TeamInfo, 'name' | 'domain' | 'projectName' | 'projectSummary' | 'repoUrl'>>
  ) => Promise<void>;
}

export const TeamView: React.FC<TeamViewProps> = ({
  team,
  currentParticipantId,
  onCreateTeam,
  onJoinTeam,
  onCancelJoinRequest,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onRemoveMember,
  onUpdateTeam,
}) => {
  const isUnassigned = team.id === 'UNASSIGNED' || team.teamCode === 'NO-TEAM';
  const isCurrentUserLeader = currentParticipantId
    ? team.members.some((m) => m.id === currentParticipantId && m.isLeader)
    : true;
  const pendingRequests = team.pendingJoinRequests ?? [];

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
  const [approvalBusyId, setApprovalBusyId] = useState<number | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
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

  const handleCancelPendingJoin = async () => {
    if (!onCancelJoinRequest) return;
    setSetupBusy(true);
    setSetupError(null);
    try {
      await onCancelJoinRequest();
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Unable to cancel join request');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleApproveRequest = async (requestId: number) => {
    if (!onApproveJoinRequest) return;
    setApprovalBusyId(requestId);
    setFeedback(null);
    try {
      await onApproveJoinRequest(requestId);
      setFeedback('MEMBER APPROVED & ADDED TO SQUAD');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to approve request');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleRejectRequest = async (requestId: number) => {
    if (!onRejectJoinRequest) return;
    setApprovalBusyId(requestId);
    setFeedback(null);
    try {
      await onRejectJoinRequest(requestId);
      setFeedback('JOIN REQUEST DECLINED');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to reject request');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!onRemoveMember) return;
    setRemovingId(memberId);
    setFeedback(null);
    try {
      await onRemoveMember(memberId);
      setConfirmRemoveId(null);
      setFeedback('MEMBER REMOVED FROM SQUAD');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to remove member');
    } finally {
      setRemovingId(null);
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

  if (isUnassigned && team.myPendingJoin) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <MetallicCard
          featured
          title="JOIN REQUEST SENT"
          subtitle="AWAITING TEAM LEAD APPROVAL"
          icon={<IconTeam size={17} color="var(--hu-crimson-bright)" />}
          headerRight={<StatusIndicator label="PENDING APPROVAL" tone="pending" />}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              style={{
                padding: '14px',
                background: 'rgba(var(--hu-panel-tint-rgb), 0.36)',
                border: '1px solid rgba(var(--hu-accent-rgb), 0.42)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>
                TARGET SQUAD
              </div>
              <div className="hu-metallic-text" style={{ fontSize: '1.08rem', fontWeight: 800 }}>
                {team.myPendingJoin.teamName}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#D8D2C5' }}>
                Team Code: <strong className="hu-tabular">{team.myPendingJoin.teamCode}</strong>
                {team.myPendingJoin.domain ? ` // ${team.myPendingJoin.domain}` : ''}
              </div>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#99969A', lineHeight: 1.6 }}>
              The team lead has been notified of your request. You will join the team roster once they approve it.
            </div>
            {setupError && <div style={{ fontSize: '0.72rem', color: '#FCA5A5' }}>{setupError}</div>}
            <div>
              <MetallicButton
                type="button"
                variant="secondary"
                disabled={setupBusy}
                onClick={handleCancelPendingJoin}
              >
                {setupBusy ? 'WITHDRAWING...' : 'CANCEL JOIN REQUEST'}
              </MetallicButton>
            </div>
          </div>
        </MetallicCard>
      </div>
    );
  }

  if (isUnassigned) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <MetallicCard
          featured
          title="MY TEAM SETUP"
          subtitle="CREATE A NEW SQUAD OR JOIN AN EXISTING TEAM USING A TEAM CODE"
          icon={<IconTeam size={17} color="var(--hu-crimson-bright)" />}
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
        icon={<IconTeam size={17} color="var(--hu-crimson-bright)" />}
        headerRight={<StatusIndicator label={`${team.members.length} / ${team.maxMembers} MEMBERS`} tone="active" />}
      >
        <SquadOfferMeter
          memberCount={Math.max(1, team.members.length)}
          style={{ marginBottom: '14px' }}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '12px 14px',
            marginBottom: '16px',
            background: 'var(--hu-panel-active-bg)',
            border: '1px solid rgba(var(--hu-accent-rgb), 0.42)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
              TEAM JOIN CODE (1 – {team.maxMembers} MEMBERS · FEE: ₹{getTeamFeeBreakdown(Math.max(1, team.members.length)).totalAmount})
            </div>
            <div
              className="hu-metallic-text hu-tabular"
              style={{ fontSize: '1.08rem', fontWeight: 800, letterSpacing: '0.14em', marginTop: '4px' }}
            >
              {team.teamCode}
            </div>
            <div style={{ fontSize: '0.62rem', color: getTeamFeeBreakdown(Math.max(1, team.members.length)).isFullTeamDiscount ? 'var(--hu-status-confirmed)' : '#99969A', marginTop: '4px' }}>
              {getTeamFeeBreakdown(Math.max(1, team.members.length)).summaryText}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <MetallicButton type="button" size="sm" variant="secondary" onClick={handleCopyTeamCode}>
              {codeCopied ? 'CODE COPIED' : 'COPY CODE'}
            </MetallicButton>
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
                    Only the Team Lead can edit team specifications or approve join requests.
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

      {isCurrentUserLeader && pendingRequests.length > 0 && (
        <MetallicCard
          featured
          title={`JOIN APPROVAL NOTIFICATIONS (${pendingRequests.length})`}
          subtitle="REVIEW TEAMMATES REQUESTING TO JOIN USING YOUR TEAM CODE"
          icon={<IconTeam size={17} color="var(--hu-crimson-bright)" />}
          headerRight={<StatusIndicator label={`${pendingRequests.length} PENDING`} tone="pending" />}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {pendingRequests.map((reqItem) => {
              const busy = approvalBusyId === reqItem.requestId;
              const teamFull = team.members.length >= team.maxMembers;
              return (
                <div
                  key={reqItem.requestId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    padding: '12px 14px',
                    background: 'var(--hu-well-bg)',
                    border: '1px solid rgba(var(--hu-accent-rgb), 0.45)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <img
                      src={reqItem.avatarUrl}
                      alt={reqItem.name}
                      onError={(e) => {
                        e.currentTarget.src = buildDefaultAvatarUrl(reqItem.name, false);
                      }}
                      className="hu-avatar-frame"
                      style={{ width: '48px', height: '48px', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#D8D2C5' }}>
                        {reqItem.name}
                      </div>
                      <div style={{ fontSize: '0.66rem', color: 'var(--hu-crimson-bright)', marginTop: '2px' }}>
                        {reqItem.participantId} // {reqItem.email}
                      </div>
                      {(reqItem.college || reqItem.branch) && (
                        <div style={{ fontSize: '0.62rem', color: '#99969A', marginTop: '2px' }}>
                          {[reqItem.college, reqItem.branch].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <MetallicButton
                      type="button"
                      size="sm"
                      disabled={busy || teamFull}
                      onClick={() => void handleApproveRequest(reqItem.requestId)}
                    >
                      {busy ? 'PROCESSING...' : teamFull ? `TEAM FULL (${team.maxMembers}/${team.maxMembers})` : 'APPROVE'}
                    </MetallicButton>
                    <MetallicButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void handleRejectRequest(reqItem.requestId)}
                    >
                      REJECT
                    </MetallicButton>
                  </div>
                </div>
              );
            })}
          </div>
        </MetallicCard>
      )}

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
                    border: m.isLeader ? '2px solid var(--hu-crimson-bright)' : '1.5px solid rgba(216, 210, 197, 0.42)',
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#D8D2C5' }}>{m.name}</div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--hu-crimson-bright)', marginTop: '3px', letterSpacing: '0.08em' }}>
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
                    background: 'rgba(var(--hu-accent-deep-rgb), 0.14)',
                    border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.4)',
                    color: '#D8D2C5',
                    letterSpacing: '0.08em',
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
            {isCurrentUserLeader && !m.isLeader && onRemoveMember && (
              <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                {confirmRemoveId === m.id ? (
                  <>
                    <MetallicButton
                      type="button"
                      size="sm"
                      disabled={removingId === m.id}
                      onClick={() => void handleRemoveMember(m.id)}
                    >
                      {removingId === m.id ? 'REMOVING...' : 'CONFIRM REMOVE'}
                    </MetallicButton>
                    <MetallicButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={removingId === m.id}
                      onClick={() => setConfirmRemoveId(null)}
                    >
                      CANCEL
                    </MetallicButton>
                  </>
                ) : (
                  <MetallicButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setConfirmRemoveId(m.id)}
                  >
                    REMOVE MEMBER
                  </MetallicButton>
                )}
              </div>
            )}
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
                    border: '2px solid var(--hu-crimson-bright)',
                    boxShadow: '0 0 18px rgba(var(--hu-accent-rgb), 0.4)',
                  }}
                />
                <div>
                  <div className="hu-metallic-text" style={{ fontSize: '1.08rem', fontWeight: 800 }}>
                    {selectedMember.name}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--hu-crimson-bright)', marginTop: '3px', letterSpacing: '0.1em' }}>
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
                  background: 'rgba(var(--hu-accent-deep-rgb), 0.16)',
                  border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.45)',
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
                      style={{ color: 'var(--hu-crimson-bright)', textDecoration: 'underline' }}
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
                      background: 'rgba(var(--hu-panel-tint-rgb), 0.7)',
                      border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.5)',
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

    </div>
  );
};
