// detail.js — match page in the Yalla Shoot live-match shape:
// score hero, tab strip, then panels (events / lineups / stats / league table).
import { formatTime, formatFullDate } from './fixtures.js';
import { escapeHtml, crestHtml } from './ui.js';
import { fetchStandings, standingsTable } from './tabs.js';

const GAME_API = 'https://webws.365scores.com/web/game/';
const STATS_API = 'https://webws.365scores.com/web/game/stats/';
const PARAMS = 'appTypeId=5&langId=27&timezoneName=Africa/Cairo&userCountryId=63&sportId=1';

export async function fetchGame(gameId) {
  const res = await fetch(`${GAME_API}?${PARAMS}&gameId=${encodeURIComponent(gameId)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !data.game) throw new Error('رد غير متوقع من المصدر');
  return data.game;
}

/** Statistics for one match, for one period filter (-1 whole match, 6 first half, 8 second half). */
export async function fetchStats(gameId, filterId = -1) {
  const url = `${STATS_API}?${PARAMS}&games=${encodeURIComponent(gameId)}` +
    (filterId === -1 ? '' : `&filterId=${encodeURIComponent(filterId)}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const NA = 'غير متاح';

/* Period filters the feed itself offers for a match. */
const STAT_FILTERS = [
  { id: -1, chip: 'المباراة', scope: 'إحصائيات المباراة كاملة' },
  { id: 6, chip: 'الشوط الأول', scope: 'إحصائيات الشوط الأول' },
  { id: 8, chip: 'الشوط الثاني', scope: 'إحصائيات الشوط الثاني' },
];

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

/** Read one team's lineup into starters (with pitch line/side), subs, absentees and coach. */
function lineupOf(game, team) {
  const lu = (team && team.lineups) || null;
  const members = (lu && lu.members) || [];
  const byId = new Map((game.members || []).map((m) => [m.id, m]));
  const pick = (m) => {
    const info = byId.get(m.id) || {};
    const num = info.jerseyNumber != null && info.jerseyNumber >= 0 ? String(info.jerseyNumber) : '';
    const yard = m.yardFormation || {};
    return {
      num,
      name: info.shortName || info.name || '',
      pos: (m.position && m.position.name) || '',
      line: yard.line || 0,
      side: yard.fieldSide != null ? yard.fieldSide : 50,
    };
  };
  const starters = members.filter((m) => m.statusText === 'Starting').map(pick)
    .sort((a, b) => (a.line - b.line) || (a.side - b.side));
  return {
    formation: (lu && lu.formation) || '',
    starters,
    subs: members.filter((m) => m.statusText === 'Substitute').map(pick),
    missing: members.filter((m) => m.statusText === 'Missing').map(pick),
    coach: members.filter((m) => m.statusText === 'Management').map(pick)[0] || null,
  };
}

/** The pitch: one flex row per formation line, attack at the top, keeper at the bottom. */
function pitchHtml(lu) {
  const lines = new Map();
  lu.starters.forEach((p) => {
    if (!lines.has(p.line)) lines.set(p.line, []);
    lines.get(p.line).push(p);
  });
  const rows = [...lines.keys()].sort((a, b) => b - a).map((ln) => {
    const players = lines.get(ln);
    // Each player owns an equal slot, so a crowded line shrinks its labels instead of overlapping them.
    return `<div class="mt-pitch-row${players.length >= 5 ? ' is-dense' : ''}">${players.map((p) => `<span class="mt-pl">
          <span class="mt-shirt">${escapeHtml(p.num)}</span>
          <span class="mt-pl-name">${escapeHtml(p.name)}</span>
        </span>`).join('')}</div>`;
  }).join('');
  return `<div class="mt-pitch">${rows}</div>`;
}

function chipsHtml(players, extraClass = '') {
  return `<div class="mt-lu-chips">${players.map((p) => `<span class="mt-chip${extraClass}">${p.num ? `<b>${escapeHtml(p.num)}</b>` : ''}${escapeHtml(p.name)}</span>`).join('')}</div>`;
}

function lineupBody(game, team, side, hidden) {
  const lu = lineupOf(game, team);
  const head = `<div class="mt-lu-head"><span class="mt-lu-team">${escapeHtml(team.name || '—')}</span>${lu.formation ? `<span class="mt-lu-form">${escapeHtml(lu.formation)}</span>` : ''}</div>`;
  if (!lu.starters.length) {
    return `<div class="mt-lu-body" data-lu-body="${side}"${hidden ? ' hidden' : ''}>
      ${head}
      ${naLine('التشكيلة لسه ما نزلتش للمباراة دي.')}
    </div>`;
  }
  const coach = lu.coach && lu.coach.name ? `<p class="mt-lu-coach">المدرب: ${escapeHtml(lu.coach.name)}</p>` : '';
  const subs = lu.subs.length ? `<h3 class="mt-lu-sub">البدلاء</h3>${chipsHtml(lu.subs)}` : '';
  const missing = lu.missing.length
    ? `<h3 class="mt-lu-sub">خارج القائمة</h3>${chipsHtml(lu.missing, ' is-miss')}<p class="mt-note">المصدر بيقول إنهم خارج القائمة، ومش بيقول السبب.</p>`
    : '';
  return `<div class="mt-lu-body" data-lu-body="${side}"${hidden ? ' hidden' : ''}>
      ${head}
      ${coach}
      ${pitchHtml(lu)}
      ${subs}
      ${missing}
    </div>`;
}

function lineupsPanel(game) {
  const home = game.homeCompetitor || {};
  const away = game.awayCompetitor || {};
  const homeLu = lineupOf(game, home);
  const awayLu = lineupOf(game, away);
  // No published lineup on either side: one honest line, no switch to nowhere.
  if (!homeLu.starters.length && !awayLu.starters.length) {
    return `<div class="mt-lu">${naLine('التشكيلة لسه ما نزلتش للمباراة دي.')}</div>`;
  }
  const first = homeLu.starters.length ? 'home' : 'away';
  const tab = (team, side) => `<button type="button" class="mt-lu-tab${side === first ? ' is-on' : ''}" data-lu-team="${side}">
      ${crestHtml(team, 18)}<span>${escapeHtml(team.name || '—')}</span>
    </button>`;
  return `<div class="mt-lu">
    <div class="mt-lu-switch">${tab(home, 'home')}${tab(away, 'away')}</div>
    ${lineupBody(game, home, 'home', first !== 'home')}
    ${lineupBody(game, away, 'away', first !== 'away')}
  </div>`;
}

/* ── stats panel ─────────────────────────────────────────────────────── */

/** A value that carries no information: "0", "0%", "0/0 (0%)", "0.00". */
function isZeroValue(v) {
  const digits = String(v == null ? '' : v).replace(/[^0-9]/g, '');
  return digits === '' || /^0+$/.test(digits);
}

/** One row per statistic, with each competitor's value and the feed's own percentage. */
function statRows(stats) {
  const map = new Map();
  stats.forEach((s) => {
    let r = map.get(s.id);
    if (!r) {
      r = {
        id: s.id,
        name: s.name || '',
        order: Number(s.order) || 0,
        cat: s.categoryName || '',
        catOrder: s.categoryOrder == null ? 0 : Number(s.categoryOrder),
        major: false,
        value: {},
        pct: {},
      };
      map.set(s.id, r);
    }
    r.value[s.competitorId] = s.value;
    r.pct[s.competitorId] = typeof s.valuePercentage === 'number' ? s.valuePercentage : null;
    if (s.isMajor) r.major = true;
    if (!r.cat && s.categoryName) r.cat = s.categoryName;
    if (s.categoryOrder != null) r.catOrder = Number(s.categoryOrder);
  });
  return [...map.values()].sort((a, b) => a.order - b.order);
}

function statRow(r, homeId, awayId) {
  const hv = r.value[homeId] != null ? String(r.value[homeId]) : NA;
  const av = r.value[awayId] != null ? String(r.value[awayId]) : NA;
  const hp = r.pct[homeId];
  const ap = r.pct[awayId];
  // Bars use the feed's own percentages. No percentage, no bar: never a split we made up.
  const hasSplit = hp != null && ap != null && hp + ap > 0;
  const bar = hasSplit
    ? `<div class="mt-stat-bar"><i class="is-home" style="width:${(hp * 100).toFixed(1)}%"></i><i class="is-away" style="width:${(ap * 100).toFixed(1)}%"></i></div>`
    : '';
  return `<div class="mt-stat">
      <div class="mt-stat-l"><span class="mt-sv is-home">${escapeHtml(hv)}</span><span class="mt-sn">${escapeHtml(r.name)}</span><span class="mt-sv is-away">${escapeHtml(av)}</span></div>
      ${bar}
    </div>`;
}

export function renderStats(data, game, filterId) {
  const home = game.homeCompetitor || {};
  const away = game.awayCompetitor || {};
  const stats = (data && data.statistics) || [];
  const filter = STAT_FILTERS.find((f) => f.id === filterId) || STAT_FILTERS[0];
  const missing = filterId === -1
    ? 'المصدر مش بيرجّع إحصائيات للمباراة دي.'
    : `المصدر مش بيرجّع إحصائيات ${filter.chip} للمباراة دي.`;

  if (game.statusGroup === 2) return naLine('المباراة لسه ما بدأت، فمفيش إحصائيات.');
  if (!stats.length) return naLine(missing);
  const rows = statRows(stats);
  const real = rows.some((r) => [home.id, away.id].some((id) => !isZeroValue(r.value[id])));
  if (!real) return naLine(missing);

  const legend = `<div class="mt-stat-legend"><span>${escapeHtml(home.name || '')}</span><span>${escapeHtml(away.name || '')}</span></div>`;
  const majors = rows.filter((r) => r.major);
  const groups = new Map();
  rows.filter((r) => !r.major).forEach((r) => {
    const key = r.cat || '';
    if (!groups.has(key)) groups.set(key, { name: key, order: r.catOrder, rows: [] });
    groups.get(key).rows.push(r);
  });
  const ordered = [...groups.values()].sort((a, b) => a.order - b.order);

  const majorHtml = majors.length
    ? `<div class="mt-stat-block">${majors.map((r) => statRow(r, home.id, away.id)).join('')}</div>`
    : '';
  const groupsHtml = ordered.map((g) => {
    const inner = g.rows.map((r) => statRow(r, home.id, away.id)).join('');
    if (!g.name) return `<div class="mt-stat-block">${inner}</div>`;
    return `<details class="mt-acc"><summary><span class="mt-acc-t">${escapeHtml(g.name)}</span><span class="mt-acc-c">${g.rows.length}</span></summary>${inner}</details>`;
  }).join('');

  return `${legend}${majorHtml}${groupsHtml}`;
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
        <div class="mt-sf-row" role="tablist">
          ${STAT_FILTERS.map((f, i) => `<button type="button" class="mt-sf${i === 0 ? ' is-on' : ''}" data-stat-filter="${f.id}" role="tab">${f.chip}</button>`).join('')}
        </div>
        <p class="mt-stat-scope" data-mt-scope>${STAT_FILTERS[0].scope}</p>
        <div class="mt-card" data-mt-stats>${naLine('بيحمّل الإحصائيات…')}</div>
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
    if (name === 'stats') loadStats(statFilter);
  };
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.mt)));

  /* lineup team switch: both squads are already rendered, this only toggles them. */
  const luTabs = [...root.querySelectorAll('.mt-lu-tab')];
  luTabs.forEach((b) => b.addEventListener('click', () => {
    const side = b.dataset.luTeam;
    luTabs.forEach((x) => x.classList.toggle('is-on', x === b));
    root.querySelectorAll('[data-lu-body]').forEach((body) => { body.hidden = body.dataset.luBody !== side; });
  }));

  /* stats: one request per period filter, cached; the label always names the period. */
  let statFilter = -1;
  const statCache = new Map();
  const chips = [...root.querySelectorAll('.mt-sf')];
  const scopeEl = root.querySelector('[data-mt-scope]');
  const statBox = root.querySelector('[data-mt-stats]');

  function paintStats(filterId) {
    const f = STAT_FILTERS.find((x) => x.id === filterId) || STAT_FILTERS[0];
    if (scopeEl) scopeEl.textContent = f.scope;
    chips.forEach((c) => c.classList.toggle('is-on', Number(c.dataset.statFilter) === filterId));
  }

  function loadStats(filterId) {
    if (!statBox) return;
    statFilter = filterId;
    paintStats(filterId);
    if (statCache.has(filterId)) { statBox.innerHTML = statCache.get(filterId); return; }
    statBox.innerHTML = naLine('بيحمّل الإحصائيات…');
    fetchStats(game.id, filterId)
      .then((data) => {
        const html = renderStats(data, game, filterId);
        statCache.set(filterId, html);
        if (statFilter === filterId && statBox.isConnected) statBox.innerHTML = html;
      })
      .catch(() => {
        if (statFilter === filterId && statBox.isConnected) statBox.innerHTML = naLine('تعذر تحميل الإحصائيات دلوقتي.');
      });
  }
  chips.forEach((c) => c.addEventListener('click', () => loadStats(Number(c.dataset.statFilter))));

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
