import React, { useState } from 'react';
import { IconContact, IconRequests } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { ContactTicket, ParticipantRequest } from '../../types/dashboard';

export interface AdminRequestsViewProps {
  requests: ParticipantRequest[];
  onUpdateRequest: (
    id: string,
    payload: { status?: ParticipantRequest['status']; adminNote?: string }
  ) => Promise<void>;
}

export const AdminRequestsView: React.FC<AdminRequestsViewProps> = ({
  requests,
  onUpdateRequest,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<ParticipantRequest['status']>('Under Review');
  const [adminNote, setAdminNote] = useState('');

  return (
    <MetallicCard featured title="PARTICIPANT REQUESTS" subtitle={`${requests.length} LOGGED REQUESTS`} icon={<IconRequests size={17} color="var(--hu-crimson-bright)" />}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {requests.map((r) => (
          <div key={r.id} style={{ padding: '14px', background: 'rgba(9,6,8,0.74)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.34)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <span className="hu-tabular" style={{ fontSize: '0.64rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                {r.id} // {r.category.toUpperCase()} · {r.participantName} ({r.participantId}) — {r.teamName}
              </span>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <StatusIndicator
                  compact
                  label={r.status}
                  tone={r.status === 'Resolved' ? 'confirmed' : r.status === 'Rejected' ? 'rejected' : 'pending'}
                />
                <MetallicButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSelectedId(selectedId === r.id ? null : r.id);
                    setStatus(r.status);
                    setAdminNote(r.adminNote ?? '');
                  }}
                >
                  MANAGE
                </MetallicButton>
              </div>
            </div>
            <p style={{ margin: '8px 0 4px', fontSize: '0.76rem', color: '#D8D2C5' }}>{r.message}</p>
            <div style={{ fontSize: '0.6rem', color: '#99969A' }}>SUBMITTED: {r.submittedAt}</div>
            {r.adminNote && (
              <div style={{ marginTop: '6px', padding: '7px 10px', background: 'rgba(var(--hu-panel-tint-rgb),0.45)', borderLeft: '2px solid var(--hu-crimson-bright)', fontSize: '0.68rem', color: '#D8D2C5' }}>
                <strong>ADMIN NOTE:</strong> {r.adminNote}
              </div>
            )}

            {selectedId === r.id && (
              <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(153,150,154,0.2)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div className="hu-two-col" style={{ gap: '10px' }}>
                  <select className="hu-select" value={status} onChange={(e) => setStatus(e.target.value as ParticipantRequest['status'])}>
                    <option value="New">New</option>
                    <option value="Under Review">Under Review</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                  <input className="hu-input" value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="Resolution / review note" />
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <MetallicButton
                    size="sm"
                    onClick={async () => {
                      await onUpdateRequest(r.id, { status, adminNote });
                      setSelectedId(null);
                    }}
                  >
                    SAVE DECISION
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setSelectedId(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </MetallicCard>
  );
};

export interface AdminContactsViewProps {
  messages: ContactTicket[];
  onUpdateMessage: (
    id: string,
    payload: { read?: boolean; status?: ContactTicket['status']; reply?: string }
  ) => Promise<void>;
}

export const AdminContactsView: React.FC<AdminContactsViewProps> = ({
  messages,
  onUpdateMessage,
}) => {
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [nextStatus, setNextStatus] = useState<ContactTicket['status']>('Responded');

  return (
    <MetallicCard featured title="CONTACT MESSAGES" subtitle={`${messages.filter((m) => !m.read).length} UNREAD INQUIRIES`} icon={<IconContact size={17} color="var(--hu-crimson-bright)" />}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              padding: '14px',
              background: m.read ? 'rgba(9,6,8,0.74)' : 'rgba(var(--hu-panel-tint-rgb),0.45)',
              border: m.read ? '1px solid rgba(153,150,154,0.2)' : '1px solid rgba(var(--hu-accent-rgb),0.62)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <span className="hu-tabular" style={{ fontSize: '0.64rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                  {m.id} // {m.senderName ?? 'PARTICIPANT'} ({m.participantId ?? 'N/A'}) · TEAM: {m.teamName ?? 'N/A'}
                </span>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#D8D2C5', marginTop: '4px' }}>
                  {!m.read && <span style={{ color: 'var(--hu-crimson-bright)', marginRight: '6px' }}>●</span>}
                  {m.subject}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <StatusIndicator compact label={m.status} tone={m.status === 'Resolved' || m.status === 'Responded' ? 'confirmed' : 'pending'} />
                <MetallicButton
                  size="sm"
                  variant="ghost"
                  onClick={() => void onUpdateMessage(m.id, { read: !m.read })}
                >
                  {m.read ? 'MARK UNREAD' : 'MARK READ'}
                </MetallicButton>
                <MetallicButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setReplyingId(replyingId === m.id ? null : m.id);
                    setReplyText(m.reply ?? '');
                    setNextStatus(m.status === 'Open' ? 'Responded' : m.status);
                  }}
                >
                  RESPOND
                </MetallicButton>
              </div>
            </div>
            <p style={{ margin: '6px 0 4px', fontSize: '0.74rem', color: 'rgba(216,210,197,0.85)' }}>{m.message}</p>
            <div style={{ fontSize: '0.6rem', color: '#99969A' }}>RECEIVED: {m.createdAt}</div>

            {m.reply && (
              <div style={{ marginTop: '8px', padding: '8px 10px', background: 'rgba(var(--hu-panel-tint-rgb),0.45)', borderLeft: '2px solid var(--hu-crimson-bright)', fontSize: '0.68rem', color: '#D8D2C5' }}>
                <strong>REPLY SENT:</strong> {m.reply}
              </div>
            )}

            {replyingId === m.id && (
              <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(153,150,154,0.2)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div className="hu-two-col" style={{ gap: '10px' }}>
                  <select className="hu-select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value as ContactTicket['status'])}>
                    <option value="Open">Open</option>
                    <option value="Responded">Responded</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                  <input className="hu-input" value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Type official reply to participant..." />
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <MetallicButton
                    size="sm"
                    onClick={async () => {
                      await onUpdateMessage(m.id, { status: nextStatus, reply: replyText, read: true });
                      setReplyingId(null);
                    }}
                  >
                    SAVE &amp; MARK READ
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setReplyingId(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </MetallicCard>
  );
};
