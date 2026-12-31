let activeGuardCancel: (() => void) | null = null;

function cancelActiveScrollGuard(): void {
  if (activeGuardCancel) {
    activeGuardCancel();
    activeGuardCancel = null;
  }
}

function getCurrentScrollY(): number {
  return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
}

function setInstantScrollY(y: number): void {
  const clamped = Math.max(0, y);
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo({ top: clamped, left: 0, behavior: 'auto' });
  const scrollingEl = document.scrollingElement as HTMLElement | null;
  if (scrollingEl) scrollingEl.scrollTop = clamped;
  if (clamped === 0) {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
  html.style.scrollBehavior = prevBehavior;
}

function attachCancelOnUserInput(onCancel: () => void): () => void {
  const cancel = () => onCancel();
  const onKeyDown = (e: KeyboardEvent) => {
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'PageUp' ||
      e.key === 'PageDown' ||
      e.key === 'Home' ||
      e.key === 'End' ||
      e.key === ' '
    ) {
      onCancel();
    }
  };
  window.addEventListener('touchstart', cancel, { passive: true, once: true });
  window.addEventListener('wheel', cancel, { passive: true, once: true });
  window.addEventListener('pointerdown', cancel, { passive: true, once: true });
  window.addEventListener('keydown', onKeyDown, { passive: true });
  return () => {
    window.removeEventListener('touchstart', cancel);
    window.removeEventListener('wheel', cancel);
    window.removeEventListener('pointerdown', cancel);
    window.removeEventListener('keydown', onKeyDown);
  };
}

/**
 * Reliably scrolls the viewport to y=0 across desktop & mobile browsers.
 * Cancels immediately if the user touches/scrolls so it never hijacks thumb scrolling.
 */
export function scrollPageToTop(behavior: ScrollBehavior = 'smooth'): void {
  if (typeof window === 'undefined') return;
  cancelActiveScrollGuard();

  // Clear stale #section hash so repeated "Back to Top" clicks always work cleanly
  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const resolvedBehavior: ScrollBehavior =
    behavior === 'smooth' && prefersReduced ? 'auto' : behavior;

  if (resolvedBehavior === 'auto') {
    setInstantScrollY(0);
    return;
  }

  const startY = getCurrentScrollY();
  if (startY <= 1) {
    setInstantScrollY(0);
    return;
  }

  let rafId = 0;
  let cancelled = false;
  let lastY = startY;
  let stableTicks = 0;
  const startedAt = performance.now();

  const stop = () => {
    cancelled = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    detachInput();
    if (activeGuardCancel === stop) {
      activeGuardCancel = null;
    }
  };

  const detachInput = attachCancelOnUserInput(stop);
  activeGuardCancel = stop;

  window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });

  // Safety guard: only finishes settling to y=0 if the browser cuts smooth scroll short
  // AND the user has not touched/scrolled the screen.
  const checkArrival = () => {
    if (cancelled) return;
    const currentY = getCurrentScrollY();
    if (currentY <= 1) {
      if (currentY !== 0) setInstantScrollY(0);
      stop();
      return;
    }
    if (performance.now() - startedAt > 1800) {
      setInstantScrollY(0);
      stop();
      return;
    }
    if (Math.abs(currentY - lastY) < 1) {
      stableTicks += 1;
      if (stableTicks >= 6) {
        setInstantScrollY(0);
        stop();
        return;
      }
    } else {
      stableTicks = 0;
      lastY = currentY;
    }
    rafId = window.requestAnimationFrame(checkArrival);
  };

  rafId = window.requestAnimationFrame(checkArrival);
}

/**
 * Smoothly scrolls to a section element by ID, accounting precisely for fixed header height.
 * Set `waitForLayout` when closing a mobile menu drawer in the same tick.
 */
export function scrollToSectionById(
  id: string,
  headerOffsetPx = 82,
  waitForLayout = false
): void {
  if (typeof window === 'undefined') return;
  if (id === 'top') {
    scrollPageToTop('smooth');
    return;
  }

  cancelActiveScrollGuard();

  const run = () => {
    const el = document.getElementById(id);
    if (!el) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rect = el.getBoundingClientRect();
    const targetY = Math.max(0, rect.top + getCurrentScrollY() - headerOffsetPx);

    if (prefersReduced) {
      setInstantScrollY(targetY);
      return;
    }

    let cancelled = false;
    const stop = () => {
      cancelled = true;
      detachInput();
      if (activeGuardCancel === stop) activeGuardCancel = null;
    };
    const detachInput = attachCancelOnUserInput(stop);
    activeGuardCancel = stop;

    window.scrollTo({ top: targetY, left: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      if (!cancelled) stop();
    }, 1200);
  };

  if (waitForLayout) {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(run);
    });
  } else {
    run();
  }
}
