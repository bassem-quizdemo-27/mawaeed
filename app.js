// app.js — screen for the match-schedule app.
import {
  LEAGUES, fetchWindow, normalize, groupByDate, windowKeys,
  formatChipLabel, formatFullDate, formatTime, todayKey, formatDayLabel,
} from './fixtures.js?v=d10';
import CRESTS from './crest-map.js?v=d10';
import { escapeHtml, crestHtml, leagueCrestHtml } from './ui.js?v=d10';
import { fetchGame, renderDetail, detailSkeleton, wireDetail } from './detail.js?v=d10';
import {
  readFav, writeFav, fetchStandings, standingsTable, standingsSkeleton, profileView,
} from './tabs.js?v=d10';

const DAYS = windowKeys();

const state = {
  selected: initialDay(),
  matches: [],
  loading: true,
  error: null,
  updatedAt: null,
  liveOnly: new URLSearchParams(location.search).get('live') === '1',
  view: 'list',
  gameId: null,
  leagueId: null,
  tab: initialTab(),
  fav: readFav(),
  st: { loading: false, tables: null, selected: null },
};

const el = {
  daybar: document.getElementById('daybar'),
  content: document.getElementById('content'),
  refresh: document.getElementById('refresh'),
  liveToggle: document.getElementById('liveToggle'),
  liveToggleLabel: document.getElementById('liveToggleLabel'),
  back: document.getElementById('back'),
  tabbar: document.getElementById('tabbar'),
};

/* ── helpers ─────────────────────────────────────────────────────────── */

function initialTab() {
  const t = new URLSearchParams(location.search).get('tab');
  return ['matches', 'leagues', 'standings', 'profile'].includes(t) ? t : 'matches';
}

function initialDay() {
  try {
    const asked = new URLSearchParams(location.search).get('day');
    if (asked && DAYS.includes(asked)) return asked;
  } catch { /* no URL context */ }
  return todayKey();
}

function pillDate(dateKey) {
  const full = formatFullDate(dateKey);
  const parts = String(full).split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : full;
}

/* ── pieces ──────────────────────────────────────────────────────────── */

// Home score on the right, away on the left: each number is its own element so the
// bidi algorithm cannot swap them inside an RTL row.
function scoreMarkup(m, shown) {
  return `<span class="score"><b>${shown(m.home)}</b><i>-</i><b>${shown(m.away)}</b></span>`;
}

function matchCard(m) {
  const played = m.state === 'live' || m.state === 'finished';
  const drawn = played && m.home.score === m.away.score;
  const homeWins = played && !drawn && (m.home.score ?? 0) > (m.away.score ?? 0);
  const awayWins = played && !drawn && (m.away.score ?? 0) > (m.home.score ?? 0);
  const shown = (s) => (played && s.score !== null ? String(s.score) : '–');
  const plainEnd = /^(انتهت|انتهت للتو|Ended|Just Ended|Final Result Only)$/.test((m.statusText || '').trim());
  const display = m.state === 'live' ? 34 : 26;

  let cap = '';
  let value = '';
  let valueClass = 'score';
  let scoreHtml = '';
  if (m.state === 'live') {
    cap = m.minute || 'مباشر';
    scoreHtml = scoreMarkup(m, shown);
  } else if (m.state === 'finished') {
    cap = plainEnd ? 'انتهت' : (m.statusText || 'انتهت');
    scoreHtml = scoreMarkup(m, shown);
  } else {
    cap = /Postponed|مؤجل/i.test(m.statusText || '') ? 'مؤجلة' : '';
    value = formatTime(m.start);
    valueClass = 'kick';
  }

  const homeCls = homeWins ? ' is-winner' : awayWins ? ' is-loser' : '';
  const awayCls = awayWins ? ' is-winner' : homeWins ? ' is-loser' : '';

  return `<li class="match is-${m.state}" data-game="${m.id}" role="button" tabindex="0">
    <span class="team home"><span class="tname${homeCls}">${escapeHtml(m.home.name)}</span>${crestHtml(m.home, display)}</span>
    <span class="mid">${cap ? `<span class="cap">${escapeHtml(cap)}</span>` : ''}${scoreHtml || `<span class="kick">${value}</span>`}</span>
    <span class="team away">${crestHtml(m.away, display)}<span class="tname${awayCls}">${escapeHtml(m.away.name)}</span></span>
  </li>`;
}

