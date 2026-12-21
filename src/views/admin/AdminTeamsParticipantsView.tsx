import React, { useMemo, useState } from 'react';
import { IconClose, IconTeam, IconUsers } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { AdminParticipantRecord, AdminTeamRecord } from '../../types/dashboard';
import { buildDefaultAvatarUrl } from '../../utils/avatar';

export interface AdminTeamsViewProps {
  teams: AdminTeamRecord[];
  onUpdateTeam: (
    id: string,
    payload: { registrationStatus?: 'Confirmed' | 'Pending'; tableNumber?: string; mentorAssigned?: string }
  ) => Promise<void>;
}

export const AdminTeamsView: React.FC<AdminTeamsViewProps> = ({ teams, onUpdateTeam }) => {
  const [search, setSearch] = useState('');
  const [regFilter, setRegFilter] = useState('ALL');
  const [payFilter, setPayFilter] = useState('ALL');
  const [domainFilter, setDomainFilter] = useState('ALL');
  const [selected, setSelected] = useState<AdminTeamRecord | null>(null);

  const [editBay, setEditBay] = useState('');
  const [editMentor, setEditMentor] = useState('');
  const [editReg, setEditReg] = useState<'Confirmed' | 'Pending'>('Confirmed');
  const [confirmSave, setConfirmSave] = useState(false);

  const domains = useMemo(() => Array.from(new Set(teams.map((t) => t.domain))), [teams]);

  const filtered = teams.filter((t) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q) ||
      t.teamCode.toLowerCase().includes(q) ||
      t.projectName.toLowerCase().includes(q);
    const matchesReg = regFilter === 'ALL' || t.registrationStatus === regFilter;
    const matchesPay = payFilter === 'ALL' || t.paymentStatus === payFilter;
    const matchesDomain = domainFilter === 'ALL' || t.domain === domainFilter;
    return matchesSearch && matchesReg && matchesPay && matchesDomain;
  });

  const openDetail = (team: AdminTeamRecord) => {
    setSelected(team);
    setEditBay(team.tableNumber);
    setEditMentor(team.mentorAssigned);
    setEditReg(team.registrationStatus);
    setConfirmSave(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard featured title="REGISTERED TEAMS" subtitle={`${filtered.length} OF ${teams.length} TEAMS`} icon={<IconTeam size={17} color="var(--hu-crimson-bright)" />}>
        <div className="hu-three-col" style={{ marginBottom: '16px' }}>
          <input
            className="hu-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team name, ID, code, project..."
          />
          <div className="hu-two-col" style={{ gap: '8px' }}>
            <select className="hu-select" value={regFilter} onChange={(e) => setRegFilter(e.target.value)}>
              <option value="ALL">Reg: All</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
            </select>
            <select className="hu-select" value={payFilter} onChange={(e) => setPayFilter(e.target.value)}>
              <option value="ALL">Pay: All</option>
              <option value="Verified">Verified</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <select className="hu-select" value={domainFilter} onChange={(e) => setDomainFilter(e.target.value)}>
            <option value="ALL">Domain: All</option>
            {domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="hu-two-col">
          {filtered.map((team) => {
            const leader = team.members.find((m) => m.isLeader) ?? team.members[0];
            return (
              <div
                key={team.id}
                onClick={() => openDetail(team)}
                style={{
                  padding: '15px',
                  background: 'var(--hu-well-bg)',
                  border: '1px solid rgba(var(--hu-accent-deep-rgb),0.34)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span className="hu-tabular" style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                    {team.id} // {team.teamCode}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <StatusIndicator compact label={team.registrationStatus} tone={team.registrationStatus === 'Confirmed' ? 'confirmed' : 'pending'} />
                    <StatusIndicator compact label={team.paymentStatus} tone={team.paymentStatus === 'Verified' ? 'confirmed' : team.paymentStatus === 'Rejected' ? 'rejected' : 'pending'} />
                  </div>
                </div>
                <div className="hu-metallic-text" style={{ fontSize: '1.04rem', fontWeight: 800, marginTop: '6px' }}>
                  {team.name}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#D8D2C5', marginTop: '4px' }}>
                  PROJECT: <strong>{team.projectName}</strong>
                </div>
                <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '3px' }}>
                  DOMAIN: {team.domain}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px', fontSize: '0.62rem', color: '#99969A' }}>
                  <span>LEADER: <strong style={{ color: '#D8D2C5' }}>{leader?.name ?? 'N/A'}</strong></span>
                  <span className="hu-tabular">{team.members.length} MEMBERS · {team.registeredAt}</span>
                </div>
              </div>
            );
          })}
        </div>
      </MetallicCard>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
            background: 'rgba(5,5,6,0.86)',
            backdropFilter: 'blur(6px)',
          }}
        >
          <div className="hu-card hu-card--featured" style={{ width: 'min(100%, 720px)', maxHeight: '90vh', overflowY: 'auto', padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <div className="hu-metallic-text" style={{ fontSize: '1.18rem', fontWeight: 800 }}>{selected.name}</div>
                <div style={{ fontSize: '0.64rem', color: 'var(--hu-crimson-bright)' }}>{selected.id} // {selected.teamCode} // {selected.domain}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close team detail"
                style={{ background: 'rgba(var(--hu-accent-deep-rgb),0.18)', border: '1px solid var(--hu-crimson)', color: '#D8D2C5', width: '32px', height: '32px', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
              >
                <IconClose size={14} />
              </button>
            </div>

            <div style={{ fontSize: '0.74rem', color: '#D8D2C5', lineHeight: 1.55, marginBottom: '14px' }}>
              <strong>{selected.projectName}:</strong> {selected.projectSummary}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {selected.members.map((m) => (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '9px 12px', background: 'var(--hu-well-bg)', border: '1px solid rgba(153,150,154,0.2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <img
                      src={m.avatarUrl}
                      alt={m.name}
                      onError={(e) => {
                        e.currentTarget.src = buildDefaultAvatarUrl(m.name, m.isLeader);
                      }}
                      className="hu-avatar-frame"
                      style={{ width: '42px', height: '42px', border: '1.5px solid var(--hu-crimson-bright)' }}
                    />
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#D8D2C5' }}>{m.name}</div>
                      <div style={{ fontSize: '0.62rem', color: '#99969A' }}>{m.role} · {m.email} · {m.phone}</div>
                    </div>
                  </div>
                  <StatusIndicator compact label={m.isLeader ? 'LEADER' : m.status} tone={m.status === 'Confirmed' ? 'confirmed' : 'pending'} />
                </div>
              ))}
            </div>

            <MetallicCard title="EXPLICIT ADMINISTRATIVE UPDATE (REQUIRES CONFIRMATION)" style={{ padding: '14px' }}>
              <div className="hu-three-col" style={{ gap: '10px', marginBottom: '12px' }}>
                <select className="hu-select" value={editReg} onChange={(e) => setEditReg(e.target.value as 'Confirmed' | 'Pending')}>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Pending">Pending</option>
                </select>
                <input className="hu-input" value={editBay} onChange={(e) => setEditBay(e.target.value)} placeholder="Table / Bay" />
                <input className="hu-input" value={editMentor} onChange={(e) => setEditMentor(e.target.value)} placeholder="Assigned Mentor" />
              </div>
              {confirmSave ? (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <MetallicButton
                    size="sm"
                    onClick={async () => {
                      await onUpdateTeam(selected.id, { registrationStatus: editReg, tableNumber: editBay, mentorAssigned: editMentor });
                      setSelected(null);
                    }}
                  >
                    CONFIRM TEAM UPDATE
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmSave(false)}>
                    CANCEL
                  </MetallicButton>
                </div>
              ) : (
                <MetallicButton size="sm" variant="secondary" onClick={() => setConfirmSave(true)}>
                  APPLY CHANGES
                </MetallicButton>
              )}
            </MetallicCard>
          </div>
        </div>
      )}
    </div>
  );
};

