import type { SharedEventTimer } from '../types/dashboard';

export type RegistrationPhase = 'BEFORE_OPEN' | 'OPEN' | 'CLOSED';

export interface CountdownSnapshot {
  phase: RegistrationPhase;
  headline: string;
  sublabel: string;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  totalDaysRaw: number;
  progressPercent: number;
  progressRatio: number;
  isClosed: boolean;
}

const pad2 = (value: number): string => String(Math.max(0, Math.floor(value))).padStart(2, '0');

/**
 * Evaluates official HackUtsav '27 countdown in configured event timezone (+05:30 IST).
 * - Before Jan 1, 2027 00:00:00 IST -> Countdown until registration opens.
 * - Jan 1, 2027 00:00:00 IST to Feb 14, 2027 23:59:59 IST -> Remaining registration time (45-day window).
 * - After Feb 14, 2027 23:59:59 IST -> REGISTRATION CLOSED.
 */
export function computeRegistrationCountdown(
  nowMs: number,
  registrationOpenISO = '2027-01-01T00:00:00+05:30',
  registrationCloseISO = '2027-02-14T23:59:59+05:30'
): CountdownSnapshot {
  const openMs = Date.parse(registrationOpenISO);
  const closeMs = Date.parse(registrationCloseISO);

  if (nowMs < openMs) {
    const diff = Math.max(0, openMs - nowMs);
    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return {
      phase: 'BEFORE_OPEN',
      headline: 'REGISTRATION OPENS IN',
      sublabel: 'WINDOW: JAN 01 – FEB 14, 2027 (IST)',
      days: pad2(days),
      hours: pad2(hours),
      minutes: pad2(minutes),
      seconds: pad2(seconds),
      totalDaysRaw: days,
      progressPercent: 0,
      progressRatio: 0,
      isClosed: false,
    };
  }

  if (nowMs <= closeMs) {
    const diff = Math.max(0, closeMs - nowMs);
    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const windowSpan = Math.max(1, closeMs - openMs);
    const elapsed = Math.min(windowSpan, Math.max(0, nowMs - openMs));
    const ratio = elapsed / windowSpan;

    return {
      phase: 'OPEN',
      headline: 'REGISTRATION ENDS IN',
      sublabel: '45-DAY WINDOW // JAN 01 – FEB 14, 2027',
      days: pad2(days),
      hours: pad2(hours),
      minutes: pad2(minutes),
      seconds: pad2(seconds),
      totalDaysRaw: days,
      progressPercent: Math.round(ratio * 100),
      progressRatio: ratio,
      isClosed: false,
    };
  }

  return {
    phase: 'CLOSED',
    headline: 'REGISTRATION CLOSED',
    sublabel: 'HACKATHON DATE // 19 FEBRUARY 2027',
    days: '00',
    hours: '00',
    minutes: '00',
    seconds: '00',
    totalDaysRaw: 0,
    progressPercent: 100,
    progressRatio: 1,
    isClosed: true,
  };
}

export interface LiveEventTimerDisplay {
  status: SharedEventTimer['status'];
  headline: string;
  sublabel: string;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  totalHoursFormatted: string;
  remainingSeconds: number;
  progressRatio: number;
}

/**
 * Computes deterministic remaining time from server-authoritative timer state + clock skew.
 */
export function computeLiveEventTimerDisplay(
  timer: SharedEventTimer,
  clientNowMs: number,
  clockSkewMs = 0
): LiveEventTimerDisplay {
  let rem = Math.max(0, Math.floor(timer.remainingSecondsAtUpdate));
  if (timer.status === 'running') {
    const serverNowMs = clientNowMs + clockSkewMs;
    const elapsedSec = Math.max(0, (serverNowMs - Date.parse(timer.lastUpdatedAt)) / 1000);
    rem = Math.max(0, Math.floor(timer.remainingSecondsAtUpdate - elapsedSec));
  }

  const effectiveStatus = timer.status === 'running' && rem === 0 ? 'completed' : timer.status;
  const days = Math.floor(rem / 86400);
  const hours = Math.floor((rem % 86400) / 3600);
  const minutes = Math.floor((rem % 3600) / 60);
  const seconds = rem % 60;
  const totalHours = Math.floor(rem / 3600);

  const durationHrs = (timer.durationSeconds / 3600).toFixed(timer.durationSeconds % 3600 === 0 ? 0 : 1);
  const headlineMap: Record<SharedEventTimer['status'], string> = {
    idle: 'EVENT TIMER STANDBY',
    running: 'EVENT TIMER LIVE',
    paused: 'EVENT TIMER PAUSED',
    completed: 'HACKATHON COMPLETE',
  };

  const span = Math.max(1, timer.durationSeconds);
  const ratio = Math.min(1, Math.max(0, (span - rem) / span));

  return {
    status: effectiveStatus,
    headline: headlineMap[effectiveStatus],
    sublabel: `CONFIGURED: ${durationHrs} HRS // SYNCED TO SERVER`,
    days: pad2(days),
    hours: pad2(hours),
    minutes: pad2(minutes),
    seconds: pad2(seconds),
    totalHoursFormatted: `${pad2(totalHours)}:${pad2(minutes)}:${pad2(seconds)}`,
    remainingSeconds: rem,
    progressRatio: ratio,
  };
}
