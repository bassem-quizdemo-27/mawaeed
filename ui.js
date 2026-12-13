// ui.js — shared bits used by the list and the match detail view.
import CRESTS from './crest-map.js?v=d8';

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function crestStyle(pos, display) {
  if (!pos) return '';
  // Sample each cell slightly zoomed so no neighbouring badge bleeds in at the edge.
  const zoom = 1.14;
  const scale = (display * zoom) / CRESTS.cell;
  const size = CRESTS.cols * CRESTS.cell * scale;
  const inset = (CRESTS.cell * scale - display) / 2;
  return `background-image:url(./crests.webp);background-size:${size.toFixed(2)}px auto;` +
    `background-position:${(-(pos.x * scale) - inset).toFixed(2)}px ${(-(pos.y * scale) - inset).toFixed(2)}px;`;
}

function monoInk(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return '#fff';
  let c = m[1];
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? '#0B1014' : '#fff';
}

export function crestHtml(team, display, extra = '') {
  const cls = 'crest' + (extra ? ' ' + extra : '');
  // The sprite window is computed for one exact pixel size, so the box must be
  // set inline; letting CSS size it instead shifts the crop and the neighbouring
  // badge bleeds into the circle.
  const box = `width:${display}px;height:${display}px;`;
  const pos = CRESTS.teams[String(team.id)];
  if (pos) return `<span class="${cls}" style="${box}${crestStyle(pos, display)}"></span>`;
  const colour = team.color || '#7C8794';
  const initials = (team.symbolic || team.name || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '·';
  // Monogram tiles take the club colour, so the letters need an ink that reads on it:
  // a light colour (white, yellow) gets dark ink instead of invisible white.
  const ink = monoInk(colour);
  return `<span class="${cls} is-mono" style="${box}background:${colour};color:${ink}">${escapeHtml(initials)}</span>`;
}

export function leagueCrestHtml(leagueId, display = 20) {
  const pos = CRESTS.leagues[String(leagueId)];
  if (!pos) return '';
  return `<span class="lg-crest" style="${crestStyle(pos, display)}"></span>`;
}