function leagueSection(league) {
  return `<section class="section">
    <header class="lg-head">
      ${leagueCrestHtml(league.id)}
      <span class="lg-name">${escapeHtml(league.name)}</span>
      <span class="lg-country">${escapeHtml(league.country)}</span>
    </header>
    <ul class="matches">${league.matches.map(matchCard).join('')}</ul>
  </section>`;
}

function skeleton() {
  return `<div class="sk" aria-hidden="true">${'<div class="sk-card"></div>'.repeat(6)}</div>`;
}

function emptyState() {
  return `<div class="state">
    <span class="state-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 19 19" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
        <rect x="2.9" y="4.1" width="13.2" height="12" rx="2.6"/><path d="M2.9 7.9h13.2M6.6 2.4v2.5M12.4 2.4v2.5"/>
      </svg>
    </span>
    <p class="state-title">مفيش مباريات في الدوريات المتابعة</p>
    <p class="state-body">${LEAGUES.length} دوريات: ${LEAGUES.map((l) => l.country).filter((c, i, a) => a.indexOf(c) === i).join('، ')}</p>
    <button type="button" class="btn" id="goToday">روح على النهارده</button>
  </div>`;
}

function errorCopy(raw = state.error) {
  raw = String(raw || '');
  if (/fetch|network|load failed|timeout|abort/i.test(raw)) {
    return 'تعذر الاتصال بمصدر البيانات. اتأكد من الاتصال بالنت وجرب تاني.';
  }
  return 'مصدر البيانات رد بخطأ. جرب تاني بعد شوية.';
}

function errorState() {
  return `<div class="state">
    <span class="state-mark is-alert" aria-hidden="true">!</span>
    <p class="state-title">تعذر تحميل المواعيد</p>
    <p class="state-body">${errorCopy()}</p>
    <button type="button" class="btn is-teal" id="retry">حاول تاني</button>
    <p class="state-note">مفيش بيانات محفوظة بديلة، فمفيش مواعيد هتظهر غير لما المصدر يرد.</p>
  </div>`;
}

/* ── render ──────────────────────────────────────────────────────────── */

function liveMatches() {
  return state.matches.filter((m) => m.state === 'live');
}

function renderDayBar() {
  const i = DAYS.indexOf(state.selected);
  const count = state.liveOnly ? liveMatches().length : state.matches.filter((m) => m.dateKey === state.selected).length;
  el.daybar.innerHTML = `
    <span class="day-name">${escapeHtml(state.liveOnly ? 'مباشر الآن' : formatChipLabel(state.selected))}</span>
    <span class="date-pill">
      <button type="button" class="arrow" id="prevDay" aria-label="اليوم السابق" ${i <= 0 ? 'disabled' : ''}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
      </button>
      <span class="label">${escapeHtml(pillDate(state.selected))}</span>
      <button type="button" class="arrow" id="nextDay" aria-label="اليوم التالي" ${i >= DAYS.length - 1 ? 'disabled' : ''}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
      </button>
    </span>
    <button type="button" class="today-btn" id="todayBtn" ${state.selected === todayKey() ? 'hidden' : ''}>النهارده</button>
    <span class="day-count">${count ? `${count} مباراة` : ''}</span>`;

  const prev = document.getElementById('prevDay');
  const next = document.getElementById('nextDay');
  const today = document.getElementById('todayBtn');
  if (prev) prev.addEventListener('click', () => moveDay(-1));
  if (next) next.addEventListener('click', () => moveDay(1));
  if (today) today.addEventListener('click', () => selectDay(todayKey()));
}

