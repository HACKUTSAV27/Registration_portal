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
  onUpdateTeam: (
    payload: Partial<Pick<TeamInfo, 'name' | 'domain' | 'projectName' | 'projectSummary' | 'repoUrl'>>
  ) => Promise<void>;
  onAddMember: (payload: { name: string; role: string; email: string }) => Promise<void>;
}

export const TeamView: React.FC<TeamViewProps> = ({ team, onUpdateTeam, onAddMember }) => {
  const [name, setName] = useState(team.name);
  const [domain, setDomain] = useState(team.domain);
  const [projectName, setProjectName] = useState(team.projectName);
  const [projectSummary, setProjectSummary] = useState(team.projectSummary);
  const [repoUrl, setRepoUrl] = useState(team.repoUrl);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);

  useEffect(() => {
    setName(team.name);
    setDomain(team.domain);
    setProjectName(team.projectName);
    setProjectSummary(team.projectSummary);
    setRepoUrl(team.repoUrl);
  }, [team.name, team.domain, team.projectName, team.projectSummary, team.repoUrl]);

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
    setInviting(true);
    setFeedback(null);
    try {
      await onAddMember({ name: memberName, role: memberRole, email: memberEmail });
      setMemberName('');
      setMemberRole('');
      setMemberEmail('');
      setFeedback('OPERATIVE INVITED TO SQUAD');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to add member');
    } finally {
      setInviting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="MY TEAM COMMAND"
        subtitle={`${team.teamCode} // ${team.tableNumber} // MENTOR: ${team.mentorAssigned}`}
        icon={<IconTeam size={17} color="#E11D38" />}
        headerRight={<StatusIndicator label={`${team.members.length} / ${team.maxMembers} MEMBERS`} tone="active" />}
      >
        <form onSubmit={handleSaveTeam} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="hu-three-col">
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                TEAM NAME
              </label>
              <input className="hu-input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                HACKATHON DOMAIN
              </label>
              <input className="hu-input" value={domain} onChange={(e) => setDomain(e.target.value)} required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                PROJECT CODENAME
              </label>
              <input
                className="hu-input"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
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
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px', letterSpacing: '0.14em' }}>
                GIT REPOSITORY URL
              </label>
              <input className="hu-input" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} />
              <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <MetallicButton type="submit" disabled={saving}>
                  {saving ? 'SAVING...' : 'SAVE PROJECT SPEC'}
                </MetallicButton>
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

      {team.members.length < team.maxMembers && (
        <MetallicCard title="ADD SQUAD OPERATIVE" subtitle={`CAPACITY REMAINING: ${team.maxMembers - team.members.length}`}>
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
                placeholder="email@domain.edu"
                required
              />
              <MetallicButton type="submit" disabled={inviting} style={{ flexShrink: 0 }}>
                {inviting ? 'ADDING...' : 'ADD'}
              </MetallicButton>
            </div>
          </form>
        </MetallicCard>
      )}
    </div>
  );
};
