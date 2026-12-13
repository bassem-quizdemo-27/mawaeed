// ui.js — shared bits used by the list and the match detail view.
import CRESTS from './crest-map.js?v=958365c';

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
  return `<span class="${cls} is-mono" style="${box}background:${colour}">${escapeHtml(initials)}</span>`;
}

export function leagueCrestHtml(leagueId, display = 20) {
  const pos = CRESTS.leagues[String(leagueId)];
  if (!pos) return '';
  return `<span class="lg-crest" style="${crestStyle(pos, display)}"></span>`;
}