function render() {
  if (state.view === 'detail') return;
  syncTab();
  if (state.tab === 'leagues') { renderLeagues(); return; }
  if (state.tab === 'standings') { renderStandings(); return; }
  if (state.tab === 'profile') { renderProfile(); return; }
  renderList();
}

function renderList() {
  const live = liveMatches();

  if (live.length && state.tab === 'matches') {
    el.liveToggle.hidden = false;
    el.liveToggleLabel.textContent = `مباشر ${live.length}`;
  } else {
    el.liveToggle.hidden = true;
    if (state.liveOnly && !state.loading) state.liveOnly = false;
  }
  el.liveToggle.setAttribute('aria-pressed', String(state.liveOnly));

  renderDayBar();

  if (state.loading && !state.matches.length) {
    el.content.innerHTML = skeleton();
    return;
  }
  if (state.error) {
    el.content.innerHTML = errorState();
    document.getElementById('retry').addEventListener('click', load);
    return;
  }

  if (state.liveOnly) {
    const byLeague = new Map();
    for (const m of live) {
      if (!byLeague.has(m.leagueId)) byLeague.set(m.leagueId, { id: m.leagueId, name: m.leagueName, country: m.country, priority: m.priority, matches: [] });
      byLeague.get(m.leagueId).matches.push(m);
    }
    const groups = [...byLeague.values()].sort((a, b) => a.priority - b.priority);
    el.content.innerHTML = groups.map(leagueSection).join('');
    return;
  }

  const day = groupByDate(state.matches, [state.selected])[0];
  if (day) {
    const fl = state.fav.leagues;
    const ft = state.fav.teams;
    day.leagues.sort((a, b) => {
      const fa = fl.includes(a.id) ? 0 : 1;
      const fb = fl.includes(b.id) ? 0 : 1;
      return fa !== fb ? fa - fb : a.priority - b.priority;
    });
    for (const lg of day.leagues) {
      lg.matches.sort((x, y) => {
        const fx = (ft.includes(x.home.id) || ft.includes(x.away.id)) ? 0 : 1;
        const fy = (ft.includes(y.home.id) || ft.includes(y.away.id)) ? 0 : 1;
        return fx !== fy ? fx - fy : (new Date(x.start) - new Date(y.start));
      });
    }
  }
  if (!day || day.leagues.length === 0) {
    el.content.innerHTML = emptyState();
    const go = document.getElementById('goToday');
    if (go) go.addEventListener('click', () => selectDay(todayKey()));
    return;
  }
  el.content.innerHTML = day.leagues.map(leagueSection).join('');
}

/* ── tabs ────────────────────────────────────────────────────────────── */

function syncTab() {
  document.body.dataset.tab = state.tab;
  if (!el.tabbar) return;
  el.tabbar.querySelectorAll('[data-tab]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.tab === state.tab);
  });
  el.daybar.hidden = state.tab !== 'matches';
  if (state.tab !== 'matches') el.liveToggle.hidden = true;
}

function setTab(tab, push = true) {
  state.tab = tab;
  state.view = 'list';
  state.leagueId = null;
  if (push) {
    const u = new URL(location.href);
    if (tab === 'matches') u.searchParams.delete('tab'); else u.searchParams.set('tab', tab);
    u.searchParams.delete('game');
    history.pushState({ tab }, '', u);
  }
  el.back.hidden = true;
  render();
  window.scrollTo({ top: 0 });
}

