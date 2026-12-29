import React, { useEffect, useState } from 'react';
import { IconCalendar, IconShield } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import type { EventConfig, OrganizerContact } from '../../types/dashboard';

export interface AdminEventSettingsViewProps {
  eventConfig: EventConfig;
  feePerTeam: number;
  upiId: string;
  organizers: OrganizerContact[];
  onSave: (payload: {
    eventName: string;
    tagline: string;
    timezone: string;
    registrationOpenISO: string;
    registrationCloseISO: string;
    hackathonStartISO: string;
    prizeHighlight: string;
    venue: string;
    feePerTeam: number;
    upiId: string;
    organizers: OrganizerContact[];
  }) => Promise<void>;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  background: 'var(--hu-well-bg)',
  border: '1px solid rgba(216, 210, 197, 0.24)',
  color: 'var(--hu-silver-highlight)',
  fontSize: '0.8rem',
  outline: 'none',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.62rem',
  fontWeight: 700,
  letterSpacing: '0.14em',
  color: 'var(--hu-muted-silver)',
  marginBottom: '6px',
  textTransform: 'uppercase',
};

/**
 * Convert an ISO timestamp (e.g. "2027-02-19T09:00:00+05:30") into a "YYYY-MM-DDTHH:mm"
 * string expressed in Asia/Kolkata (+05:30) for <input type="datetime-local" />.
 */
function isoToIstLocalInput(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const istMs = ms + 330 * 60_000;
  return new Date(istMs).toISOString().slice(0, 16);
}

