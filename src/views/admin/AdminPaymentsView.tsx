import React, { useMemo, useState } from 'react';
import { IconPayment } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { AdminPaymentRecord, PaymentAuditEntry } from '../../types/dashboard';

export interface AdminPaymentsViewProps {
  payments: AdminPaymentRecord[];
  auditLog: PaymentAuditEntry[];
  onUpdatePayment: (id: string, payload: { status: string; evidenceNote: string }) => Promise<void>;
}

export const AdminPaymentsView: React.FC<AdminPaymentsViewProps> = ({
  payments,
  auditLog,
  onUpdatePayment,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState('Verified');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const teams = useMemo(() => Array.from(new Set(payments.map((p) => p.teamName))), [payments]);

  const filtered = payments.filter((p) => {
    const q = search.trim().toLowerCase();
    const mSearch =
      !q ||
      p.id.toLowerCase().includes(q) ||
      p.transactionRef.toLowerCase().includes(q) ||
      p.participantName.toLowerCase().includes(q) ||
      p.participantId.toLowerCase().includes(q);
    const mStatus = statusFilter === 'ALL' || p.status === statusFilter;
    const mTeam = teamFilter === 'ALL' || p.teamName === teamFilter;
    const mDate = !dateFilter || p.date.includes(dateFilter);
    return mSearch && mStatus && mTeam && mDate;
  });

  const totalCollected = filtered
    .filter((p) => p.status === 'Verified')
    .reduce((sum, p) => sum + p.amount, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="PAYMENT HISTORY & RECONCILIATION"
        subtitle={`VERIFIED COLLECTION (FILTERED): INR ${totalCollected.toLocaleString('en-IN')}/-`}
        icon={<IconPayment size={17} color="var(--hu-crimson-bright)" />}
      >
        <div className="hu-three-col" style={{ marginBottom: '16px' }}>
          <input
            className="hu-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Txn ID, UTR, participant..."
          />
          <div className="hu-two-col" style={{ gap: '8px' }}>
            <select className="hu-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">Status: All</option>
              <option value="Verified">Verified</option>
              <option value="Pending">Pending</option>
              <option value="Failed">Failed</option>
              <option value="Rejected">Rejected</option>
              <option value="Refunded">Refunded</option>
            </select>
            <select className="hu-select" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
              <option value="ALL">Team: All</option>
              {teams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <input
            className="hu-input"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            placeholder="Filter date (e.g. 2027-01-12)"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filtered.map((p) => (
            <div key={p.id} style={{ padding: '14px', background: 'var(--hu-well-bg)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.3)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px', alignItems: 'center' }}>
                <div>
                  <div className="hu-tabular" style={{ fontSize: '0.82rem', fontWeight: 800, color: '#D8D2C5' }}>
                    {p.id} // {p.transactionRef} — {p.currency} {p.amount}/-
                  </div>
                  <div style={{ fontSize: '0.64rem', color: 'var(--hu-crimson-bright)', marginTop: '3px' }}>
                    {p.participantName} ({p.participantId}) · TEAM: {p.teamName}
                  </div>
                  <div style={{ fontSize: '0.62rem', color: '#99969A', marginTop: '2px' }}>
                    {p.date} // {p.method} — {p.note}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <StatusIndicator
                    compact
                    label={p.status}
                    tone={p.status === 'Verified' ? 'confirmed' : p.status === 'Rejected' || p.status === 'Failed' ? 'rejected' : 'pending'}
                  />
                  <MetallicButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingId(editingId === p.id ? null : p.id);
                      setNextStatus(p.status);
                      setEvidenceNote('');
                      setErr(null);
                    }}
                  >
                    AUDIT / UPDATE
                  </MetallicButton>
                </div>
              </div>

              {editingId === p.id && (
                <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(153,150,154,0.2)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="hu-two-col" style={{ gap: '10px' }}>
                    <select className="hu-select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      <option value="Verified">Verified</option>
                      <option value="Pending">Pending</option>
                      <option value="Failed">Failed</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Refunded">Refunded</option>
                    </select>
                    <input
                      className="hu-input"
                      value={evidenceNote}
                      onChange={(e) => setEvidenceNote(e.target.value)}
                      placeholder="Required bank/UTR verification evidence note"
                    />
                  </div>
                  {err && <div style={{ fontSize: '0.66rem', color: '#FCA5A5' }}>{err}</div>}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <MetallicButton
                      size="sm"
                      onClick={async () => {
                        try {
                          setErr(null);
                          await onUpdatePayment(p.id, { status: nextStatus, evidenceNote });
                          setEditingId(null);
                        } catch (e) {
                          setErr(e instanceof Error ? e.message : 'Update failed');
                        }
                      }}
                    >
                      CONFIRM AUDIT STATUS
                    </MetallicButton>
                    <MetallicButton size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      CANCEL
                    </MetallicButton>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </MetallicCard>

      <MetallicCard title="PAYMENT AUDIT LOG" subtitle="IMMUTABLE RECONCILIATION TRAIL">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {auditLog.map((a) => (
            <div key={a.id} style={{ padding: '9px 12px', background: 'var(--hu-well-bg)', border: '1px solid rgba(153,150,154,0.16)', fontSize: '0.68rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <strong style={{ color: 'var(--hu-crimson-bright)' }}>{a.paymentId}</strong>: {a.previousStatus} →{' '}
                <strong style={{ color: '#D8D2C5' }}>{a.newStatus}</strong> — {a.evidenceNote}
              </div>
              <span className="hu-tabular" style={{ color: '#99969A', fontSize: '0.6rem' }}>
                {a.adminUsername} · {new Date(a.timestamp).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </MetallicCard>
    </div>
  );
};