function uniqueTeams() {
  const map = new Map();
  for (const m of state.matches) {
    for (const side of [m.home, m.away]) {
      if (side && side.id && !map.has(side.id)) map.set(side.id, { id: side.id, name: side.name, color: side.color });
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

async function ensureStandings() {
  if (state.st.tables || state.st.loading) return;
  state.st.loading = true;
  const entries = await Promise.all(LEAGUES.map(async (l) => {
    try { return [l.id, await fetchStandings(l.id)]; } catch { return [l.id, null]; }
  }));
  state.st.tables = new Map(entries.filter(([, t]) => t));
  state.st.loading = false;
  if (!state.st.selected || !state.st.tables.has(state.st.selected)) {
    const fav = LEAGUES.find((l) => state.fav.leagues.includes(l.id) && state.st.tables.has(l.id));
    const egypt = LEAGUES.find((l) => l.id === 552 && state.st.tables.has(l.id));
    const first = LEAGUES.find((l) => state.st.tables.has(l.id));
    state.st.selected = (fav || egypt || first || {}).id || null;
  }
  render();
}

/* ── leagues tab ─────────────────────────────────────────────────────── */

/** The tracked club competitions and cups in order, then every competition the feed lists in the window. */
function leagueDirectory() {
  const seen = new Map();
  LEAGUES.forEach((l) => seen.set(l.id, { id: l.id, name: l.name, country: l.country, priority: l.priority, club: true }));
  for (const m of state.matches) {
    if (seen.has(m.leagueId)) continue;
    seen.set(m.leagueId, { id: m.leagueId, name: m.leagueName, country: m.country, priority: m.priority, club: false });
  }
  const counts = new Map();
  for (const m of state.matches) counts.set(m.leagueId, (counts.get(m.leagueId) || 0) + 1);
  return [...seen.values()]
    .sort((a, b) => a.priority - b.priority)
    .map((l) => ({ ...l, count: counts.get(l.id) || 0 }));
}

function renderLeagues() {
  if (state.leagueId != null) { renderLeaguePage(state.leagueId); return; }

  const dir = leagueDirectory();
  const row = (l) => `<li>
      <button type="button" class="lg-row" data-league="${l.id}">
        <span class="lg-row-mark">${leagueCrestHtml(l.id, 22) || '<span class="lg-row-dot" aria-hidden="true"></span>'}</span>
        <span class="lg-row-text">
          <span class="lg-row-name">${escapeHtml(l.name)}</span>
          <span class="lg-row-meta">${escapeHtml(l.country || '')}</span>
        </span>
        <span class="lg-row-count${l.count ? '' : ' is-quiet'}">${l.count ? `${l.count} مباراة` : 'مفيش مباريات'}</span>
        <svg class="lg-row-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </li>`;
  const club = dir.filter((l) => l.club);
  const nat = dir.filter((l) => !l.club);

  el.content.innerHTML = `
    <section class="section">
      <header class="lg-head"><span class="lg-name">الدوريات</span><span class="lg-country">${club.length} مسابقة</span></header>
      <ul class="lg-list">${club.map(row).join('')}</ul>
    </section>
    ${nat.length ? `<section class="section">
      <header class="lg-head"><span class="lg-name">بطولات المنتخبات</span><span class="lg-country">${nat.length}</span></header>
      <ul class="lg-list">${nat.map(row).join('')}</ul>
    </section>` : ''}`;

  el.content.querySelectorAll('[data-league]').forEach((b) => {
    b.addEventListener('click', () => {
      state.leagueId = Number(b.dataset.league);
      render();
      window.scrollTo({ top: 0 });
    });
  });
}

function renderLeaguePage(id) {
  const league = leagueDirectory().find((l) => l.id === id) || { id, name: 'مسابقة', country: '' };
  const games = state.matches.filter((m) => m.leagueId === id).sort((a, b) => a.startMs - b.startMs);
  const byDay = new Map();
  for (const m of games) {
    if (!byDay.has(m.dateKey)) byDay.set(m.dateKey, []);
    byDay.get(m.dateKey).push(m);
  }
  const fixtures = byDay.size
    ? [...byDay.keys()].sort().map((d) => `<section class="section">
        <header class="lg-head"><span class="lg-name">${escapeHtml(formatDayLabel(d))}</span><span class="lg-country">${escapeHtml(formatFullDate(d))}</span></header>
        <ul class="matches">${byDay.get(d).map(matchCard).join('')}</ul>
      </section>`).join('')
    : `<section class="section"><p class="na-line">مفيش مباريات للمسابقة دي في الأيام اللي بيحمّلها التطبيق.</p></section>`;

  el.content.innerHTML = `
    <button type="button" class="lg-back" id="lgBack">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      كل الدوريات
    </button>
    <section class="section">
      <header class="lg-head">
        ${leagueCrestHtml(id, 22)}
        <span class="lg-name">${escapeHtml(league.name)}</span>
        <span class="lg-country">${escapeHtml(league.country || '')}</span>
      </header>
      <div data-lg-table>${naLineBox('بيحمّل الترتيب…')}</div>
    </section>
    ${fixtures}`;

  const back = document.getElementById('lgBack');
  if (back) back.addEventListener('click', () => { state.leagueId = null; render(); window.scrollTo({ top: 0 }); });

  fetchStandings(id).then((table) => {
    const box = el.content.querySelector('[data-lg-table]');
    if (!box || state.leagueId !== id) return;
    box.innerHTML = table ? standingsTable(table) : naLineBox('المصدر مش بيرجّع جدول للمسابقة دي.');
  }).catch(() => {
    const box = el.content.querySelector('[data-lg-table]');
    if (box && state.leagueId === id) box.innerHTML = naLineBox('تعذر تحميل الترتيب دلوقتي.');
  });
}

function naLineBox(text) {
  return `<p class="na-line">${escapeHtml(text)}</p>`;
}

function renderStandings() {
  if (!state.st.tables) {
    el.content.innerHTML = standingsSkeleton();
    ensureStandings();
    return;
  }
  const withTables = LEAGUES.filter((l) => state.st.tables.has(l.id));
  if (!withTables.length) {
    el.content.innerHTML = `<div class="state">
      <span class="state-mark is-alert" aria-hidden="true">!</span>
      <p class="state-title">الترتيب مش متاح</p>
      <p class="state-body">المصدر مش بيرجّع جدول ترتيب للدوريات المتابعة دلوقتي.</p>
    </div>`;
    return;
  }
  const chips = withTables.map((l) => `<button type="button" class="lg-chip${l.id === state.st.selected ? ' is-on' : ''}" data-st-league="${l.id}">${escapeHtml(l.name)}</button>`).join('');
  const table = state.st.tables.get(state.st.selected);
  el.content.innerHTML = `<div class="lg-chips">${chips}</div>${table ? standingsTable(table) : '<p class="na-line">مفيش جدول للمسابقة دي.</p>'}
    <p class="detail-foot">الترتيب من 365scores، بيتحدث مع نتائج المصدر.</p>`;
  const activeChip = el.content.querySelector('.lg-chip.is-on');
  if (activeChip) activeChip.scrollIntoView({ inline: 'center', block: 'nearest' });
  el.content.querySelectorAll('[data-st-league]').forEach((b) => {
    b.addEventListener('click', () => { state.st.selected = Number(b.dataset.stLeague); render(); });
  });
}

function renderProfile() {
  const teams = uniqueTeams();
  el.content.innerHTML = profileView(state.fav, teams);
  el.content.querySelectorAll('[data-fav-league]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.favLeague);
      state.fav.leagues = state.fav.leagues.includes(id) ? state.fav.leagues.filter((x) => x !== id) : [...state.fav.leagues, id];
      writeFav(state.fav);
      render();
    });
  });
  el.content.querySelectorAll('[data-fav-team]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.favTeam);
      state.fav.teams = state.fav.teams.includes(id) ? state.fav.teams.filter((x) => x !== id) : [...state.fav.teams, id];
      writeFav(state.fav);
      render();
    });
  });
  const search = document.getElementById('favSearch');
  if (search) {
    search.addEventListener('input', () => {
      const q = search.value.trim();
      el.content.querySelectorAll('.fav-team').forEach((row) => {
        row.hidden = q ? !String(row.dataset.name || '').includes(q) : false;
      });
    });
  }
  const clear = document.getElementById('clearFav');
  if (clear) clear.addEventListener('click', () => {
    state.fav = { leagues: [], teams: [] };
    writeFav(state.fav);
    render();
  });
}

