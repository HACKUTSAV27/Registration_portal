import React, { useState } from 'react';
import type { PaymentInfo } from '../types/dashboard';
import { IconPayment } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';

export interface PaymentViewProps {
  payment: PaymentInfo;
  onSubmitPayment: (payload: { transactionRef: string; method: string; note?: string }) => Promise<void>;
}

export const PaymentView: React.FC<PaymentViewProps> = ({ payment, onSubmitPayment }) => {
  const [txRef, setTxRef] = useState('');
  const [method, setMethod] = useState('UPI Instant Transfer');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const tone =
    payment.status === 'Verified' ? 'confirmed' : payment.status === 'Rejected' ? 'rejected' : 'pending';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      await onSubmitPayment({ transactionRef: txRef, method, note });
      setTxRef('');
      setNote('');
      setMessage('PAYMENT REFERENCE LOGGED FOR FINANCE DESK REVIEW');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="hu-two-col">
        <MetallicCard
          featured
          title="REGISTRATION STATUS"
          subtitle="OFFICIAL PASS CLEARANCE"
          headerRight={
            <StatusIndicator
              label={payment.registrationStatus}
              tone={payment.registrationStatus === 'Confirmed' ? 'confirmed' : 'pending'}
            />
          }
        >
          <div style={{ fontSize: '0.78rem', color: '#D8D2C5', lineHeight: 1.55 }}>
            Your team slot for <strong>HACKUTSAV &apos;27 (19 FEBRUARY 2027)</strong> is tied to your
            registration clearance and verified team fee.
          </div>
        </MetallicCard>

        <MetallicCard
          featured
          title="PAYMENT STATUS"
          subtitle={payment.verifiedBy}
          icon={<IconPayment size={16} color="#E11D38" />}
          headerRight={<StatusIndicator label={payment.status} tone={tone} />}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>TEAM FEE</div>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                {payment.currency} {payment.feePerTeam}/-
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>ACTIVE UTR / REF</div>
              <div className="hu-tabular" style={{ fontSize: '0.82rem', fontWeight: 700, color: '#D8D2C5' }}>
                {payment.transactionRef}
              </div>
            </div>
          </div>
        </MetallicCard>
      </div>

      <MetallicCard title="PAYMENT LEDGER HISTORY" subtitle={`OFFICIAL UPI: ${payment.upiId}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {payment.history.map((rec) => (
            <div
              key={rec.id}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '12px 14px',
                background: 'rgba(10, 6, 8, 0.72)',
                border: '1px solid rgba(153, 150, 154, 0.18)',
              }}
            >
              <div>
                <div className="hu-tabular" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#D8D2C5' }}>
                  {rec.transactionRef} — {rec.currency} {rec.amount}/-
                </div>
                <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '3px' }}>
                  {rec.date} // {rec.method} — {rec.note}
                </div>
              </div>
              <StatusIndicator
                compact
                label={rec.status}
                tone={rec.status === 'Verified' ? 'confirmed' : rec.status === 'Rejected' ? 'rejected' : 'pending'}
              />
            </div>
          ))}
        </div>
      </MetallicCard>

      <MetallicCard title="UPDATE / RESUBMIT TRANSACTION REFERENCE" subtitle="USE ONLY IF ADDING OR RE-VERIFYING A RECEIPT">
        <form onSubmit={handleSubmit} className="hu-three-col" style={{ alignItems: 'end' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
              UTR / TRANSACTION ID
            </label>
            <input
              className="hu-input"
              value={txRef}
              onChange={(e) => setTxRef(e.target.value)}
              placeholder="e.g. UTR-512398741200"
              required
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '6px' }}>
              PAYMENT METHOD
            </label>
            <select className="hu-select" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="UPI Instant Transfer">UPI Instant Transfer</option>
              <option value="NEFT / IMPS Bank Transfer">NEFT / IMPS Bank Transfer</option>
              <option value="College Sponsor Voucher">College Sponsor Voucher</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <input
              className="hu-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note"
            />
            <MetallicButton type="submit" disabled={submitting} style={{ flexShrink: 0 }}>
              {submitting ? 'LOGGING...' : 'SUBMIT'}
            </MetallicButton>
          </div>
        </form>
        {message && (
          <div style={{ marginTop: '12px', fontSize: '0.68rem', color: '#D8D2C5', letterSpacing: '0.1em' }}>
            {message}
          </div>
        )}
      </MetallicCard>
    </div>
  );
};
