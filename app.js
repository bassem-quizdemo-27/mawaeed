// app.js — screen for the match-schedule app.
import {
  LEAGUES, fetchWindow, normalize, groupByDate, windowKeys,
  formatChipLabel, formatFullDate, formatTime, todayKey,
} from './fixtures.js';
import CRESTS from './crest-map.js';

const DAYS = windowKeys();

const state = {
  selected: initialDay(),
  matches: [],
  loading: true,
  error: null,
  updatedAt: null,
  liveOnly: new URLSearchParams(location.search).get('live') === '1',
};

const el = {
  daybar: document.getElementById('daybar'),
  content: document.getElementById('content'),
  refresh: document.getElementById('refresh'),
  liveToggle: document.getElementById('liveToggle'),
  liveToggleLabel: document.getElementById('liveToggleLabel'),
};

/* ── helpers ─────────────────────────────────────────────────────────── */

function initialDay() {
  try {
    const asked = new URLSearchParams(location.search).get('day');
    if (asked && DAYS.includes(asked)) return asked;
  } catch { /* no URL context */ }
  return todayKey();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function pillDate(dateKey) {
  const full = formatFullDate(dateKey);
  const parts = String(full).split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : full;
}

function crestStyle(pos, display) {
  if (!pos) return '';
  // Sample each cell slightly zoomed so no neighbouring badge bleeds in at the edge.
  const zoom = 1.14;
  const scale = (display * zoom) / CRESTS.cell;
  const size = CRESTS.cols * CRESTS.cell * scale;
  const inset = (CRESTS.cell * scale - display) / 2;
  return `background-image:url(./crests.webp);background-size:${size.toFixed(2)}px auto;` +
    `background-position:${(-(pos.x * scale) - inset).toFixed(2)}px ${(-(pos.y * scale) - inset).toFixed(2)}px;`;
}

function crestHtml(team, display) {
  const pos = CRESTS.teams[String(team.id)];
  if (pos) return `<span class="crest" style="${crestStyle(pos, display)}"></span>`;
  const colour = team.color || '#7C8794';
  const initials = (team.symbolic || team.name || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '·';
  return `<span class="crest is-mono" style="background:${colour}">${escapeHtml(initials)}</span>`;
}

function leagueCrestHtml(leagueId) {
  const pos = CRESTS.leagues[String(leagueId)];
  if (!pos) return '';
  return `<span class="lg-crest" style="${crestStyle(pos, 18)}"></span>`;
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
  const display = m.state === 'live' ? 32 : 22;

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

  return `<li class="match is-${m.state}">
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

function errorCopy() {
  const raw = String(state.error || '');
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
  const live = liveMatches();

  if (live.length) {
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
  if (!day || day.leagues.length === 0) {
    el.content.innerHTML = emptyState();
    const go = document.getElementById('goToday');
    if (go) go.addEventListener('click', () => selectDay(todayKey()));
    return;
  }
  el.content.innerHTML = day.leagues.map(leagueSection).join('');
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

el.refresh.addEventListener('click', load);
el.liveToggle.addEventListener('click', () => {
  state.liveOnly = !state.liveOnly;
  render();
});

render();
load();