/* ── match detail ────────────────────────────────────────────────────── */

async function openDetail(gameId, push = true) {
  state.view = 'detail';
  state.gameId = String(gameId);
  if (push) {
    const u = new URL(location.href);
    u.searchParams.set('game', state.gameId);
    history.pushState({ game: state.gameId }, '', u);
  }
  el.back.hidden = false;
  el.daybar.hidden = true;
  el.liveToggle.hidden = true;
  el.content.innerHTML = detailSkeleton();
  window.scrollTo({ top: 0 });
  try {
    const game = await fetchGame(state.gameId);
    if (state.view !== 'detail' || state.gameId !== String(gameId)) return;
    el.content.innerHTML = renderDetail(game);
    wireDetail(el.content, game);
  } catch (err) {
    if (state.view !== 'detail' || state.gameId !== String(gameId)) return;
    el.content.innerHTML = `<div class="state">
      <span class="state-mark is-alert" aria-hidden="true">!</span>
      <p class="state-title">تعذر تحميل تفاصيل المباراة</p>
      <p class="state-body">${errorCopy(err && err.message)}</p>
      <button type="button" class="btn is-teal" id="retryDetail">حاول تاني</button>
    </div>`;
    const again = document.getElementById('retryDetail');
    if (again) again.addEventListener('click', () => openDetail(state.gameId, false));
  }
}

