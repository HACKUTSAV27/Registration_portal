import React, { useEffect, useMemo, useState } from 'react';
import {
  HackUtsavLogo,
  IconCalendar,
  IconPayment,
  IconShield,
  IconTicket,
} from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { QRCodeMatrix } from '../components/QRCodeMatrix';
import { StatusIndicator, type IndicatorTone } from '../components/StatusIndicator';
import { SquadOfferMeter } from '../components/SquadOfferMeter';
import { api } from '../services/api';
import type {
  EventConfig,
  Participant,
  PaymentInfo,
  PaymentRecord,
  PaymentStatus,
  PaymentStatusPayload,
  RegistrationPaymentCondition,
  TeamInfo,
  TicketInfo,
} from '../types/dashboard';
import { buildPaymentReceiptPdf, buildReceiptInputFromRecord } from '../utils/pdfReceipt';
import { getTeamFeeBreakdown } from '../utils/teamPricing';

export interface PaymentViewProps {
  payment: PaymentInfo;
  participant?: Participant;
  team?: TeamInfo;
  ticket?: TicketInfo | null;
  eventConfig?: EventConfig;
  onSubmitPayment: (payload: {
    transactionRef: string;
    method: string;
    note?: string;
    upiId?: string;
  }) => Promise<void>;
  onOpenTicket?: () => void;
}

function getConditionMeta(
  registrationStatus: string,
  paymentStatus: PaymentStatus
): {
  condition: RegistrationPaymentCondition;
  statusLabel:
    | 'Registration Pending'
    | 'Payment Pending'
    | 'Registration Completed – Payment Successful';
  tone: IndicatorTone;
  canDownloadReceipt: boolean;
} {
  if (registrationStatus !== 'Confirmed') {
    return {
      condition: 'REGISTRATION_PENDING',
      statusLabel: 'Registration Pending',
      tone: 'pending',
      canDownloadReceipt: false,
    };
  }
  if (paymentStatus !== 'Verified') {
    return {
      condition: 'PAYMENT_PENDING',
      statusLabel: 'Payment Pending',
      tone: paymentStatus === 'Rejected' ? 'rejected' : 'pending',
      canDownloadReceipt: false,
    };
  }
  return {
    condition: 'REGISTRATION_COMPLETED_PAYMENT_SUCCESSFUL',
    statusLabel: 'Registration Completed – Payment Successful',
    tone: 'confirmed',
    canDownloadReceipt: true,
  };
}

function getRecordTone(status: PaymentStatus): IndicatorTone {
  if (status === 'Verified') return 'confirmed';
  if (status === 'Rejected') return 'rejected';
  return 'pending';
}

function buildUpiUri(upiId: string, amount: number, currency: string, teamCode: string): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: "HACKUTSAV'27",
    am: String(amount),
    cu: currency || 'INR',
    tn: `HACKUTSAV27 ${teamCode}`,
  });
  return `upi://pay?${params.toString()}`;
}

function resolveDateTimeParts(rec: PaymentRecord): { paymentDate: string; paymentTime: string } {
  if (rec.paymentDate && rec.paymentTime) {
    return { paymentDate: rec.paymentDate, paymentTime: rec.paymentTime };
  }
  const isoMatch = rec.date.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  if (isoMatch) {
    const parsed = new Date(`${isoMatch[1]}T${isoMatch[2]}:00+05:30`);
    if (!Number.isNaN(parsed.getTime())) {
      return {
        paymentDate: parsed.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'Asia/Kolkata',
        }),
        paymentTime: `${parsed.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        })} IST`,
      };
    }
  }
  return {
    paymentDate: rec.paymentDate || rec.date || '—',
    paymentTime: rec.paymentTime || 'IST',
  };
}

