import React, { useState } from 'react';
import { IconProfile, IconShield, IconUsers } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { AdminProfile, VolunteerProfile } from '../../types/dashboard';
import { buildDefaultAvatarUrl } from '../../utils/avatar';

export interface AdminVolunteersViewProps {
  volunteers: VolunteerProfile[];
  onCreateVolunteer: (payload: {
    username: string;
    password: string;
    name: string;
    role: string;
    email?: string;
    phone?: string;
    responsibilities?: string;
    shift?: string;
    zone?: string;
  }) => Promise<void>;
  onUpdateVolunteer: (
    id: string,
    payload: Partial<Pick<VolunteerProfile, 'name' | 'role' | 'email' | 'phone' | 'responsibilities' | 'shift' | 'zone' | 'active'>> & {
      action?: 'promote' | 'demote';
    }
  ) => Promise<void>;
  onDeleteVolunteer: (id: string) => Promise<void>;
}

export const AdminVolunteersView: React.FC<AdminVolunteersViewProps> = ({
  volunteers,
  onCreateVolunteer,
  onUpdateVolunteer,
  onDeleteVolunteer,
}) => {
  const [form, setForm] = useState({
    username: '',
    password: '',
    name: '',
    role: '',
    email: '',
    phone: '',
    shift: 'SHIFT A (07:30 AM – 07:30 PM IST)',
    zone: 'MAIN INNOVATION ARENA',
    responsibilities: '',
  });
  const [err, setErr] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editZone, setEditZone] = useState('');
  const [editShift, setEditShift] = useState('');
  const [volSearch, setVolSearch] = useState('');
  const [volFilter, setVolFilter] = useState<'ALL' | 'ACTIVE' | 'DEMOTED'>('ALL');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const activeCount = volunteers.filter((v) => v.active).length;
  const demotedCount = volunteers.length - activeCount;
  const filteredVolunteers = volunteers.filter((v) => {
    const q = volSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      v.name.toLowerCase().includes(q) ||
      v.username.toLowerCase().includes(q) ||
      v.id.toLowerCase().includes(q) ||
      v.zone.toLowerCase().includes(q) ||
      v.email.toLowerCase().includes(q);
    const matchStatus =
      volFilter === 'ALL' || (volFilter === 'ACTIVE' ? v.active : !v.active);
    return matchSearch && matchStatus;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await onCreateVolunteer(form);
      setForm({
        username: '',
        password: '',
        name: '',
        role: '',
        email: '',
        phone: '',
        shift: 'SHIFT A (07:30 AM – 07:30 PM IST)',
        zone: 'MAIN INNOVATION ARENA',
        responsibilities: '',
      });
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to add volunteer');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard featured title="ADD HACKCREW VOLUNTEER" subtitle="PROVISIONS ARGON2ID VOLUNTEER ACCOUNT" icon={<IconUsers size={17} color="var(--hu-crimson-bright)" />}>
        <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="hu-three-col">
            <input className="hu-input" value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} placeholder="Username (e.g. diya.crew)" required />
            <input type="password" className="hu-input" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="Initial Password (min 6 chars)" required />
            <input className="hu-input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Full Name" required />
          </div>
          <div className="hu-three-col">
            <input className="hu-input" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} placeholder="Assigned Crew Role" required />
            <input className="hu-input" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="Email" />
            <input className="hu-input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="Contact Number" />
          </div>
          <div className="hu-two-col">
            <input className="hu-input" value={form.zone} onChange={(e) => setForm((f) => ({ ...f, zone: e.target.value }))} placeholder="Assigned Zone" />
            <input className="hu-input" value={form.shift} onChange={(e) => setForm((f) => ({ ...f, shift: e.target.value }))} placeholder="Assigned Shift" />
          </div>
          <textarea className="hu-textarea" rows={2} value={form.responsibilities} onChange={(e) => setForm((f) => ({ ...f, responsibilities: e.target.value }))} placeholder="Responsibilities (one per line)" />
          {err && <div style={{ fontSize: '0.68rem', color: '#FCA5A5' }}>{err}</div>}
          <div>
            <MetallicButton type="submit">ADD VOLUNTEER</MetallicButton>
          </div>
        </form>
      </MetallicCard>

      <MetallicCard
        featured
        title="VOLUNTEER MONITORING"
        subtitle={`${volunteers.length} TOTAL // ${activeCount} ACTIVE // ${demotedCount} DEMOTED`}
        icon={<IconUsers size={17} color="var(--hu-crimson-bright)" />}
      >
        <div className="hu-two-col">
          <input
            className="hu-input"
            value={volSearch}
            onChange={(e) => setVolSearch(e.target.value)}
            placeholder="Search name, ID, username, zone..."
          />
          <select
            className="hu-select"
            value={volFilter}
            onChange={(e) => setVolFilter(e.target.value as 'ALL' | 'ACTIVE' | 'DEMOTED')}
          >
            <option value="ALL">Status: All Volunteers</option>
            <option value="ACTIVE">Active / Promoted Only</option>
            <option value="DEMOTED">Demoted / Restricted Only</option>
          </select>
        </div>
      </MetallicCard>

      <div className="hu-two-col">
        {filteredVolunteers.map((v) => (
          <MetallicCard key={v.id} interactive>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <img
                  src={v.avatarUrl}
                  alt={v.name}
                  onError={(e) => {
                    e.currentTarget.src = buildDefaultAvatarUrl(v.name, true);
                  }}
                  className="hu-avatar-frame"
                  style={{ width: '52px', height: '52px', border: '1.5px solid var(--hu-crimson-bright)' }}
                />
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#D8D2C5' }}>{v.name}</div>
                  <div className="hu-tabular" style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)' }}>{v.id} // {v.username}</div>
                  <div style={{ fontSize: '0.64rem', color: '#99969A' }}>{v.role}</div>
                </div>
              </div>
              <StatusIndicator
                compact
                label={v.active ? 'PROMOTED // ACTIVE' : 'DEMOTED // LANDING ONLY'}
                tone={v.active ? 'confirmed' : 'rejected'}
              />
            </div>

            <div style={{ fontSize: '0.66rem', color: '#99969A', marginTop: '10px', lineHeight: 1.6 }}>
              <div>CONTACT: {v.phone} · {v.email}</div>
              <div>ZONE / SHIFT: {v.zone} · {v.shift}</div>
              <div>
                LAST LOGIN:{' '}
                {v.lastLoginAt
                  ? new Date(v.lastLoginAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
                  : 'Never signed in'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
              <MetallicButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingId(editingId === v.id ? null : v.id);
                  setEditRole(v.role);
                  setEditZone(v.zone);
                  setEditShift(v.shift);
                }}
              >
                EDIT ROLE
              </MetallicButton>
              <MetallicButton
                size="sm"
                variant={v.active ? 'ghost' : 'primary'}
                onClick={() =>
                  void onUpdateVolunteer(v.id, { action: v.active ? 'demote' : 'promote' })
                }
              >
                {v.active ? 'DEMOTE VOLUNTEER' : 'PROMOTE VOLUNTEER'}
              </MetallicButton>
              {confirmRemoveId === v.id ? (
                <>
                  <MetallicButton
                    size="sm"
                    disabled={removingId === v.id}
                    onClick={async () => {
                      setRemovingId(v.id);
                      setErr(null);
                      try {
                        await onDeleteVolunteer(v.id);
                        setConfirmRemoveId(null);
                      } catch (e2) {
                        setErr(e2 instanceof Error ? e2.message : 'Unable to remove volunteer');
                      } finally {
                        setRemovingId(null);
                      }
                    }}
                  >
                    {removingId === v.id ? 'REMOVING...' : 'CONFIRM REMOVE'}
                  </MetallicButton>
                  <MetallicButton
                    size="sm"
                    variant="ghost"
                    disabled={removingId === v.id}
                    onClick={() => setConfirmRemoveId(null)}
                  >
                    CANCEL
                  </MetallicButton>
                </>
              ) : (
                <MetallicButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setConfirmRemoveId(v.id)}
                >
                  REMOVE VOLUNTEER
                </MetallicButton>
              )}
            </div>

            {editingId === v.id && (
              <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input className="hu-input" value={editRole} onChange={(e) => setEditRole(e.target.value)} placeholder="Role" />
                <input className="hu-input" value={editZone} onChange={(e) => setEditZone(e.target.value)} placeholder="Zone" />
                <input className="hu-input" value={editShift} onChange={(e) => setEditShift(e.target.value)} placeholder="Shift" />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <MetallicButton
                    size="sm"
                    onClick={async () => {
                      await onUpdateVolunteer(v.id, { role: editRole, zone: editZone, shift: editShift });
                      setEditingId(null);
                    }}
                  >
                    SAVE ROLE
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              </div>
            )}
          </MetallicCard>
        ))}
      </div>
    </div>
  );
};