function closeDetail(push = true) {
  state.view = 'list';
  state.gameId = null;
  if (push) {
    const u = new URL(location.href);
    u.searchParams.delete('game');
    history.pushState({}, '', u);
  }
  el.back.hidden = true;
  el.daybar.hidden = false;
  render();
  window.scrollTo({ top: 0 });
}

/* ── interaction ─────────────────────────────────────────────────────── */

function selectDay(key) {
  if (!DAYS.includes(key)) return;
  state.liveOnly = false;
  if (key === state.selected) { render(); return; }
  state.selected = key;
  const u = new URL(location.href);
  u.searchParams.set('day', key);
  history.replaceState(null, '', u);
  el.content.classList.remove('is-swapping');
  void el.content.offsetWidth;
  el.content.classList.add('is-swapping');
  render();
}

function moveDay(step) {
  const i = DAYS.indexOf(state.selected);
  const next = DAYS[i + step];
  if (next) selectDay(next);
}

async function load() {
  state.loading = true;
  state.error = null;
  el.refresh.classList.add('is-busy');
  if (!state.matches.length) render();
  try {
    const payload = await fetchWindow(DAYS[0], DAYS[DAYS.length - 1]);
    state.matches = normalize(payload);
    state.updatedAt = new Date();
  } catch (err) {
    state.matches = [];
    state.updatedAt = null;
    state.error = err && err.message ? err.message : 'خطأ غير معروف';
  } finally {
    state.loading = false;
    el.refresh.classList.remove('is-busy');
    render();
  }
}

el.content.addEventListener('click', (e) => {
  const card = e.target.closest('.match');
  if (card && card.dataset.game) openDetail(card.dataset.game);
});
el.content.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const card = e.target.closest('.match');
  if (!card || !card.dataset.game) return;
  e.preventDefault();
  openDetail(card.dataset.game);
});
el.back.addEventListener('click', () => closeDetail());
if (el.tabbar) {
  el.tabbar.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setTab(b.dataset.tab));
  });
}
window.addEventListener('popstate', () => {
  const gid = new URLSearchParams(location.search).get('game');
  if (gid) openDetail(gid, false);
  else closeDetail(false);
});

el.refresh.addEventListener('click', () => {
  if (state.view === 'detail' && state.gameId) openDetail(state.gameId, false);
  else load();
});
el.liveToggle.addEventListener('click', () => {
  state.liveOnly = !state.liveOnly;
  render();
});

syncTab();
const bootGame = new URLSearchParams(location.search).get('game');
if (bootGame) openDetail(bootGame, false);
render();
load();
