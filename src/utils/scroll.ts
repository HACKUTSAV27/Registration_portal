/**
 * Reliably scrolls the viewport all the way to y=0 across desktop & mobile browsers
 * (bypassing scroll-padding-top / nested container / stale hash quirks).
 */
export function scrollPageToTop(behavior: ScrollBehavior = 'smooth'): void {
  if (typeof window === 'undefined') return;

  // Clear stale #section hash so repeated "Back to Top" clicks always work cleanly
  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const resolvedBehavior: ScrollBehavior =
    behavior === 'smooth' && prefersReduced ? 'auto' : behavior;

  const scrollingEl = document.scrollingElement as HTMLElement | null;

  if (resolvedBehavior === 'auto') {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (scrollingEl) scrollingEl.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    return;
  }

  // Initiate smooth scroll on window
  window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });

  // Safety guard: if smooth scroll gets cut short by a fixed/sticky reflow or CSS rule,
  // gently finish scrolling to exact top once movement stops.
  let lastY = window.scrollY;
  let stableTicks = 0;
  const startedAt = performance.now();

  const checkArrival = () => {
    const currentY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    if (currentY <= 1) {
      if (currentY !== 0) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
      return;
    }
    if (performance.now() - startedAt > 1800) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return;
    }
    if (Math.abs(currentY - lastY) < 1) {
      stableTicks += 1;
      if (stableTicks >= 4) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        if (scrollingEl) scrollingEl.scrollTop = 0;
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        return;
      }
    } else {
      stableTicks = 0;
      lastY = currentY;
    }
    window.requestAnimationFrame(checkArrival);
  };

  window.requestAnimationFrame(checkArrival);
}

/**
 * Smoothly scrolls to a section element by ID, accounting precisely for fixed header height.
 */
export function scrollToSectionById(id: string, headerOffsetPx = 82): void {
  if (typeof window === 'undefined') return;
  if (id === 'top') {
    scrollPageToTop('smooth');
    return;
  }
  const el = document.getElementById(id);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const targetY = Math.max(0, rect.top + window.scrollY - headerOffsetPx);
  window.scrollTo({ top: targetY, left: 0, behavior: 'smooth' });
}
