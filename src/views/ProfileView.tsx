import React, { useRef, useState } from 'react';
import './ProfileView.css';
import type { Participant } from '../types/dashboard';
import { AvatarUploadModal } from '../components/AvatarUploadModal';
import { IconProfile } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';
import { buildDefaultAvatarUrl } from '../utils/avatar';

export interface ProfileViewProps {
  participant: Participant;
  onSaveProfile: (payload: Partial<Participant>) => Promise<void>;
  onUploadAvatar: (blob: Blob) => Promise<void>;
  onDeleteAvatar: () => Promise<void>;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const ProfileView: React.FC<ProfileViewProps> = ({
  participant,
  onSaveProfile,
  onUploadAvatar,
  onDeleteAvatar,
}) => {
  const [form, setForm] = useState({
    name: participant.name,
    role: participant.role,
    email: participant.email,
    phone: participant.phone,
    college: participant.college,
    branch: participant.branch,
    year: participant.year,
    github: participant.github,
    linkedin: participant.linkedin,
    portfolio: participant.portfolio,
    tShirtSize: participant.tShirtSize,
    dietaryPreference: participant.dietaryPreference,
    bio: participant.bio,
  });
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ACCEPTED_TYPES.has(file.type)) {
      setStatusMsg('UNSUPPORTED FORMAT: SELECT JPG, PNG, OR WEBP');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setStatusMsg('FILE TOO LARGE: MAXIMUM ALLOWED SIZE IS 5 MB');
      return;
    }

