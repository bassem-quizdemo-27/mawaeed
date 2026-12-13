// detail.js — match detail view: info, events, stats, head to head, lineups.
import { formatTime, formatFullDate } from './fixtures.js';
import { escapeHtml, crestHtml } from './ui.js';

const GAME_API = 'https://webws.365scores.com/web/game/';
const PARAMS = 'appTypeId=5&langId=27&timezoneName=Africa/Cairo&userCountryId=63&sportId=1';

export async function fetchGame(gameId) {
  const res = await fetch(`${GAME_API}?${PARAMS}&gameId=${encodeURIComponent(gameId)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !data.game) throw new Error('رد غير متوقع من المصدر');
  return data.game;
}

const NA = 'غير متاح';

// The feed returns a few event types in English; translate the label only.
const EVENT_LABELS = {
  'Substitution': 'تبديل',
  'Goal': 'هدف',
  'Own Goal': 'هدف عكسي',
  'Penalty': 'ركلة جزاء',
  'Yellow Card': 'بطاقة صفراء',
  'Red Card': 'بطاقة حمراء',
  'Second Yellow Card': 'بطاقة صفراء ثانية',
  'Woodwork': 'العارضة',
  'VAR': 'الفار',
};

function fact(label, value, note) {
  const na = !value;
  return `<div class="fact"><dt>${escapeHtml(label)}</dt>` +
    `<dd class="${na ? 'is-na' : ''}">${escapeHtml(na ? NA : value)}${note ? `<span class="fact-note">${escapeHtml(note)}</span>` : ''}</dd></div>`;
}

function section(title, body, extraClass = '') {
  return `<section class="card ${extraClass}"><h2 class="card-title">${escapeHtml(title)}</h2>${body}</section>`;
}

function naLine(text) {
  return `<p class="na-line">${escapeHtml(text)}</p>`;
}

/* ── hero ────────────────────────────────────────────────────────────── */

function hero(game) {
  const played = game.statusGroup === 3 || game.statusGroup === 4;
  const home = game.homeCompetitor || {};
  const away = game.awayCompetitor || {};
  const drawn = played && home.score === away.score;
  const homeWins = played && !drawn && (home.score ?? 0) > (away.score ?? 0);
  const awayWins = played && !drawn && (away.score ?? 0) > (home.score ?? 0);

  const status = game.statusGroup === 3
    ? (game.gameTimeDisplay || 'مباشر')
    : game.statusGroup === 4
      ? (game.statusText || 'انتهت')
      : formatFullDate(String(game.startTime).slice(0, 10));

  const middle = played
    ? `<span class="hero-score"><b>${home.score ?? '–'}</b><i>-</i><b>${away.score ?? '–'}</b></span>`
    : `<span class="hero-kick">${formatTime(game.startTime)}</span>`;

  const meta = [];
  if (game.venue && game.venue.name) meta.push(game.venue.name);
  if (game.venue && game.venue.attendance) meta.push(`الحضور ${Number(game.venue.attendance).toLocaleString('en-US')}`);

  return `<section class="hero">
    <div class="hero-league">${escapeHtml(game.competitionDisplayName || '')}</div>
    <div class="hero-main">
      <div class="hero-team">
        ${crestHtml(home, 44, 'crest-lg')}
        <span class="hero-name${homeWins ? ' is-winner' : awayWins ? ' is-loser' : ''}">${escapeHtml(home.name || '—')}</span>
      </div>
      <div class="hero-mid">
        ${middle}
        <span class="hero-status${game.statusGroup === 3 ? ' is-live' : ''}">${escapeHtml(status)}</span>
      </div>
      <div class="hero-team">
        ${crestHtml(away, 44, 'crest-lg')}
        <span class="hero-name${awayWins ? ' is-winner' : homeWins ? ' is-loser' : ''}">${escapeHtml(away.name || '—')}</span>
      </div>
    </div>
    ${meta.length ? `<div class="hero-meta">${meta.map((m) => `<span>${escapeHtml(m)}</span>`).join('<i class="dot"></i>')}</div>` : ''}
  </section>`;
}

/* ── sections ────────────────────────────────────────────────────────── */

function factsSection(game) {
  const rn = (game.roundName || '').trim();
  const round = game.roundNum
    ? (rn && rn !== 'الجولة' ? `${rn} ${game.roundNum}` : String(game.roundNum))
    : rn;
  const ref = (game.officials || [])[0];
  const rows = [
    fact('الجولة', round),
    fact('الملعب', game.venue && game.venue.name),
    fact('الحكم', ref && ref.name),
    fact('المعلق', ''),
    fact('القناة الناقلة', ''),
  ];
  return section('معلومات المباراة', `<dl class="facts">${rows.join('')}</dl>` +
    `<p class="card-foot">المعلق والقناة مش بيرجعهم المصدر لأي مباراة، عشان كده مكتوب غير متاح بدل اسم مخترع.</p>`);
}

function eventsSection(game) {
  const byId = new Map((game.members || []).map((m) => [m.id, m]));
  const events = (game.events || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));

  if (game.statusGroup === 2) {
    return section('أحداث المباراة', naLine('المباراة لسه ما بدأتش، فمفيش أحداث.'));
  }
  if (!events.length) {
    return section('أحداث المباراة', naLine('المصدر مرجّعش أي أحداث للمباراة دي.'));
  }

  const rows = events.map((e) => {
    const member = byId.get(e.playerId);
    const name = member ? member.name : '';
    const rawType = (e.eventType && e.eventType.name) || '';
    const type = EVENT_LABELS[rawType] || rawType;
    const rawSub = e.eventType && e.eventType.subTypeName ? e.eventType.subTypeName : '';
    const sub = /^(هدف ميداني|هدف من ضربة جزاء|هدف عادي)$/.test(rawSub) && rawSub !== 'هدف من ضربة جزاء' ? '' : rawSub;
    const isHome = e.competitorId === game.homeCompetitor.id;
    const team = isHome ? game.homeCompetitor : game.awayCompetitor;
    return `<li class="ev">
      <span class="ev-min">${escapeHtml(e.gameTimeDisplay || '')}</span>
      <span class="ev-body">
        <span class="ev-type">${escapeHtml(type)}${sub ? ` <em>${escapeHtml(sub)}</em>` : ''}</span>
        ${name ? `<span class="ev-player">${escapeHtml(name)}</span>` : ''}
      </span>
      <span class="ev-side">${crestHtml(team, 16)}</span>
    </li>`;
  }).join('');

  return section('أحداث المباراة', `<ul class="events">${rows}</ul>`);
}

function statsSection() {
  return section('الإحصائيات', naLine('إحصائيات المباراة مش متاحة من المصدر.'));
}

function h2hSection() {
  return section('تاريخ المواجهات', naLine('تاريخ المواجهات ونسب الفوز مش متاحة من المصدر.'));
}

function lineupsSection(game) {
  const build = (team, sideClass) => {
    const lu = team.lineups;
    if (!lu || !lu.members || !lu.members.length) {
      return `<div class="lu-team ${sideClass}"><div class="lu-head"><span>${escapeHtml(team.name || '—')}</span></div>${naLine('التشكيلة مش منشورة للمباراة دي.')}</div>`;
    }
    const byId = new Map((game.members || []).map((m) => [m.id, m]));
    const starting = lu.members.filter((m) => m.statusText === 'Starting')
      .sort((a, b) => {
        const la = a.yardFormation ? a.yardFormation.line : 99;
        const lb = b.yardFormation ? b.yardFormation.line : 99;
        if (la !== lb) return la - lb;
        const fa = a.yardFormation ? a.yardFormation.fieldPosition : 99;
        const fb = b.yardFormation ? b.yardFormation.fieldPosition : 99;
        return fa - fb;
      });
    const subs = lu.members.filter((m) => m.statusText === 'Substitute');
    const row = (m) => {
      const info = byId.get(m.id) || {};
      const num = info.jerseyNumber != null ? info.jerseyNumber : '';
      const nm = info.name || info.shortName || '';
      const pos = m.position && m.position.name ? m.position.name : '';
      return `<li class="lu-row"><span class="lu-num">${escapeHtml(num)}</span><span class="lu-name">${escapeHtml(nm)}</span><span class="lu-pos">${escapeHtml(pos)}</span></li>`;
    };
    return `<div class="lu-team ${sideClass}">
      <div class="lu-head"><span>${escapeHtml(team.name || '—')}</span>${lu.formation ? `<span class="lu-form">${escapeHtml(lu.formation)}</span>` : ''}</div>
      <ol class="lu-list">${starting.map(row).join('')}</ol>
      ${subs.length ? `<p class="lu-subs">البدلاء: ${escapeHtml(subs.map((m) => (byId.get(m.id) || {}).shortName || (byId.get(m.id) || {}).name || '').filter(Boolean).join('، '))}</p>` : ''}
    </div>`;
  };

  const body = `<div class="lineups">${build(game.homeCompetitor, 'is-home')}${build(game.awayCompetitor, 'is-away')}</div>`;
  return section('التشكيلة', body);
}

/* ── entry ───────────────────────────────────────────────────────────── */

export function renderDetail(game) {
  return `<div class="detail">
    ${hero(game)}
    ${factsSection(game)}
    ${eventsSection(game)}
    ${statsSection()}
    ${h2hSection()}
    ${lineupsSection(game)}
    <p class="detail-foot">المصدر 365scores. أي خانة مكتوب فيها غير متاح معناها إن المصدر مش بيرجّعها للمباراة دي، ومش بنكتب حاجة من عندنا.</p>
  </div>`;
}

export function detailSkeleton() {
  return `<div class="detail">
    <div class="hero is-loading"><div class="sk-line w60"></div><div class="sk-line w80"></div><div class="sk-line w40"></div></div>
    <div class="card"><div class="sk-line w40"></div><div class="sk-line w80"></div><div class="sk-line w70"></div></div>
    <div class="card"><div class="sk-line w40"></div><div class="sk-line w80"></div></div>
  </div>`;
}
