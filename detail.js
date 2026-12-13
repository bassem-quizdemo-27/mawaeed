// detail.js — match page in the Yalla Shoot live-match shape:
// score hero, tab strip, then panels (events / lineups / stats / league table).
import { formatTime, formatFullDate } from './fixtures.js?v=958365c';
import { escapeHtml, crestHtml } from './ui.js?v=958365c';
import { fetchStandings, standingsTable } from './tabs.js?v=958365c';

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

const ICONS = {
  goal: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.4l3.6 2.6-1.4 4.2h-4.4L8.4 10z" fill="currentColor"/></svg>',
  card: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="7.4" y="4.4" width="9.2" height="15.2" rx="1.8" fill="currentColor"/></svg>',
  sub: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 8h7.4l-2-2M17 16H9.6l2 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  ball: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="7.6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
};

function iconFor(type) {
  if (/هدف|ركلة جزاء/.test(type)) return { cls: 'is-goal', svg: ICONS.goal };
  if (/بطاقة/.test(type)) return { cls: 'is-card', svg: ICONS.card };
  if (/تبديل/.test(type)) return { cls: 'is-sub', svg: ICONS.sub };
  return { cls: '', svg: ICONS.ball };
}

function naLine(text) {
  return `<p class="na-line">${escapeHtml(text)}</p>`;
}

/* ── hero ────────────────────────────────────────────────────────────── */

function hero(game) {
  const live = game.statusGroup === 3;
  const played = live || game.statusGroup === 4;
  const home = game.homeCompetitor || {};
  const away = game.awayCompetitor || {};
  const drawn = played && home.score === away.score;
  const homeWins = played && !drawn && (home.score ?? 0) > (away.score ?? 0);
  const awayWins = played && !drawn && (away.score ?? 0) > (home.score ?? 0);

  let clock;
  if (live) {
    clock = `<span class="mt-clock is-live"><i></i>${escapeHtml(`${game.statusText || 'مباشر'} ${game.gameTimeDisplay || ''}`.trim())}</span>`;
  } else if (game.statusGroup === 4) {
    clock = `<span class="mt-clock">${escapeHtml(game.statusText || 'انتهت')}</span>`;
  } else {
    clock = `<span class="mt-clock is-soon">${escapeHtml(formatTime(game.startTime))}</span>`;
  }

  const digits = (s) => (played && s.score !== null && s.score !== undefined ? String(s.score) : '–');
  const meta = [];
  if (game.venue && game.venue.name) meta.push(escapeHtml(game.venue.name));
  meta.push(escapeHtml(formatFullDate(String(game.startTime).slice(0, 10))));
  meta.push(escapeHtml(formatTime(game.startTime)));

  return `<section class="mt-hero">
    <div class="mt-league">
      <span class="mt-lg-name">${escapeHtml(game.competitionDisplayName || '')}</span>
      ${game.roundNum ? `<span class="mt-round">الجولة ${escapeHtml(String(game.roundNum))}</span>` : ''}
    </div>
    <div class="mt-head">
      <div class="mt-side">
        ${crestHtml(home, 46, 'crest-lg')}
        <span class="mt-name${homeWins ? ' is-winner' : awayWins ? ' is-loser' : ''}">${escapeHtml(home.name || '—')}</span>
      </div>
      <div class="mt-mid">
        <span class="mt-digit">${digits(home)}</span>
        ${clock}
        <span class="mt-digit">${digits(away)}</span>
      </div>
      <div class="mt-side">
        ${crestHtml(away, 46, 'crest-lg')}
        <span class="mt-name${awayWins ? ' is-winner' : homeWins ? ' is-loser' : ''}">${escapeHtml(away.name || '—')}</span>
      </div>
    </div>
    <div class="mt-meta">${meta.join('<i>·</i>')}</div>
  </section>`;
}

/* ── events panel ────────────────────────────────────────────────────── */