    setStatusMsg(null);
    setPendingFile(file);
  };

  const handleConfirmAvatar = async (croppedBlob: Blob) => {
    setPhotoBusy(true);
    try {
      await onUploadAvatar(croppedBlob);
      setPendingFile(null);
      setStatusMsg('PROFILE PHOTOGRAPH UPDATED & SYNCED TO TEAM');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setPhotoBusy(true);
    setStatusMsg(null);
    try {
      await onDeleteAvatar();
      setStatusMsg('PROFILE PHOTOGRAPH REMOVED — DEFAULT AVATAR RESTORED');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to remove photograph');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleProfilePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const stage = e.currentTarget;
    const bounds = stage.getBoundingClientRect();
    const px = (e.clientX - bounds.left) / Math.max(1, bounds.width);
    const py = (e.clientY - bounds.top) / Math.max(1, bounds.height);
    stage.style.setProperty('--profile-pointer-x', `${px * 100}%`);
    stage.style.setProperty('--profile-pointer-y', `${py * 100}%`);

    const panel = stage.querySelector<HTMLElement>('.profile-3d-panel');
    if (panel) {
      const card = panel.getBoundingClientRect();
      const cx = (e.clientX - card.left) / Math.max(1, card.width) - 0.5;
      const cy = (e.clientY - card.top) / Math.max(1, card.height) - 0.5;
      panel.style.setProperty('--profile-tilt-x', `${cx * 3.2}deg`);
      panel.style.setProperty('--profile-tilt-y', `${cy * -2.4}deg`);
      panel.classList.add('profile-pointer-active');
    }
  };

  const handleProfilePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = e.currentTarget;
    const panel = stage.querySelector<HTMLElement>('.profile-3d-panel');
    if (panel) {
      panel.style.setProperty('--profile-tilt-x', '0deg');
      panel.style.setProperty('--profile-tilt-y', '0deg');
      panel.classList.remove('profile-pointer-active');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await onSaveProfile(form);
      setStatusMsg('PROFILE RECORD SYNCED TO SERVER');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="profile-3d-stage"
      onPointerMove={handleProfilePointerMove}
      onPointerLeave={handleProfilePointerLeave}
      style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}
    >
      <div className="profile-3d-orbit profile-3d-orbit--one" aria-hidden="true" />
      <div className="profile-3d-orbit profile-3d-orbit--two" aria-hidden="true" />
      <MetallicCard
        className="profile-3d-panel"
        interactive
        featured
        title="MY PROFILE"
        subtitle={`PARTICIPANT ID: ${participant.id}`}
        icon={<IconProfile size={17} color="#E11D38" />}
        headerRight={<StatusIndicator label={participant.checkInStatus} tone="confirmed" />}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap', marginBottom: '18px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <img
              src={participant.avatarUrl}
              alt={participant.name}
              onError={(e) => {
                e.currentTarget.src = buildDefaultAvatarUrl(participant.name, true);
              }}
              className="hu-avatar-frame"
              style={{
                width: '84px',
                height: '84px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid #E11D38',
                boxShadow: '0 0 18px rgba(181, 18, 42, 0.4)',
              }}
            />
          </div>

          <div style={{ flex: 1, minWidth: '220px' }}>
            <div className="hu-metallic-text" style={{ fontSize: '1.2rem', fontWeight: 800, letterSpacing: '0.1em' }}>
              {participant.name}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#E11D38', marginTop: '4px', letterSpacing: '0.12em' }}>
              {participant.role}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', alignItems: 'center' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleSelectFile}
                style={{ display: 'none' }}
              />
              <MetallicButton
                type="button"
                size="sm"
                variant="secondary"
                disabled={photoBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                {participant.hasCustomAvatar ? 'REPLACE PHOTO' : 'UPLOAD PHOTO'}
              </MetallicButton>
              {participant.hasCustomAvatar && (
                <MetallicButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={photoBusy}
                  onClick={() => void handleRemoveAvatar()}
                >
                  REMOVE PHOTO
                </MetallicButton>
              )}
              <span style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.08em' }}>
                JPG / PNG / WEBP · MAX 5 MB
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
              {participant.skills.map((skill) => (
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

        <AvatarUploadModal
          file={pendingFile}
          onCancel={() => setPendingFile(null)}
          onConfirm={handleConfirmAvatar}
        />

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="hu-three-col">
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                FULL NAME
              </label>
              <input
                className="hu-input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                ROLE DESIGNATION
              </label>
              <input
                className="hu-input"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                PHONE NUMBER
              </label>
              <input
                className="hu-input"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          </div>

          <div className="hu-three-col">
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                INSTITUTION / COLLEGE
              </label>
              <input
                className="hu-input"
                value={form.college}
                onChange={(e) => setForm((f) => ({ ...f, college: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                DEPARTMENT / BRANCH
              </label>
              <input
                className="hu-input"
                value={form.branch}
                onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                ACADEMIC YEAR
              </label>
              <input
                className="hu-input"
                value={form.year}
                onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
              />
            </div>
          </div>

          <div className="hu-three-col">
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                GITHUB URL
              </label>
              <input
                className="hu-input"
                value={form.github}
                onChange={(e) => setForm((f) => ({ ...f, github: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                T-SHIRT SIZE
              </label>
              <select
                className="hu-select"
                value={form.tShirtSize}
                onChange={(e) =>
                  setForm((f) => ({ ...f, tShirtSize: e.target.value as Participant['tShirtSize'] }))
                }
              >
                {(['S', 'M', 'L', 'XL', 'XXL'] as const).map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                DIETARY PREFERENCE
              </label>
              <select
                className="hu-select"
                value={form.dietaryPreference}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    dietaryPreference: e.target.value as Participant['dietaryPreference'],
                  }))
                }
              >
                {(['Veg', 'Non-Veg', 'Vegan', 'Jain'] as const).map((diet) => (
                  <option key={diet} value={diet}>
                    {diet}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
              BIO / HACKER MANIFESTO
            </label>
            <textarea
              className="hu-textarea"
              rows={3}
              value={form.bio}
              onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <MetallicButton type="submit" disabled={saving}>
              {saving ? 'SYNCING...' : 'UPDATE PROFILE'}
            </MetallicButton>
            {statusMsg && (
              <span style={{ fontSize: '0.7rem', color: '#D8D2C5', letterSpacing: '0.1em' }}>
                {statusMsg}
              </span>
            )}
          </div>
        </form>
      </MetallicCard>
    </div>
  );
};
