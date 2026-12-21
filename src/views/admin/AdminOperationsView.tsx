import React, { useState } from 'react';
import { IconAnnouncements, IconCalendar } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { Announcement, ScheduleItem } from '../../types/dashboard';

export interface AdminScheduleViewProps {
  schedule: ScheduleItem[];
  onCreate: (payload: Omit<ScheduleItem, 'id' | 'bookmarked'>) => Promise<void>;
  onUpdate: (id: string, payload: Partial<ScheduleItem>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const AdminScheduleView: React.FC<AdminScheduleViewProps> = ({
  schedule,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [form, setForm] = useState({
    day: 'DAY 01',
    dateLabel: '19 FEB 2027',
    time: '02:00 PM',
    endTime: '03:00 PM',
    title: '',
    description: '',
    venue: '',
    category: 'Coding' as ScheduleItem['category'],
    progress: 'upcoming' as ScheduleItem['progress'],
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      await onUpdate(editingId, form);
      setEditingId(null);
    } else {
      await onCreate(form);
    }
    setForm({
      day: 'DAY 01',
      dateLabel: '19 FEB 2027',
      time: '02:00 PM',
      endTime: '03:00 PM',
      title: '',
      description: '',
      venue: '',
      category: 'Coding',
      progress: 'upcoming',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title={editingId ? 'EDIT SCHEDULE EVENT' : 'ADD SCHEDULE EVENT'}
        subtitle="CHANGES SYNC IMMEDIATELY TO PARTICIPANT & HACKCREW DASHBOARDS"
        icon={<IconCalendar size={17} color="var(--hu-crimson-bright)" />}
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="hu-three-col">
            <input className="hu-input" value={form.day} onChange={(e) => setForm((f) => ({ ...f, day: e.target.value }))} placeholder="Day (e.g. DAY 01)" required />
            <input className="hu-input" value={form.dateLabel} onChange={(e) => setForm((f) => ({ ...f, dateLabel: e.target.value }))} placeholder="Date (e.g. 19 FEB 2027)" required />
            <div className="hu-two-col" style={{ gap: '8px' }}>
              <input className="hu-input" value={form.time} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} placeholder="Start Time" required />
              <input className="hu-input" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} placeholder="End Time" />
            </div>
          </div>
          <div className="hu-three-col">
            <input className="hu-input" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Activity Title" required />
            <input className="hu-input" value={form.venue} onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))} placeholder="Location / Venue" required />
            <div className="hu-two-col" style={{ gap: '8px' }}>
              <select className="hu-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as ScheduleItem['category'] }))}>
                {(['Check-In', 'Ceremony', 'Coding', 'Mentoring', 'Judging', 'Break'] as const).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select className="hu-select" value={form.progress} onChange={(e) => setForm((f) => ({ ...f, progress: e.target.value as ScheduleItem['progress'] }))}>
                <option value="upcoming">upcoming</option>
                <option value="next">next</option>
                <option value="completed">completed</option>
              </select>
            </div>
          </div>
          <textarea className="hu-textarea" rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Description" />
          <div style={{ display: 'flex', gap: '8px' }}>
            <MetallicButton type="submit">{editingId ? 'SAVE EVENT' : 'ADD EVENT'}</MetallicButton>
            {editingId && (
              <MetallicButton type="button" variant="ghost" onClick={() => setEditingId(null)}>
                CANCEL EDIT
              </MetallicButton>
            )}
          </div>
        </form>
      </MetallicCard>

      <MetallicCard title="MASTER EVENT SCHEDULE" subtitle={`${schedule.length} TIMELINE EVENTS`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {schedule.map((s) => (
            <div key={s.id} style={{ padding: '12px 14px', background: 'var(--hu-well-bg)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div className="hu-tabular" style={{ fontSize: '0.64rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                    {s.day} // {s.dateLabel} // {s.time}{s.endTime ? ` – ${s.endTime}` : ''} · {s.venue}
                  </div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#D8D2C5', marginTop: '3px' }}>{s.title}</div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <StatusIndicator compact label={s.progress} tone={s.progress === 'next' ? 'active' : s.progress === 'completed' ? 'confirmed' : 'pending'} />
                  <MetallicButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingId(s.id);
                      setForm({
                        day: s.day,
                        dateLabel: s.dateLabel,
                        time: s.time,
                        endTime: s.endTime ?? '',
                        title: s.title,
                        description: s.description,
                        venue: s.venue,
                        category: s.category,
                        progress: s.progress,
                      });
                    }}
                  >
                    EDIT
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmDeleteId(s.id)}>
                    DELETE
                  </MetallicButton>
                </div>
              </div>
              {confirmDeleteId === s.id && (
                <div style={{ marginTop: '10px', padding: '10px', background: 'rgba(var(--hu-panel-tint-rgb),0.7)', border: '1px solid var(--hu-crimson-bright)', display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.66rem', color: '#F3EFE8' }}>DELETE &quot;{s.title}&quot;?</span>
                  <MetallicButton size="sm" onClick={async () => { await onDelete(s.id); setConfirmDeleteId(null); }}>
                    CONFIRM DELETE
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              )}
            </div>
          ))}
        </div>
      </MetallicCard>
    </div>
  );
};

export interface AdminAnnouncementsViewProps {
  announcements: Announcement[];
  onCreate: (payload: { title: string; message: string; priority: string; category: string }) => Promise<void>;
  onUpdate: (id: string, payload: Partial<Announcement>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const AdminAnnouncementsView: React.FC<AdminAnnouncementsViewProps> = ({
  announcements,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('normal');
  const [category, setCategory] = useState('COMMAND');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      await onUpdate(editingId, { title, message, priority: priority as Announcement['priority'], category });
      setEditingId(null);
    } else {
      await onCreate({ title, message, priority, category });
    }
    setTitle('');
    setMessage('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title={editingId ? 'EDIT ANNOUNCEMENT' : 'PUBLISH ANNOUNCEMENT'}
        subtitle="BROADCASTS TO PARTICIPANT & HACKCREW DASHBOARDS"
        icon={<IconAnnouncements size={17} color="var(--hu-crimson-bright)" />}
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="hu-three-col">
            <input className="hu-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Announcement Headline" required />
            <input className="hu-input" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (e.g. TIMELINE)" required />
            <select className="hu-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="normal">Normal</option>
              <option value="update">Update</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <textarea className="hu-textarea" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Announcement message body..." required />
          <div style={{ display: 'flex', gap: '8px' }}>
            <MetallicButton type="submit">{editingId ? 'UPDATE BROADCAST' : 'PUBLISH BROADCAST'}</MetallicButton>
            {editingId && (
              <MetallicButton type="button" variant="ghost" onClick={() => { setEditingId(null); setTitle(''); setMessage(''); }}>
                CANCEL
              </MetallicButton>
            )}
          </div>
        </form>
      </MetallicCard>

      <MetallicCard title="PUBLISHED ANNOUNCEMENTS" subtitle={`${announcements.length} ACTIVE BROADCASTS`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {announcements.map((a) => (
            <div key={a.id} style={{ padding: '12px 14px', background: 'var(--hu-well-bg)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <StatusIndicator compact label={a.category} tone={a.priority === 'critical' ? 'active' : a.priority === 'update' ? 'pending' : 'confirmed'} />
                  <span style={{ fontSize: '0.62rem', color: '#99969A' }}>{a.timestamp}</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <MetallicButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingId(a.id);
                      setTitle(a.title);
                      setMessage(a.message);
                      setPriority(a.priority);
                      setCategory(a.category);
                    }}
                  >
                    EDIT
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmDeleteId(a.id)}>
                    REMOVE
                  </MetallicButton>
                </div>
              </div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#D8D2C5', marginTop: '6px' }}>{a.title}</div>
              <p style={{ margin: '4px 0 0', fontSize: '0.72rem', color: 'rgba(216,210,197,0.82)' }}>{a.message}</p>

              {confirmDeleteId === a.id && (
                <div style={{ marginTop: '10px', padding: '10px', background: 'rgba(var(--hu-panel-tint-rgb),0.7)', border: '1px solid var(--hu-crimson-bright)', display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.66rem', color: '#F3EFE8' }}>REMOVE ANNOUNCEMENT?</span>
                  <MetallicButton size="sm" onClick={async () => { await onDelete(a.id); setConfirmDeleteId(null); }}>
                    CONFIRM REMOVE
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              )}
            </div>
          ))}
        </div>
      </MetallicCard>
    </div>
  );
};
