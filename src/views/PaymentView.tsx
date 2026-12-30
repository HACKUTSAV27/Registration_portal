import React, { useEffect, useMemo, useState } from 'react';
import { IconPayment, IconShield } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { QRCodeMatrix } from '../components/QRCodeMatrix';
import { SquadOfferMeter } from '../components/SquadOfferMeter';
import { StatusIndicator, type IndicatorTone } from '../components/StatusIndicator';
import { api } from '../services/api';
import type {
  DashboardPayload,
  EventConfig,
  Participant,
  PaymentInfo,
  PaymentRecord,
  PaymentStatus,
  PaymentStatusPayload,
  TeamInfo,
  TicketInfo,
} from '../types/dashboard';
import { buildPaymentReceiptPdf, buildReceiptInputFromRecord } from '../utils/pdfReceipt';
import { loadRazorpayCheckoutScript } from '../utils/razorpay';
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
  onPaymentVerified?: (dashboard?: DashboardPayload | null) => void;
  onOpenTicket?: () => void;
}

function getRecordTone(status: PaymentStatus): IndicatorTone {
  if (status === 'Verified') return 'confirmed';
  if (status === 'Rejected') return 'rejected';
  return 'pending';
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

export const PaymentView: React.FC<PaymentViewProps> = ({
  payment,
  participant,
  team,
  eventConfig,
  onSubmitPayment,
  onPaymentVerified,
  onOpenTicket,
}) => {
  const [serverStatus, setServerStatus] = useState<PaymentStatusPayload | null>(null);
  const [razorpayConfig, setRazorpayConfig] = useState<{
    enabled: boolean;
    mode: 'test' | 'live' | 'disabled';
    keyId: string | null;
    loaded: boolean;
  }>({ enabled: false, mode: 'disabled', keyId: null, loaded: false });
  const [razorpayLoading, setRazorpayLoading] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Manual fallback state (shown only when Razorpay is not enabled on the server)
  const [txRef, setTxRef] = useState('');
  const [method, setMethod] = useState('UPI Instant Transfer');
  const [submittingManual, setSubmittingManual] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const refreshPaymentStatus = async () => {
    try {
      const latest = await api.getPaymentStatus();
      setServerStatus(latest);
    } catch {
      // Fallback to props already synced by App dashboard payload
    }
  };

  useEffect(() => {
    void refreshPaymentStatus();
  }, [payment.status, payment.registrationStatus, payment.lastUpdated, team?.members.length]);

  useEffect(() => {
    let active = true;
    api
      .getRazorpayConfig()
      .then((cfg) => {
        if (active) setRazorpayConfig({ ...cfg, loaded: true });
      })
      .catch(() => {
        if (active) setRazorpayConfig({ enabled: false, mode: 'disabled', keyId: null, loaded: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const activePayment = serverStatus?.payment ?? payment;
  const activeTeamName = serverStatus?.teamName ?? team?.name ?? 'REGISTERED TEAM';
  const activeMemberCount = serverStatus?.memberCount ?? Math.max(1, team?.members.length ?? 1);
  const feeBreakdown = useMemo(() => getTeamFeeBreakdown(activeMemberCount), [activeMemberCount]);

  const isPaid =
    activePayment.registrationStatus === 'Confirmed' && activePayment.status === 'Verified';

  const verifiedRecord: PaymentRecord | null = useMemo(() => {
    if (!isPaid) return null;
    if (serverStatus?.verifiedRecord) return serverStatus.verifiedRecord;
    return activePayment.history.find((h) => h.status === 'Verified') ?? null;
  }, [isPaid, serverStatus?.verifiedRecord, activePayment.history]);

  const receiptInput = useMemo(() => {
    if (!verifiedRecord) return null;
    return buildReceiptInputFromRecord({
      record: verifiedRecord,
      payment: activePayment,
      team: team ? { ...team, name: activeTeamName } : undefined,
      eventConfig,
    });
  }, [verifiedRecord, activePayment, team, activeTeamName, eventConfig]);

  const isTeamLeader = useMemo(() => {
    if (!team || !participant) return true;
    const match = team.members.find(
      (m) => m.id === participant.id || m.email.toLowerCase() === participant.email.toLowerCase()
    );
    return match ? match.isLeader : true;
  }, [team, participant]);

  const hasPendingManualUtr = activePayment.history.some(
    (h) => h.status === 'Pending' && !h.transactionRef.startsWith('order_')
  );

  const visibleHistory = useMemo(
    () =>
      activePayment.history.filter((rec) => {
        if (rec.status === 'Pending' && rec.transactionRef.startsWith('order_')) return false;
        if (rec.note?.startsWith('Superseded because team size/fee changed')) return false;
        return true;
      }),
    [activePayment.history]
  );

  const upiUri = useMemo(
    () =>
      buildUpiUri(
        activePayment.upiId,
        feeBreakdown.totalAmount,
        activePayment.currency,
        team?.teamCode || 'HU27'
      ),
    [activePayment.upiId, feeBreakdown.totalAmount, activePayment.currency, team?.teamCode]
  );

  const handlePayWithRazorpay = async () => {
    setRazorpayLoading(true);
    setNotice(null);
    try {
      await loadRazorpayCheckoutScript();
      const order = await api.createRazorpayOrder();
      const RazorpayCtor = window.Razorpay;
      if (typeof RazorpayCtor !== 'function') {
        throw new Error('Checkout failed to initialize. Please retry.');
      }

      const checkout = new RazorpayCtor({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "HACKUTSAV'27",
        description: `${order.teamName} (${order.memberCount} member${order.memberCount === 1 ? '' : 's'})`,
        order_id: order.orderId,
        prefill: {
          name: order.prefill.name,
          email: order.prefill.email,
          contact: order.prefill.contact,
        },
        notes: {
          team_code: order.teamCode,
          team_name: order.teamName,
          member_count: String(order.memberCount),
        },
        theme: { color: '#b5122a' },
        modal: {
          ondismiss: () => {
            setRazorpayLoading(false);
          },
        },
        handler: (response) => {
          void (async () => {
            try {
              const verified = await api.verifyRazorpayPayment({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              if (verified.status) {
                setServerStatus(verified.status);
              }
              onPaymentVerified?.(verified.dashboard);
              setNotice({
                text: `Payment verified (${response.razorpay_payment_id}). Your E-Receipt and Gate Pass are ready.`,
                isError: false,
              });
            } catch (err) {
              setNotice({
                text:
                  err instanceof Error
                    ? err.message
                    : 'Payment verification failed. Contact support if debited.',
                isError: true,
              });
            } finally {
              setRazorpayLoading(false);
            }
          })();
        },
      });

      checkout.on('payment.failed', (evt) => {
        setRazorpayLoading(false);
        setNotice({
          text: evt.error?.description || 'Payment failed or was declined.',
          isError: true,
        });
      });

      checkout.open();
    } catch (err) {
      setRazorpayLoading(false);
      setNotice({
        text: err instanceof Error ? err.message : 'Unable to start checkout.',
        isError: true,
      });
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingManual(true);
    setNotice(null);
    try {
      await onSubmitPayment({ transactionRef: txRef, method });
      await refreshPaymentStatus();
      setTxRef('');
      setNotice({ text: 'UTR submitted. Verification is pending.', isError: false });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Unable to submit UTR.',
        isError: true,
      });
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(activePayment.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownloadPdf = async () => {
    if (!isPaid || !receiptInput) return;
    setDownloadingPdf(true);
    setNotice(null);
    try {
      let blob: Blob;
      let filename: string;
      try {
        const serverPdf = await api.downloadPaymentReceiptPdf();
        blob = serverPdf.blob;
        filename = serverPdf.filename;
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 401 || status === 403) throw err;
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
      setNotice({
        text: err instanceof Error ? err.message : 'Failed to download E-Receipt PDF.',
        isError: true,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const verifiedSummary = useMemo(() => {
    if (!verifiedRecord) return [];
    const dt = resolveDateTimeParts(verifiedRecord);
    return [
      { label: 'TEAM', value: activeTeamName },
      { label: 'AMOUNT PAID', value: `${verifiedRecord.currency} ${verifiedRecord.amount.toFixed(2)}` },
      { label: 'MEMBERS', value: String(activeMemberCount) },
      { label: 'PAYMENT ID / UTR', value: verifiedRecord.utrNumber || verifiedRecord.transactionRef },
      { label: 'METHOD', value: verifiedRecord.method },
      { label: 'DATE & TIME', value: `${dt.paymentDate} · ${dt.paymentTime}` },
    ];
  }, [verifiedRecord, activeTeamName, activeMemberCount]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* PAID STATE: SINGLE CLEAN CONFIRMATION & E-RECEIPT CARD */}
      {isPaid && verifiedRecord && receiptInput ? (
        <MetallicCard
          featured
          title="PAYMENT CONFIRMED"
          subtitle={`${activeTeamName} // RECEIPT ${receiptInput.receiptNumber}`}
          icon={<IconShield size={16} color="var(--hu-crimson-bright)" />}
          headerRight={<StatusIndicator compact label="VERIFIED" tone="confirmed" />}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '20px',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                flex: '1 1 380px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                gap: '10px',
              }}
            >
              {verifiedSummary.map((item) => (
                <div
                  key={item.label}
                  style={{
                    padding: '11px 13px',
                    background: 'var(--hu-well-bg)',
                    border: '1px solid rgba(var(--hu-accent-deep-rgb), 0.36)',
                  }}
                >
                  <div style={{ fontSize: '0.56rem', color: '#99969A', letterSpacing: '0.14em' }}>
                    {item.label}
                  </div>
                  <div
                    className="hu-tabular"
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#F3EFE8',
                      marginTop: '4px',
                      wordBreak: 'break-word',
                    }}
                  >
                    {item.value}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
              <QRCodeMatrix value={receiptInput.qrPayload} size={108} />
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
              gap: '10px',
              marginTop: '18px',
              paddingTop: '14px',
              borderTop: '1px solid rgba(153, 150, 154, 0.2)',
            }}
          >
            <MetallicButton
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
            >
              {downloadingPdf ? 'GENERATING PDF...' : 'DOWNLOAD E-RECEIPT'}
            </MetallicButton>
            {onOpenTicket && (
              <MetallicButton size="sm" variant="secondary" type="button" onClick={onOpenTicket}>
                VIEW GATE PASS
              </MetallicButton>
            )}
          </div>

          {notice && (
            <div
              role="status"
              style={{
                marginTop: '12px',
                padding: '10px 12px',
                background: notice.isError
                  ? 'rgba(var(--hu-accent-rgb), 0.14)'
                  : 'rgba(var(--hu-panel-tint-rgb), 0.55)',
                border: `1px solid ${
                  notice.isError
                    ? 'rgba(var(--hu-accent-rgb), 0.65)'
                    : 'rgba(216, 210, 197, 0.35)'
                }`,
                fontSize: '0.68rem',
                color: notice.isError ? '#FCA5A5' : '#D8D2C5',
                lineHeight: 1.45,
              }}
            >
              {notice.text}
            </div>
          )}
        </MetallicCard>
      ) : (
        /* UNPAID STATE: FOCUSED CHECKOUT CARD */
        <>
          <MetallicCard
            featured
            title="REGISTRATION PAYMENT"
            subtitle={`${activeTeamName}${team?.teamCode ? ` // ${team.teamCode}` : ''}`}
            icon={<IconPayment size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <StatusIndicator
                compact
                label={hasPendingManualUtr ? 'PENDING VERIFICATION' : 'UNPAID'}
                tone={activePayment.status === 'Rejected' ? 'rejected' : 'pending'}
              />
            }
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '18px',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.16em' }}>
                  AMOUNT DUE
                </div>
                <div
                  className="hu-metallic-text hu-tabular"
                  style={{ fontSize: 'clamp(1.65rem, 3.2vw, 2.2rem)', fontWeight: 900, lineHeight: 1.15 }}
                >
                  ₹{feeBreakdown.totalAmount.toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#D8D2C5', marginTop: '4px' }}>
                  {activeMemberCount} member{activeMemberCount === 1 ? '' : 's'} · ₹
                  {feeBreakdown.perHeadAmount.toLocaleString('en-IN')} / head
                </div>
                {razorpayConfig.enabled && !isTeamLeader && (
                  <div style={{ fontSize: '0.66rem', color: '#E5A93C', marginTop: '6px' }}>
                    Only the team leader can complete payment.
                  </div>
                )}
              </div>

              {razorpayConfig.enabled && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                  <MetallicButton
                    type="button"
                    disabled={razorpayLoading || !isTeamLeader}
                    onClick={() => void handlePayWithRazorpay()}
                  >
                    {razorpayLoading
                      ? 'OPENING CHECKOUT...'
                      : `PAY ₹${feeBreakdown.totalAmount.toLocaleString('en-IN')} →`}
                  </MetallicButton>
                  <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.08em' }}>
                    UPI · Cards · Netbanking · Wallets
                  </div>
                </div>
              )}
            </div>

            {notice && (
              <div
                role="status"
                style={{
                  marginTop: '14px',
                  padding: '10px 12px',
                  background: notice.isError
                    ? 'rgba(var(--hu-accent-rgb), 0.14)'
                    : 'rgba(var(--hu-panel-tint-rgb), 0.55)',
                  border: `1px solid ${
                    notice.isError
                      ? 'rgba(var(--hu-accent-rgb), 0.65)'
                      : 'rgba(216, 210, 197, 0.35)'
                  }`,
                  fontSize: '0.68rem',
                  color: notice.isError ? '#FCA5A5' : '#D8D2C5',
                  lineHeight: 1.45,
                }}
              >
                {notice.text}
              </div>
            )}

            <SquadOfferMeter memberCount={activeMemberCount} style={{ marginTop: '16px' }} />
          </MetallicCard>

          {/* MANUAL FALLBACK: ONLY SHOWN IF RAZORPAY IS DISABLED */}
          {razorpayConfig.loaded && !razorpayConfig.enabled && (
            <MetallicCard
              title="MANUAL UPI PAYMENT"
              subtitle={activePayment.upiId}
              icon={<IconPayment size={16} color="var(--hu-crimson-bright)" />}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '18px',
                  alignItems: 'center',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                  <QRCodeMatrix value={upiUri} size={156} />
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <MetallicButton size="sm" variant="secondary" type="button" onClick={() => void handleCopyUpi()}>
                      {copiedUpi ? 'COPIED' : 'COPY UPI ID'}
                    </MetallicButton>
                    <MetallicButton size="sm" variant="primary" type="button" onClick={() => { window.location.href = upiUri; }}>
                      OPEN UPI APP
                    </MetallicButton>
                  </div>
                </div>

                <form onSubmit={handleManualSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <label
                      htmlFor="hu-payment-utr"
                      style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px', letterSpacing: '0.12em' }}
                    >
                      UTR NUMBER *
                    </label>
                    <input
                      id="hu-payment-utr"
                      className="hu-input hu-tabular"
                      value={txRef}
                      onChange={(e) => setTxRef(e.target.value)}
                      placeholder="Enter UTR reference"
                      minLength={6}
                      disabled={hasPendingManualUtr}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="hu-payment-method"
                      style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px', letterSpacing: '0.12em' }}
                    >
                      METHOD
                    </label>
                    <select
                      id="hu-payment-method"
                      className="hu-select"
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                      disabled={hasPendingManualUtr}
                    >
                      <option value="UPI Instant Transfer">UPI Instant Transfer</option>
                      <option value="NEFT / IMPS Bank Transfer">NEFT / IMPS Bank Transfer</option>
                      <option value="Debit / Credit Card Gateway">Debit / Credit Card Gateway</option>
                    </select>
                  </div>
                  <MetallicButton type="submit" disabled={submittingManual || hasPendingManualUtr}>
                    {hasPendingManualUtr
                      ? 'VERIFICATION PENDING'
                      : submittingManual
                      ? 'SUBMITTING...'
                      : 'SUBMIT UTR'}
                  </MetallicButton>
                </form>
              </div>
            </MetallicCard>
          )}
        </>
      )}

      {/* PAYMENT HISTORY: ONLY SHOWN WHEN MEANINGFUL TRANSACTIONS EXIST */}
      {visibleHistory.length > 0 && (
        <MetallicCard title="PAYMENT HISTORY">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {visibleHistory.map((rec) => {
              const dt = resolveDateTimeParts(rec);
              return (
                <div
                  key={rec.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 13px',
                    background: 'var(--hu-well-bg)',
                    border: '1px solid rgba(153, 150, 154, 0.2)',
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                    <div className="hu-tabular" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#D8D2C5' }}>
                      {rec.utrNumber || rec.transactionRef} · {rec.currency} {rec.amount.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.62rem', color: '#99969A', marginTop: '3px' }}>
                      {dt.paymentDate} · {dt.paymentTime} · {rec.method}
                    </div>
                  </div>
                  <StatusIndicator compact label={rec.status} tone={getRecordTone(rec.status)} />
                </div>
              );
            })}
          </div>
        </MetallicCard>
      )}
    </div>
  );
};