export interface AdminParticipantsViewProps {
  participants: AdminParticipantRecord[];
  onUpdateParticipant: (
    id: string,
    payload: { status?: 'Confirmed' | 'Pending'; checkInStatus?: 'Not Checked In' | 'Pre-Verified' | 'Checked In' }
  ) => Promise<void>;
  onDeleteParticipant: (id: string) => Promise<void>;
}

export const AdminParticipantsView: React.FC<AdminParticipantsViewProps> = ({
  participants,
  onUpdateParticipant,
  onDeleteParticipant,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'id' | 'team'>('id');
  const [selected, setSelected] = useState<AdminParticipantRecord | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const checkedInCount = participants.filter((p) => p.checkInStatus === 'Checked In').length;
  const verifiedPayCount = participants.filter((p) => p.paymentStatus === 'Verified').length;
  const unassignedCount = participants.filter((p) => p.teamId === 'UNASSIGNED').length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants
      .filter((p) => {
        const mSearch =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.teamName.toLowerCase().includes(q);
        const mStatus = statusFilter === 'ALL' || p.registrationStatus === statusFilter;
        return mSearch && mStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'team') return a.teamName.localeCompare(b.teamName);
        return a.id.localeCompare(b.id);
      });
  }, [participants, search, statusFilter, sortBy]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="PARTICIPANT MONITORING & CONTROL"
        subtitle={`${filtered.length} SHOWN // ${participants.length} TOTAL // ${checkedInCount} CHECKED IN // ${verifiedPayCount} PAID // ${unassignedCount} UNASSIGNED`}
        icon={<IconUsers size={17} color="var(--hu-crimson-bright)" />}
      >
        <div className="hu-three-col" style={{ marginBottom: '16px' }}>
          <input
            className="hu-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, email, team..."
          />
          <select className="hu-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Registration: All</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Pending">Pending</option>
          </select>
          <select className="hu-select" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'name' | 'id' | 'team')}>
            <option value="id">Sort by Participant ID</option>
            <option value="name">Sort by Name</option>
            <option value="team">Sort by Team</option>
          </select>
        </div>

        <div className="hu-two-col">
          {filtered.map((p) => (
            <div
              key={p.id}
              onClick={() => setSelected(p)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '12px 14px',
                background: 'var(--hu-well-bg)',
                border: '1px solid rgba(var(--hu-accent-deep-rgb),0.3)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <img
                  src={p.avatarUrl}
                  alt={p.name}
                  onError={(e) => {
                    e.currentTarget.src = buildDefaultAvatarUrl(p.name, true);
                  }}
                  className="hu-avatar-frame"
                  style={{ width: '48px', height: '48px', border: '1.5px solid var(--hu-crimson-bright)', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#D8D2C5' }}>{p.name}</div>
                  <div className="hu-tabular" style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)' }}>{p.id} // {p.teamName}</div>
                  <div style={{ fontSize: '0.6rem', color: '#99969A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.email} · {p.phone}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end' }}>
                <StatusIndicator compact label={p.registrationStatus} tone={p.registrationStatus === 'Confirmed' ? 'confirmed' : 'pending'} />
                <StatusIndicator compact label={p.paymentStatus} tone={p.paymentStatus === 'Verified' ? 'confirmed' : 'pending'} />
              </div>
            </div>
          ))}
        </div>
      </MetallicCard>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', padding: '16px', background: 'rgba(5,5,6,0.86)', backdropFilter: 'blur(6px)' }}
        >
          <div className="hu-card hu-card--featured" style={{ width: 'min(100%, 480px)', padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <img src={selected.avatarUrl} alt={selected.name} className="hu-avatar-frame" style={{ width: '58px', height: '58px', border: '2px solid var(--hu-crimson-bright)' }} />
                <div>
                  <div className="hu-metallic-text" style={{ fontSize: '1.05rem', fontWeight: 800 }}>{selected.name}</div>
                  <div style={{ fontSize: '0.64rem', color: 'var(--hu-crimson-bright)' }}>{selected.id} // {selected.teamName} ({selected.teamId})</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close participant detail"
                style={{ background: 'rgba(var(--hu-accent-deep-rgb),0.18)', border: '1px solid var(--hu-crimson)', color: '#D8D2C5', width: '30px', height: '30px', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
              >
                <IconClose size={14} />
              </button>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#D8D2C5', lineHeight: 1.7 }}>
              <div>EMAIL: {selected.email}</div>
              <div>PHONE: {selected.phone}</div>
              <div>COLLEGE: {selected.college} ({selected.branch})</div>
              <div>CHECK-IN: {selected.checkInStatus}</div>
              <div>
                LAST LOGIN:{' '}
                {selected.lastLoginAt
                  ? new Date(selected.lastLoginAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
                  : 'Never signed in'}
              </div>
            </div>
            {actionErr && (
              <div style={{ marginTop: '8px', fontSize: '0.68rem', color: '#FCA5A5' }}>
                {actionErr}
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
              <MetallicButton
                size="sm"
                onClick={async () => {
                  await onUpdateParticipant(selected.id, { status: 'Confirmed', checkInStatus: 'Checked In' });
                  setSelected(null);
                }}
              >
                MARK CHECKED IN
              </MetallicButton>
              {confirmRemoveId === selected.id ? (
                <>
                  <MetallicButton
                    size="sm"
                    disabled={removingId === selected.id}
                    onClick={async () => {
                      setRemovingId(selected.id);
                      setActionErr(null);
                      try {
                        await onDeleteParticipant(selected.id);
                        setConfirmRemoveId(null);
                        setSelected(null);
                      } catch (err) {
                        setActionErr(err instanceof Error ? err.message : 'Unable to remove participant');
                      } finally {
                        setRemovingId(null);
                      }
                    }}
                  >
                    {removingId === selected.id ? 'REMOVING...' : 'CONFIRM REMOVE'}
                  </MetallicButton>
                  <MetallicButton
                    size="sm"
                    variant="ghost"
                    disabled={removingId === selected.id}
                    onClick={() => setConfirmRemoveId(null)}
                  >
                    CANCEL
                  </MetallicButton>
                </>
              ) : (
                <MetallicButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setConfirmRemoveId(selected.id)}
                >
                  REMOVE PARTICIPANT
                </MetallicButton>
              )}
              <MetallicButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  setConfirmRemoveId(null);
                  setActionErr(null);
                  setSelected(null);
                }}
              >
                CLOSE
              </MetallicButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