export const PaymentView: React.FC<PaymentViewProps> = ({
  payment,
  team,
  eventConfig,
  onSubmitPayment,
  onOpenTicket,
}) => {
  const [serverStatus, setServerStatus] = useState<PaymentStatusPayload | null>(null);
  const [txRef, setTxRef] = useState('');
  const [payerUpi, setPayerUpi] = useState('');
  const [method, setMethod] = useState('UPI Instant Transfer');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const refreshPaymentStatus = async () => {
    try {
      const latest = await api.getPaymentStatus();
      setServerStatus(latest);
    } catch {
      // Fallback cleanly to props already synced by App dashboard payload
    }
  };

  useEffect(() => {
    void refreshPaymentStatus();
  }, [payment.status, payment.registrationStatus, payment.lastUpdated, team?.members.length]);

  const activePayment = serverStatus?.payment ?? payment;
  const activeTeamName = serverStatus?.teamName ?? team?.name ?? 'REGISTERED TEAM';
  const activeMemberCount = serverStatus?.memberCount ?? Math.max(1, team?.members.length ?? 1);
  const feeBreakdown = useMemo(
    () => getTeamFeeBreakdown(activeMemberCount),
    [activeMemberCount]
  );

  const conditionMeta = useMemo(
    () => getConditionMeta(activePayment.registrationStatus, activePayment.status),
    [activePayment.registrationStatus, activePayment.status]
  );

  const verifiedRecord: PaymentRecord | null = useMemo(() => {
    if (!conditionMeta.canDownloadReceipt) return null;
    if (serverStatus?.verifiedRecord) return serverStatus.verifiedRecord;
    return activePayment.history.find((h) => h.status === 'Verified') ?? null;
  }, [conditionMeta.canDownloadReceipt, serverStatus?.verifiedRecord, activePayment.history]);

  const receiptInput = useMemo(() => {
    if (!verifiedRecord) return null;
    return buildReceiptInputFromRecord({
      record: verifiedRecord,
      payment: activePayment,
      team: team
        ? { ...team, name: activeTeamName }
        : undefined,
      eventConfig,
    });
  }, [verifiedRecord, activePayment, team, activeTeamName, eventConfig]);

  const upiUri = useMemo(
    () =>
      buildUpiUri(
        activePayment.upiId,
        activePayment.feePerTeam,
        activePayment.currency,
        team?.teamCode || 'HU27'
      ),
    [activePayment.upiId, activePayment.feePerTeam, activePayment.currency, team?.teamCode]
  );

  const hasPendingSubmission = activePayment.history.some((h) => h.status === 'Pending');
  const latestRejectedRecord = activePayment.history.find((h) => h.status === 'Rejected');

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(activePayment.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      await onSubmitPayment({
        transactionRef: txRef,
        method,
        note,
        upiId: payerUpi.trim() || undefined,
      });
      await refreshPaymentStatus();
      setTxRef('');
      setPayerUpi('');
      setNote('');
      setMessage({
        text: 'TRANSACTION REFERENCE RECORDED — PAYMENT REMAINS PENDING UNTIL VERIFIED BY FINANCE DESK.',
        isError: false,
      });
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : 'Unable to submit payment reference.',
        isError: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!conditionMeta.canDownloadReceipt || !receiptInput) return;
    setDownloadingPdf(true);
    setMessage(null);
    try {
      let blob: Blob;
      let filename: string;
      try {
        const serverPdf = await api.downloadPaymentReceiptPdf();
        blob = serverPdf.blob;
        filename = serverPdf.filename;
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 401 || status === 403) {
          throw err;
        }
        const pdfBytes = buildPaymentReceiptPdf(receiptInput);
        const copy = new Uint8Array(pdfBytes.byteLength);
        copy.set(pdfBytes);
        blob = new Blob([copy.buffer], { type: 'application/pdf' });
        filename = `HACKUTSAV27-E-Receipt-${receiptInput.receiptNumber}.pdf`;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : 'Failed to generate E-Receipt PDF.',
        isError: true,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const verifiedDetailsRows: Array<{ sno: string; label: string; value: string }> = useMemo(() => {
    if (!verifiedRecord) return [];
    const dt = resolveDateTimeParts(verifiedRecord);
    const upiDisplay = `${verifiedRecord.id} (${verifiedRecord.upiId || activePayment.upiId})`;
    return [
      { sno: '01', label: 'Team Name', value: activeTeamName },
      { sno: '02', label: 'UPI / Transaction ID', value: upiDisplay },
      {
        sno: '03',
        label: 'Amount Paid',
        value: `${verifiedRecord.currency} ${verifiedRecord.amount.toFixed(2)}`,
      },
      { sno: '04', label: 'Number of Members', value: String(activeMemberCount) },
      {
        sno: '05',
        label: 'UTR Number',
        value: verifiedRecord.utrNumber || verifiedRecord.transactionRef,
      },
      { sno: '06', label: 'Payment Date', value: dt.paymentDate },
      { sno: '07', label: 'Payment Time', value: dt.paymentTime },
    ];
  }, [verifiedRecord, activePayment.upiId, activeTeamName, activeMemberCount]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* PRIMARY STATUS BANNER: EXACT 3 CONDITIONS */}
      <MetallicCard
        featured
        title="PAYMENT & REGISTRATION STATUS"
        subtitle={`TEAM: ${activeTeamName} // ${team?.teamCode || "HACKUTSAV'27"}`}
        icon={<IconPayment size={16} color="var(--hu-crimson-bright)" />}
        headerRight={<StatusIndicator label={conditionMeta.statusLabel} tone={conditionMeta.tone} />}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ flex: '1 1 360px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              className="hu-metallic-text"
              style={{ fontSize: 'clamp(1rem, 1.8vw, 1.32rem)', fontWeight: 800, letterSpacing: '0.08em' }}
            >
              {conditionMeta.statusLabel}
            </div>

            {conditionMeta.condition === 'REGISTRATION_PENDING' && (
              <p style={{ margin: 0, fontSize: '0.76rem', color: '#D8D2C5', lineHeight: 1.58 }}>
                Your team registration for <strong>{activeTeamName}</strong> is currently incomplete or
                awaiting registration confirmation. Complete registration and payment verification to unlock
                your official Payment E-Receipt.
              </p>
            )}

            {conditionMeta.condition === 'PAYMENT_PENDING' && (
              <p style={{ margin: 0, fontSize: '0.76rem', color: '#D8D2C5', lineHeight: 1.58 }}>
                Registration for <strong>{activeTeamName}</strong> is confirmed, but the required fee of{' '}
                <strong className="hu-tabular">
                  {activePayment.currency} {activePayment.feePerTeam}/-
                </strong>{' '}
                is still <strong style={{ color: '#E5A93C' }}>Payment Pending</strong>.{' '}
                {hasPendingSubmission
                  ? 'Your submitted UTR is awaiting Finance Desk verification.'
                  : 'Complete the UPI payment below and submit your UTR reference for verification.'}
              </p>
            )}

            {conditionMeta.condition === 'REGISTRATION_COMPLETED_PAYMENT_SUCCESSFUL' && (
              <p style={{ margin: 0, fontSize: '0.76rem', color: '#D8D2C5', lineHeight: 1.58 }}>
                Team <strong>{activeTeamName}</strong> registration is confirmed and payment of{' '}
                <strong className="hu-tabular">
                  {verifiedRecord?.currency || activePayment.currency}{' '}
                  {(verifiedRecord?.amount ?? activePayment.feePerTeam).toFixed(2)}
                </strong>{' '}
                is verified. Your official Payment E-Receipt PDF is ready below.
              </p>
            )}

            {latestRejectedRecord && !conditionMeta.canDownloadReceipt && (
              <div
                style={{
                  marginTop: '4px',
                  padding: '9px 12px',
                  background: 'rgba(var(--hu-accent-rgb), 0.14)',
                  border: '1px solid rgba(var(--hu-accent-rgb), 0.55)',
                  fontSize: '0.68rem',
                  color: '#FCA5A5',
                  lineHeight: 1.5,
                }}
              >
                PREVIOUS UTR REJECTED ({latestRejectedRecord.transactionRef}): {latestRejectedRecord.note}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            {conditionMeta.canDownloadReceipt && receiptInput && (
              <MetallicButton
                type="button"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadPdf()}
              >
                {downloadingPdf ? 'Generating PDF...' : 'Download E-Receipt'}
              </MetallicButton>
            )}
            {onOpenTicket && (
              <MetallicButton size="sm" variant="secondary" type="button" onClick={onOpenTicket}>
                VIEW GATE PASS
              </MetallicButton>
            )}
          </div>
        </div>
      </MetallicCard>

      {/* TEAM REGISTRATION & FEE SUMMARY CARDS */}
      <div className="hu-two-col">
        <MetallicCard
          title="TEAM REGISTRATION RECORD"
          subtitle={`TEAM ID: ${team?.id || serverStatus?.teamId || '—'}`}
          icon={<IconTicket size={16} color="var(--hu-crimson-bright)" />}
          headerRight={
            <StatusIndicator
              label={
                activePayment.registrationStatus === 'Confirmed'
                  ? 'Registration Confirmed'
                  : 'Registration Pending'
              }
              tone={activePayment.registrationStatus === 'Confirmed' ? 'confirmed' : 'pending'}
            />
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.74rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
              <span style={{ color: '#99969A' }}>TEAM NAME</span>
              <strong style={{ color: '#F3EFE8', textAlign: 'right' }}>{activeTeamName}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
              <span style={{ color: '#99969A' }}>TEAM CODE</span>
              <strong className="hu-tabular" style={{ color: '#D8D2C5' }}>
                {team?.teamCode || '—'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
              <span style={{ color: '#99969A' }}>NUMBER OF MEMBERS</span>
              <strong className="hu-tabular" style={{ color: '#D8D2C5' }}>
                {activeMemberCount}
              </strong>
            </div>
          </div>
        </MetallicCard>

        <MetallicCard
          title="PAYMENT VERIFICATION STATUS"
          subtitle={activePayment.verifiedBy}
          icon={<IconShield size={16} color="var(--hu-crimson-bright)" />}
          headerRight={<StatusIndicator label={activePayment.status} tone={getRecordTone(activePayment.status)} />}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
                TEAM REGISTRATION FEE
              </div>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1.38rem', fontWeight: 800 }}>
                {activePayment.currency} {activePayment.feePerTeam}/-
              </div>
              <div style={{ fontSize: '0.62rem', color: feeBreakdown.isFullTeamDiscount ? 'var(--hu-status-confirmed)' : '#99969A', marginTop: '4px', letterSpacing: '0.06em' }}>
                {feeBreakdown.summaryText}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
                ACTIVE UTR / REF
              </div>
              <div className="hu-tabular" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#D8D2C5' }}>
                {activePayment.transactionRef}
              </div>
            </div>
          </div>

          <SquadOfferMeter
            memberCount={activeMemberCount}
            style={{ marginTop: '14px' }}
          />
        </MetallicCard>
      </div>

      {/* CONDITION C: VERIFIED PAYMENT DETAILS & OFFICIAL E-RECEIPT SECTION */}
      {conditionMeta.canDownloadReceipt && verifiedRecord && receiptInput && (
        <>
          <MetallicCard
            featured
            title="VERIFIED PAYMENT DETAILS"
            subtitle={`RECEIPT NO: ${receiptInput.receiptNumber} // LINKED TO ${activeTeamName}`}
            icon={<IconShield size={16} color="var(--hu-crimson-bright)" />}
            headerRight={<StatusIndicator label="PAYMENT SUCCESSFUL" tone="confirmed" />}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px',
              }}
            >
              {verifiedDetailsRows.map((item) => (
                <div
                  key={item.sno}
                  style={{
                    padding: '12px 14px',
                    background: 'var(--hu-well-bg)',
                    border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.42)',
                  }}
                >
                  <div
                    className="hu-tabular"
                    style={{ fontSize: '0.56rem', color: '#99969A', letterSpacing: '0.14em' }}
                  >
                    {item.sno} // {item.label.toUpperCase()}
                  </div>
                  <div
                    className="hu-tabular"
                    style={{
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: '#F3EFE8',
                      marginTop: '6px',
                      wordBreak: 'break-word',
                    }}
                  >
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          </MetallicCard>

          {/* OFFICIAL E-RECEIPT PREVIEW + DOWNLOAD E-RECEIPT CTA */}
          <MetallicCard
            featured
            title="PAYMENT E-RECEIPT"
            subtitle={`UNIQUE RECEIPT REFERENCE: ${receiptInput.receiptNumber}`}
            headerRight={<StatusIndicator label="PAYMENT SUCCESSFUL" tone="confirmed" />}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  paddingBottom: '14px',
                  borderBottom: '1px solid rgba(var(--hu-accent-deep-rgb), 0.36)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                  <HackUtsavLogo size={46} />
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="hu-metallic-text"
                      style={{ fontSize: '1.08rem', fontWeight: 800, letterSpacing: '0.14em' }}
                    >
                      HᴀᴄᴋUᴛsᴀᴠ&apos;27
                    </div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)', fontWeight: 700, letterSpacing: '0.16em' }}>
                      PAYMENT E-RECEIPT // OFFICIAL RECORD
                    </div>
                    <div style={{ fontSize: '0.62rem', color: '#99969A', marginTop: '3px' }}>
                      {eventConfig?.venue || 'Main Innovation Arena, Tech Campus Block-A'}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
                    RECEIPT NUMBER
                  </div>
                  <div className="hu-tabular" style={{ fontSize: '0.92rem', fontWeight: 800, color: '#F3EFE8' }}>
                    {receiptInput.receiptNumber}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '18px',
                  padding: '14px 16px',
                  background: 'var(--hu-well-bg)',
                  border: '1px solid rgba(153, 150, 154, 0.22)',
                }}
              >
                <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontSize: '0.6rem', fontWeight: 700, color: 'var(--hu-crimson-bright)', letterSpacing: '0.16em' }}>
                    VERIFICATION AUTHORITY &amp; RECORD
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#F3EFE8' }}>
                    {receiptInput.verifiedBy}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#D8D2C5', lineHeight: 1.5 }}>
                    {receiptInput.note}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#99969A', marginTop: '4px' }}>
                    Thank you for registering with HᴀᴄᴋUᴛsᴀᴠ&apos;27.
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <QRCodeMatrix value={receiptInput.qrPayload} size={120} />
                  <span className="hu-tabular" style={{ fontSize: '0.55rem', color: '#99969A', letterSpacing: '0.12em' }}>
                    {receiptInput.receiptNumber}
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '0.68rem', color: '#99969A' }}>
                  Generates an official printable commercial invoice PDF containing the HᴀᴄᴋUᴛsᴀᴠ&apos;27 logo and verified team details.
                </div>
                <MetallicButton
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => void handleDownloadPdf()}
                >
                  {downloadingPdf ? 'Generating PDF...' : 'Download E-Receipt'}
                </MetallicButton>
              </div>
            </div>
          </MetallicCard>
        </>
      )}

      {/* PAYMENT DESK & UTR SUBMISSION (SHOWN WHEN NOT YET VERIFIED) */}
      {!conditionMeta.canDownloadReceipt && (
        <div className="hu-two-col">
          <MetallicCard
            featured
            title="UPI PAYMENT DESK"
            subtitle="PAY TEAM REGISTRATION FEE & LOG UTR"
            icon={<IconPayment size={16} color="var(--hu-crimson-bright)" />}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                gap: '16px',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                <QRCodeMatrix value={upiUri} size={168} />
                <div
                  className="hu-tabular"
                  style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.12em', textAlign: 'center' }}
                >
                  SCAN WITH ANY UPI APP // {activePayment.currency} {activePayment.feePerTeam}/-
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    padding: '12px',
                    background: 'var(--hu-well-bg)',
                    border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.42)',
                  }}
                >
                  <div style={{ fontSize: '0.56rem', color: '#99969A', letterSpacing: '0.14em' }}>
                    OFFICIAL UPI ID
                  </div>
                  <div
                    className="hu-tabular"
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      color: '#F3EFE8',
                      marginTop: '4px',
                      wordBreak: 'break-all',
                    }}
                  >
                    {activePayment.upiId}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                    <MetallicButton size="sm" variant="secondary" type="button" onClick={() => void handleCopyUpi()}>
                      {copiedUpi ? 'UPI ID COPIED' : 'COPY UPI ID'}
                    </MetallicButton>
                    <a
                      href={upiUri}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '7px 13px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        background: 'linear-gradient(135deg, var(--hu-crimson-bright) 0%, var(--hu-crimson) 54%, #520410 100%)',
                        color: '#F3EFE8',
                        border: '1px solid rgba(216, 210, 197, 0.35)',
                        clipPath:
                          'polygon(0 6px, 6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)',
                      }}
                    >
                      OPEN UPI APP
                    </a>
                  </div>
                </div>

                <div style={{ fontSize: '0.68rem', color: '#D8D2C5', lineHeight: 1.55 }}>
                  Submitting a UTR logs your transaction for Finance Desk verification. Status turns{' '}
                  <strong>Registration Completed – Payment Successful</strong> only after bank settlement is verified.
                </div>
              </div>
            </div>
          </MetallicCard>

          <MetallicCard
            title="SUBMIT PAYMENT VERIFICATION DETAILS"
            subtitle="LINK TRANSACTION & UTR TO YOUR TEAM RECORD"
            icon={<IconShield size={16} color="var(--hu-crimson-bright)" />}
          >
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label
                  htmlFor="hu-payment-utr"
                  style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '5px', letterSpacing: '0.12em' }}
                >
                  UTR NUMBER *
                </label>
                <input
                  id="hu-payment-utr"
                  className="hu-input hu-tabular"
                  value={txRef}
                  onChange={(e) => setTxRef(e.target.value)}
                  placeholder="e.g. UTR-512398741200"
                  minLength={6}
                  disabled={hasPendingSubmission}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="hu-payment-upi-id"
                  style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '5px', letterSpacing: '0.12em' }}
                >
                  PAYER UPI / TRANSACTION ID (OPTIONAL)
                </label>
                <input
                  id="hu-payment-upi-id"
                  className="hu-input"
                  value={payerUpi}
                  onChange={(e) => setPayerUpi(e.target.value)}
                  placeholder={`Defaults to ${activePayment.upiId}`}
                  disabled={hasPendingSubmission}
                />
              </div>

              <div>
                <label
                  htmlFor="hu-payment-method"
                  style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '5px', letterSpacing: '0.12em' }}
                >
                  PAYMENT CHANNEL
                </label>
                <select
                  id="hu-payment-method"
                  className="hu-select"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  disabled={hasPendingSubmission}
                >
                  <option value="UPI Instant Transfer">UPI Instant Transfer</option>
                  <option value="NEFT / IMPS Bank Transfer">NEFT / IMPS Bank Transfer</option>
                  <option value="Debit / Credit Card Gateway">Debit / Credit Card Gateway</option>
                  <option value="College Sponsor Voucher">College Sponsor Voucher</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="hu-payment-note"
                  style={{ display: 'block', fontSize: '0.62rem', color: '#99969A', marginBottom: '5px', letterSpacing: '0.12em' }}
                >
                  REMARKS (OPTIONAL)
                </label>
                <input
                  id="hu-payment-note"
                  className="hu-input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Paid via UPI for team registration"
                  disabled={hasPendingSubmission}
                />
              </div>

              <div>
                <MetallicButton type="submit" disabled={submitting || hasPendingSubmission}>
                  {hasPendingSubmission
                    ? 'VERIFICATION IN PROGRESS'
                    : submitting
                    ? 'SUBMITTING...'
                    : 'SUBMIT FOR VERIFICATION'}
                </MetallicButton>
              </div>

              {message && (
                <div
                  role="status"
                  style={{
                    padding: '10px 12px',
                    background: message.isError ? 'rgba(var(--hu-accent-rgb), 0.14)' : 'rgba(var(--hu-panel-tint-rgb), 0.55)',
                    border: `1px solid ${message.isError ? 'rgba(var(--hu-accent-rgb), 0.65)' : 'rgba(216, 210, 197, 0.35)'}`,
                    fontSize: '0.66rem',
                    color: message.isError ? '#FCA5A5' : '#D8D2C5',
                    letterSpacing: '0.09em',
                    lineHeight: 1.5,
                  }}
                >
                  {message.text}
                </div>
              )}
            </form>
          </MetallicCard>
        </div>
      )}

      {/* TEAM TRANSACTION LEDGER (ISOLATED TO REGISTERED TEAM) */}
      <MetallicCard
        title="TEAM PAYMENT TRANSACTION HISTORY"
        subtitle={`RECORDS SCOPED TO ${activeTeamName}`}
        icon={<IconCalendar size={16} color="var(--hu-crimson-bright)" />}
      >
        {activePayment.history.length === 0 ? (
          <div
            style={{
              padding: '18px 14px',
              textAlign: 'center',
              background: 'var(--hu-well-bg)',
              border: '1px solid rgba(153, 150, 154, 0.18)',
              color: '#D8D2C5',
              fontSize: '0.74rem',
              letterSpacing: '0.08em',
            }}
          >
            No payment transaction has been recorded for {activeTeamName} yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {activePayment.history.map((rec) => {
              const dt = resolveDateTimeParts(rec);
              return (
                <div
                  key={rec.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '12px 14px',
                    background: 'var(--hu-well-bg)',
                    border:
                      rec.status === 'Verified'
                        ? '1px solid rgba(216, 210, 197, 0.32)'
                        : '1px solid rgba(153, 150, 154, 0.2)',
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                    <div className="hu-tabular" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#D8D2C5' }}>
                      {rec.id} // {rec.utrNumber || rec.transactionRef} — {rec.currency} {rec.amount.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '4px', lineHeight: 1.45 }}>
                      {dt.paymentDate} · {dt.paymentTime} // {rec.method} — {rec.note}
                    </div>
                  </div>
                  <StatusIndicator compact label={rec.status} tone={getRecordTone(rec.status)} />
                </div>
              );
            })}
          </div>
        )}
      </MetallicCard>
    </div>
  );
};
