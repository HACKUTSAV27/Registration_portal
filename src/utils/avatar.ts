/**
 * Generates an obsidian-black & metallic crimson default HackUtsav avatar SVG data URI.
 * Ensures zero broken images or blank placeholders when no custom photo is uploaded.
 */
export function buildDefaultAvatarUrl(name: string, highlightCrimson = true): string {
  const parts = String(name || 'HU')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const rawInitials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'HU').toUpperCase();
  const initials = rawInitials
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const strokeColor = highlightCrimson ? '#B5122A' : '#D8D2C5';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <defs>
      <radialGradient id="huAvBg" cx="50%" cy="35%" r="70%">
        <stop offset="0%" stop-color="#300009"/>
        <stop offset="100%" stop-color="#050506"/>
      </radialGradient>
    </defs>
    <rect width="160" height="160" fill="url(#huAvBg)"/>
    <circle cx="80" cy="80" r="70" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-opacity="0.85"/>
    <circle cx="80" cy="80" r="61" fill="none" stroke="rgba(216,210,197,0.22)" stroke-width="1" stroke-dasharray="7 5"/>
    <text x="80" y="92" text-anchor="middle" font-family="Orbitron, sans-serif" font-size="42" font-weight="700" fill="#D8D2C5" letter-spacing="2">${initials}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