/** Convert "YYYY-MM-DDTHH:mm" (IST) back to ISO string with "+05:30". */
function istLocalInputToIso(val: string, fallback: string): string {
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00+05:30`;
  }
  return trimmed;
}

export const AdminEventSettingsView: React.FC<AdminEventSettingsViewProps> = ({
  eventConfig,
  feePerTeam,
  upiId,
  organizers,
  onSave,
}) => {
  const [eventName, setEventName] = useState(eventConfig.eventName);
  const [tagline, setTagline] = useState(eventConfig.tagline);
  const [timezone, setTimezone] = useState(eventConfig.timezone);
  const [prizeHighlight, setPrizeHighlight] = useState(eventConfig.prizeHighlight);
  const [venue, setVenue] = useState(eventConfig.venue);
  const [fee, setFee] = useState<string>(String(feePerTeam));
  const [upi, setUpi] = useState(upiId);
  const [regOpen, setRegOpen] = useState(() => isoToIstLocalInput(eventConfig.registrationOpenISO));
  const [regClose, setRegClose] = useState(() => isoToIstLocalInput(eventConfig.registrationCloseISO));
  const [hackStart, setHackStart] = useState(() => isoToIstLocalInput(eventConfig.hackathonStartISO));
  const [orgList, setOrgList] = useState<OrganizerContact[]>(organizers);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setEventName(eventConfig.eventName);
    setTagline(eventConfig.tagline);
    setTimezone(eventConfig.timezone);
    setPrizeHighlight(eventConfig.prizeHighlight);
    setVenue(eventConfig.venue);
    setFee(String(feePerTeam));
    setUpi(upiId);
    setRegOpen(isoToIstLocalInput(eventConfig.registrationOpenISO));
    setRegClose(isoToIstLocalInput(eventConfig.registrationCloseISO));
    setHackStart(isoToIstLocalInput(eventConfig.hackathonStartISO));
    setOrgList(organizers);
  }, [eventConfig, feePerTeam, upiId, organizers]);

  const handleOrgChange = (idx: number, field: keyof OrganizerContact, value: string) => {
    setOrgList((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
  };

  const handleAddOrg = () => {
    if (orgList.length >= 12) return;
    setOrgList((prev) => [
      ...prev,
      { name: '', role: 'Coordinator', phone: '', email: '', availability: 'Event Desk' },
    ]);
  };

  const handleRemoveOrg = (idx: number) => {
    setOrgList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const parsedFee = Number.parseInt(fee, 10);
      if (!Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee > 100000) {
        throw new Error('Team entry fee must be a whole number between 0 and 100000.');
      }

      const openIso = istLocalInputToIso(regOpen, eventConfig.registrationOpenISO);
      const closeIso = istLocalInputToIso(regClose, eventConfig.registrationCloseISO);
      const startIso = istLocalInputToIso(hackStart, eventConfig.hackathonStartISO);

      if (Date.parse(closeIso) < Date.parse(openIso)) {
        throw new Error('Registration Close must be after Registration Open.');
      }

      await onSave({
        eventName: eventName.trim(),
        tagline: tagline.trim(),
        timezone: timezone.trim() || 'Asia/Kolkata',
        registrationOpenISO: openIso,
        registrationCloseISO: closeIso,
        hackathonStartISO: startIso,
        prizeHighlight: prizeHighlight.trim(),
        venue: venue.trim(),
        feePerTeam: parsedFee,
        upiId: upi.trim(),
        organizers: orgList.filter((o) => o.name.trim().length > 0),
      });

      setStatusMsg({
        tone: 'ok',
        text: 'Event settings saved and synced live across Landing Page, Event Details, and all portals.',
      });
    } catch (err) {
      setStatusMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to save event settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <MetallicCard
        featured
        title="EVENT SETTINGS & LIVE DATES"
        subtitle="CHANGES PUBLISH IMMEDIATELY TO LANDING, ABOUT & ALL PORTALS"
        icon={<IconCalendar size={18} color="var(--hu-crimson-bright)" />}
        headerRight={
          <MetallicButton type="submit" disabled={saving}>
            {saving ? 'SAVING...' : 'SAVE & PUBLISH LIVE'}
          </MetallicButton>
        }
      >
        {statusMsg && (
          <div
            style={{
              marginBottom: '16px',
              padding: '11px 14px',
              fontSize: '0.76rem',
              border:
                statusMsg.tone === 'ok'
                  ? '1px solid rgba(74, 222, 128, 0.55)'
                  : '1px solid rgba(225, 29, 56, 0.65)',
              background:
                statusMsg.tone === 'ok' ? 'rgba(74, 222, 128, 0.08)' : 'rgba(225, 29, 56, 0.12)',
              color: statusMsg.tone === 'ok' ? '#86efac' : '#fca5a5',
            }}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="hu-two-col" style={{ gap: '14px' }}>
          <div>
            <label style={labelStyle} htmlFor="cfg-event-name">
              Event Name
            </label>
            <input
              id="cfg-event-name"
              style={inputStyle}
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="cfg-tagline">
              Tagline
            </label>
            <input
              id="cfg-tagline"
              style={inputStyle}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={120}
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="cfg-prize">
              Prize Highlight
            </label>
            <input
              id="cfg-prize"
              style={inputStyle}
              value={prizeHighlight}
              onChange={(e) => setPrizeHighlight(e.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="cfg-tz">
              Timezone
            </label>
            <input
              id="cfg-tz"
              style={inputStyle}
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              maxLength={64}
              required
            />
          </div>
        </div>

        <div style={{ marginTop: '14px' }}>
          <label style={labelStyle} htmlFor="cfg-venue">
            Venue / Campus Address
          </label>
          <input
            id="cfg-venue"
            style={inputStyle}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            maxLength={300}
            required
          />
        </div>
      </MetallicCard>

      <MetallicCard
        title="EVENT DATES (IST / UTC+05:30)"
        subtitle="UPDATE TENTATIVE OR FINAL DATES HERE — COUNTDOWNS SYNC AUTOMATICALLY"
        icon={<IconCalendar size={18} color="var(--hu-crimson-bright)" />}
      >
        <div className="hu-three-col" style={{ gap: '14px' }}>
          <div>
            <label style={labelStyle} htmlFor="cfg-reg-open">
              Registration Opens (IST)
            </label>
            <input
              id="cfg-reg-open"
              type="datetime-local"
              style={inputStyle}
              value={regOpen}
              onChange={(e) => setRegOpen(e.target.value)}
              required
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="cfg-reg-close">
              Registration Closes (IST)
            </label>
            <input
              id="cfg-reg-close"
              type="datetime-local"
              style={inputStyle}
              value={regClose}
              onChange={(e) => setRegClose(e.target.value)}
              required
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="cfg-hack-start">
              Hackathon Start (IST)
            </label>
            <input
              id="cfg-hack-start"
              type="datetime-local"
              style={inputStyle}
              value={hackStart}
              onChange={(e) => setHackStart(e.target.value)}
              required
            />
          </div>
        </div>
      </MetallicCard>

      <MetallicCard
        title="REGISTRATION FEE & PAYMENT DETAILS"
        subtitle="USED ACROSS LANDING PAGE, PAYMENT SCREEN & RECEIPTS"
        icon={<IconShield size={18} color="var(--hu-crimson-bright)" />}
      >
        <div className="hu-two-col" style={{ gap: '14px' }}>
          <div>
            <label style={labelStyle} htmlFor="cfg-fee">
              Base Fee Ref (INR · Solo ₹1,000 / Duo ₹1,000 / Trio ₹1,500 / 4-Squad ₹1,600)
            </label>
            <input
              id="cfg-fee"
              type="number"
              min={0}
              max={100000}
              step={1}
              style={inputStyle}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              required
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="cfg-upi">
              Payment UPI ID
            </label>
            <input
              id="cfg-upi"
              style={inputStyle}
              value={upi}
              onChange={(e) => setUpi(e.target.value)}
              maxLength={120}
              required
            />
          </div>
        </div>
      </MetallicCard>

      <MetallicCard
        title="ORGANIZER CONTACTS"
        subtitle="DISPLAYED ON LANDING PAGE, EVENT DETAILS & PARTICIPANT SUPPORT"
        headerRight={
          <MetallicButton type="button" size="sm" variant="secondary" onClick={handleAddOrg}>
            + ADD CONTACT
          </MetallicButton>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {orgList.map((org, idx) => (
            <div
              key={idx}
              style={{
                padding: '14px',
                border: '1px solid rgba(216, 210, 197, 0.16)',
                background: 'rgba(255, 255, 255, 0.02)',
                display: 'grid',
                gap: '10px',
              }}
            >
              <div className="hu-three-col" style={{ gap: '10px' }}>
                <div>
                  <label style={labelStyle}>Name</label>
                  <input
                    style={inputStyle}
                    value={org.name}
                    onChange={(e) => handleOrgChange(idx, 'name', e.target.value)}
                    placeholder="Coordinator Name"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Role</label>
                  <input
                    style={inputStyle}
                    value={org.role}
                    onChange={(e) => handleOrgChange(idx, 'role', e.target.value)}
                    placeholder="Event Lead / Tech Ops"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Phone</label>
                  <input
                    style={inputStyle}
                    value={org.phone}
                    onChange={(e) => handleOrgChange(idx, 'phone', e.target.value)}
                    placeholder="+91 ..."
                  />
                </div>
              </div>
              <div className="hu-two-col" style={{ gap: '10px', alignItems: 'end' }}>
                <div>
                  <label style={labelStyle}>Email</label>
                  <input
                    style={inputStyle}
                    value={org.email}
                    onChange={(e) => handleOrgChange(idx, 'email', e.target.value)}
                    placeholder="email@example.com"
                  />
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'end' }}>
                  <div style={{ flex: 1 }}>
                    <label style={labelStyle}>Availability</label>
                    <input
                      style={inputStyle}
                      value={org.availability}
                      onChange={(e) => handleOrgChange(idx, 'availability', e.target.value)}
                      placeholder="Primary Desk"
                    />
                  </div>
                  <MetallicButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRemoveOrg(idx)}
                  >
                    REMOVE
                  </MetallicButton>
                </div>
              </div>
            </div>
          ))}
          {orgList.length === 0 && (
            <div style={{ fontSize: '0.78rem', color: 'var(--hu-muted-silver)' }}>
              No organizer contacts configured. Click &ldquo;+ ADD CONTACT&rdquo; to add one.
            </div>
          )}
        </div>
      </MetallicCard>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <MetallicButton type="submit" disabled={saving}>
          {saving ? 'SAVING...' : 'SAVE & PUBLISH EVENT SETTINGS'}
        </MetallicButton>
      </div>
    </form>
  );
};