export interface AdminProfileViewProps {
  admin: AdminProfile;
  onUpdateProfile: (payload: { name?: string; email?: string; phone?: string }) => Promise<void>;
  onChangePassword: (payload: { currentPassword: string; newPassword: string }) => Promise<void>;
}

export const AdminProfileView: React.FC<AdminProfileViewProps> = ({
  admin,
  onUpdateProfile,
  onChangePassword,
}) => {
  const [name, setName] = useState(admin.name);
  const [email, setEmail] = useState(admin.email);
  const [phone, setPhone] = useState(admin.phone);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passMsg, setPassMsg] = useState<string | null>(null);

  return (
    <div className="hu-two-col">
      <MetallicCard featured title="ADMIN PROFILE" subtitle={`SINGLE ADMIN ACCOUNT · USERNAME: ${admin.username}`} icon={<IconProfile size={17} color="var(--hu-crimson-bright)" />}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onUpdateProfile({ name, email, phone });
            setProfileMsg('ADMIN PROFILE UPDATED');
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>DISPLAY NAME</label>
            <input className="hu-input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>EMAIL</label>
            <input type="email" className="hu-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>CONTACT NUMBER</label>
            <input className="hu-input" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <MetallicButton type="submit">SAVE ADMIN PROFILE</MetallicButton>
            {profileMsg && <span style={{ fontSize: '0.68rem', color: '#D8D2C5' }}>{profileMsg}</span>}
          </div>
        </form>
      </MetallicCard>

      <MetallicCard featured title="ROTATE ADMIN PASSWORD" subtitle="ARGON2ID SECURITY" icon={<IconShield size={17} color="var(--hu-crimson-bright)" />}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPassMsg(null);
            if (newPassword !== confirmPassword) {
              setPassMsg('NEW PASSWORDS DO NOT MATCH');
              return;
            }
            try {
              await onChangePassword({ currentPassword, newPassword });
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              setPassMsg('PASSWORD ROTATED SUCCESSFULLY');
            } catch (err) {
              setPassMsg(err instanceof Error ? err.message : 'Password change failed');
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>CURRENT PASSWORD</label>
            <input type="password" className="hu-input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>NEW PASSWORD (MIN 8 CHARS)</label>
            <input type="password" className="hu-input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>CONFIRM NEW PASSWORD</label>
            <input type="password" className="hu-input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <MetallicButton type="submit">UPDATE PASSWORD</MetallicButton>
            {passMsg && <span style={{ fontSize: '0.68rem', color: '#D8D2C5' }}>{passMsg}</span>}
          </div>
        </form>
      </MetallicCard>
    </div>
  );
};