function eventsCard(game) {
  if (game.statusGroup === 2) return naLine('المباراة لسه ما بدأتش، فمفيش أحداث.');
  const events = (game.events || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  if (!events.length) return naLine('المصدر مرجّعش أي أحداث للمباراة دي.');

  const byId = new Map((game.members || []).map((m) => [m.id, m]));
  const rows = events.map((e) => {
    const member = byId.get(e.playerId);
    const name = member ? member.name : '';
    const rawType = (e.eventType && e.eventType.name) || '';
    const type = EVENT_LABELS[rawType] || rawType;
    const rawSub = e.eventType && e.eventType.subTypeName ? e.eventType.subTypeName : '';
    const sub = rawSub === 'هدف من ضربة جزاء' ? rawSub : '';
    const ic = iconFor(type);
    const isHome = e.competitorId === game.homeCompetitor.id;
    const team = isHome ? game.homeCompetitor : game.awayCompetitor;
    return `<li class="mt-ev">
      <span class="mt-ev-min">${escapeHtml(e.gameTimeDisplay || '')}</span>
      <span class="mt-ev-ico ${ic.cls}">${ic.svg}</span>
      <span class="mt-ev-main">
        <span class="mt-ev-name">${escapeHtml(name || type)}</span>
        ${name ? `<span class="mt-ev-type">${escapeHtml(type)}${sub ? ` · ${escapeHtml(sub)}` : ''}</span>` : ''}
      </span>
      <span class="mt-ev-crest">${crestHtml(team, 18)}</span>
    </li>`;
  }).join('');

  return `<ul class="mt-events">${rows}</ul>`;
}

function matchInfoCard(game) {
  const rn = (game.roundName || '').trim();
  const round = game.roundNum ? (rn && rn !== 'الجولة' ? `${rn} ${game.roundNum}` : String(game.roundNum)) : rn;
  const ref = (game.officials || [])[0];
  const rows = [
    ['الجولة', round || ''],
    ['الملعب', (game.venue && game.venue.name) || ''],
    ['الحكم', (ref && ref.name) || ''],
  ].map(([k, v]) => `<div class="mt-kv"><span>${escapeHtml(k)}</span><b class="${v ? '' : 'is-na'}">${escapeHtml(v || NA)}</b></div>`).join('');

  return `<div class="mt-kv-list">${rows}</div>
    <table class="mt-broadcast">
      <thead><tr><th>القناة</th><th>المعلق</th></tr></thead>
      <tbody><tr><td class="is-na">${NA}</td><td class="is-na">${NA}</td></tr></tbody>
    </table>
    <p class="mt-note">المصدر مش بيرجّع القناة ولا المعلق لأي مباراة، عشان كده مكتوب غير متاح بدل اسم مخترع.</p>`;
}

/* ── lineups panel ───────────────────────────────────────────────────── */

function lineupsPanel(game) {
  const build = (team) => {
    const lu = team.lineups;
    if (!lu || !lu.members || !lu.members.length) {
      return `<div class="mt-lu"><div class="mt-lu-head"><span>${escapeHtml(team.name || '—')}</span></div>${naLine('التشكيلة مش منشورة للمباراة دي.')}</div>`;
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
      return `<li class="mt-lu-row"><span class="mt-lu-num">${escapeHtml(num)}</span><span class="mt-lu-name">${escapeHtml(nm)}</span><span class="mt-lu-pos">${escapeHtml(pos)}</span></li>`;
    };
    return `<div class="mt-lu">
      <div class="mt-lu-head"><span>${escapeHtml(team.name || '—')}</span>${lu.formation ? `<span class="mt-lu-form">${escapeHtml(lu.formation)}</span>` : ''}</div>
      <ol class="mt-lu-list">${starting.map(row).join('')}</ol>
      ${subs.length ? `<p class="mt-lu-subs">البدلاء: ${escapeHtml(subs.map((m) => (byId.get(m.id) || {}).shortName || (byId.get(m.id) || {}).name || '').filter(Boolean).join('، '))}</p>` : ''}
    </div>`;
  };
  return build(game.homeCompetitor) + build(game.awayCompetitor);
}

/* ── entry ───────────────────────────────────────────────────────────── */

export function renderDetail(game) {
  return `<div class="detail mt">
    ${hero(game)}
    <nav class="mt-tabs" role="tablist">
      <button type="button" class="mt-tab is-on" data-mt="events" role="tab">الأحداث</button>
      <button type="button" class="mt-tab" data-mt="lineups" role="tab">التشكيلة</button>
      <button type="button" class="mt-tab" data-mt="stats" role="tab">الإحصائيات</button>
      <button type="button" class="mt-tab" data-mt="table" role="tab">الترتيب</button>
    </nav>
    <div class="mt-panels">
      <div class="mt-panel" data-panel="events">
        <h2 class="mt-title">الأحداث</h2>
        <div class="mt-card">${eventsCard(game)}</div>
        <h2 class="mt-title">معلومات اللقاء</h2>
        <div class="mt-card">${matchInfoCard(game)}</div>
        <p class="detail-foot">المصدر 365scores. أي خانة مكتوب فيها غير متاح معناها إن المصدر مش بيرجّعها للمباراة دي، ومش بنكتب حاجة من عندنا.</p>
      </div>
      <div class="mt-panel" data-panel="lineups" hidden>
        <h2 class="mt-title">التشكيلة</h2>
        ${lineupsPanel(game)}
      </div>
      <div class="mt-panel" data-panel="stats" hidden>
        <h2 class="mt-title">الإحصائيات</h2>
        <div class="mt-card">${naLine('المصدر مش بيرجّع إحصائيات لأي مباراة، عشان كده مفيش أرقام هنا.')}</div>
      </div>
      <div class="mt-panel" data-panel="table" hidden>
        <h2 class="mt-title">ترتيب المسابقة</h2>
        <div class="mt-card" data-mt-table>${naLine('بيحمّل الترتيب…')}</div>
      </div>
    </div>
  </div>`;
}

/** Wire the tab strip; the league table loads the first time its tab opens. */
export function wireDetail(root, game) {
  const tabs = [...root.querySelectorAll('.mt-tab')];
  const panels = [...root.querySelectorAll('.mt-panel')];
  const show = (name) => {
    tabs.forEach((t) => t.classList.toggle('is-on', t.dataset.mt === name));
    panels.forEach((p) => { p.hidden = p.dataset.panel !== name; });
    if (name === 'table') loadTable();
  };
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.mt)));

  let tablePromise = null;
  function loadTable() {
    const box = root.querySelector('[data-mt-table]');
    if (!box || tablePromise) return;
    const compId = game.competitionId;
    if (!compId) { box.innerHTML = naLine('المسابقة مش معروفة للمباراة دي.'); return; }
    tablePromise = fetchStandings(compId)
      .then((table) => {
        box.innerHTML = table
          ? standingsTable(table)
          : naLine('المصدر مش بيرجّع جدول للمسابقة دي.');
      })
      .catch(() => { box.innerHTML = naLine('تعذر تحميل الترتيب دلوقتي.'); });
  }
}

export function detailSkeleton() {
  return `<div class="detail mt">
    <div class="mt-hero is-loading"><div class="sk-line w60"></div><div class="sk-line w80"></div><div class="sk-line w40"></div></div>
  </div>`;
}
