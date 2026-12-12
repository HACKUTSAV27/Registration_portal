import React, { useState } from 'react';
import type { ContactTicket, OrganizerContact, ParticipantRequest } from '../types/dashboard';
import { IconContact } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';

export interface ContactViewProps {
  organizers: OrganizerContact[];
  tickets: ContactTicket[];
  requests?: ParticipantRequest[];
  onSubmitTicket: (payload: { subject: string; category: string; message: string }) => Promise<void>;
  onSubmitRequest?: (payload: { category: string; message: string }) => Promise<void>;
}

export const ContactView: React.FC<ContactViewProps> = ({
  organizers,
  tickets,
  requests = [],
  onSubmitTicket,
  onSubmitRequest,
}) => {
  const [mode, setMode] = useState<'message' | 'request'>('message');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Technical');
  const [reqCategory, setReqCategory] = useState('Registration Issue');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFeedback(null);
    try {
      if (mode === 'request' && onSubmitRequest) {
        await onSubmitRequest({ category: reqCategory, message });
        setMessage('');
        setFeedback('OFFICIAL REQUEST LOGGED TO ADMIN QUEUE');
      } else {
        await onSubmitTicket({ subject, category, message });
        setSubject('');
        setMessage('');
        setFeedback('DISPATCHED TO ORGANIZER COMMAND DESK');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Dispatch failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="hu-three-col">
        {organizers.map((org) => (
          <MetallicCard key={org.email} interactive title={org.name} subtitle={org.role}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.72rem' }}>
              <div className="hu-tabular" style={{ color: '#D8D2C5', fontWeight: 700 }}>
                {org.phone}
              </div>
              <div style={{ color: 'var(--hu-crimson-bright)' }}>{org.email}</div>
              <div style={{ fontSize: '0.62rem', color: '#99969A', letterSpacing: '0.1em' }}>
                ACTIVE: {org.availability}
              </div>
            </div>
          </MetallicCard>
        ))}
      </div>

      <div className="hu-two-col">
        <MetallicCard
          featured
          title={mode === 'message' ? 'CONTACT ORGANIZERS' : 'SUBMIT OFFICIAL REQUEST'}
          subtitle="DIRECT COMMAND CHANNEL"
          icon={<IconContact size={17} color="var(--hu-crimson-bright)" />}
          headerRight={
            onSubmitRequest && (
              <div style={{ display: 'flex', gap: '6px' }}>
                <MetallicButton
                  type="button"
                  size="sm"
                  variant={mode === 'message' ? 'primary' : 'ghost'}
                  onClick={() => setMode('message')}
                >
                  MESSAGE
                </MetallicButton>
                <MetallicButton
                  type="button"
                  size="sm"
                  variant={mode === 'request' ? 'primary' : 'ghost'}
                  onClick={() => setMode('request')}
                >
                  REQUEST
                </MetallicButton>
              </div>
            )
          }
        >
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {mode === 'message' ? (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                    CATEGORY
                  </label>
                  <select className="hu-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="Technical">Technical / Hardware</option>
                    <option value="Registration">Registration</option>
                    <option value="Payment">Payment</option>
                    <option value="Accommodation">Accommodation / Logistics</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                    SUBJECT
                  </label>
                  <input
                    className="hu-input"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief issue summary"
                    required
                  />
                </div>
              </>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                  REQUEST CATEGORY
                </label>
                <select className="hu-select" value={reqCategory} onChange={(e) => setReqCategory(e.target.value)}>
                  <option value="Registration Issue">Registration Issue</option>
                  <option value="Team Change">Team Change</option>
                  <option value="Profile Correction">Profile Correction</option>
                  <option value="Payment Query">Payment Query</option>
                  <option value="General Request">General Request</option>
                </select>
              </div>
            )}
            <div>
              <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
                MESSAGE
              </label>
              <textarea
                className="hu-textarea"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your request for the organizing team..."
                required
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <MetallicButton type="submit" disabled={sending}>
                {sending ? 'TRANSMITTING...' : 'SEND TRANSMISSION'}
              </MetallicButton>
              {feedback && (
                <span style={{ fontSize: '0.68rem', color: '#D8D2C5', letterSpacing: '0.08em' }}>
                  {feedback}
                </span>
              )}
            </div>
          </form>
        </MetallicCard>

        <MetallicCard
          title={mode === 'message' ? 'ACTIVE SUPPORT TICKETS' : 'SUBMITTED REQUESTS'}
          subtitle={mode === 'message' ? `${tickets.length} LOGGED MESSAGES` : `${requests.length} LOGGED REQUESTS`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {mode === 'message'
              ? tickets.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: '12px 14px',
                      background: 'rgba(10, 6, 8, 0.72)',
                      border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.3)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span className="hu-tabular" style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                        {t.id} // {t.category.toUpperCase()}
                      </span>
                      <StatusIndicator
                        compact
                        label={t.status}
                        tone={t.status === 'Responded' || t.status === 'Resolved' ? 'confirmed' : 'pending'}
                      />
                    </div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#D8D2C5', marginTop: '6px' }}>
                      {t.subject}
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '0.7rem', color: 'rgba(216,210,197,0.78)' }}>
                      {t.message}
                    </p>
                    {t.reply && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px 10px',
                          background: 'rgba(var(--hu-panel-tint-rgb), 0.45)',
                          borderLeft: '2px solid var(--hu-crimson-bright)',
                          fontSize: '0.68rem',
                          color: '#D8D2C5',
                        }}
                      >
                        <strong>COMMAND REPLY:</strong> {t.reply}
                      </div>
                    )}
                  </div>
                ))
              : requests.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      padding: '12px 14px',
                      background: 'rgba(10, 6, 8, 0.72)',
                      border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.3)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span className="hu-tabular" style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                        {r.id} // {r.category.toUpperCase()}
                      </span>
                      <StatusIndicator
                        compact
                        label={r.status}
                        tone={
                          r.status === 'Resolved'
                            ? 'confirmed'
                            : r.status === 'Rejected'
                            ? 'rejected'
                            : 'pending'
                        }
                      />
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: '0.72rem', color: '#D8D2C5' }}>{r.message}</p>
                    {r.adminNote && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '7px 10px',
                          background: 'rgba(var(--hu-panel-tint-rgb), 0.45)',
                          borderLeft: '2px solid var(--hu-crimson-bright)',
                          fontSize: '0.66rem',
                          color: '#D8D2C5',
                        }}
                      >
                        <strong>ADMIN NOTE:</strong> {r.adminNote}
                      </div>
                    )}
                  </div>
                ))}
          </div>
        </MetallicCard>
      </div>
    </div>
  );
};
