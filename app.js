// app.js — screen for the match-schedule app.
import {
  LEAGUES, fetchWindow, normalize, groupByDate, windowKeys,
  formatChipLabel, formatFullDate, formatTime, todayKey,
} from './fixtures.js';
import CRESTS from './crest-map.js';

const DAYS = windowKeys();
const CREST_DISPLAY = 21;
const FEATURED_LEAGUE = 552; // Egyptian Premier League

const state = {
  selected: initialDay(),
  matches: [],
  loading: true,
  error: null,
  updatedAt: null,
  firstPaint: true,
};

const el = {
  days: document.getElementById('days'),
  content: document.getElementById('content'),
  refresh: document.getElementById('refresh'),
  livePill: document.getElementById('livePill'),
  liveCount: document.getElementById('liveCount'),
};

/* ── helpers ─────────────────────────────────────────────────────────── */

function initialDay() {
  try {
    const asked = new URLSearchParams(location.search).get('day');
    if (asked && DAYS.includes(asked)) return asked;
  } catch { /* no URL context */ }
  return todayKey();
}

function dayNumber(key) {
  return String(Number(key.slice(8, 10)));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function crestStyle(pos, display) {
  if (!pos) return '';
  const scale = display / CRESTS.cell;
  return `background-image:url(./crests.webp);background-size:${CRESTS.cols * display}px ${CRESTS.rows * display}px;` +
    `background-position:${-(pos.x * scale).toFixed(2)}px ${-(pos.y * scale).toFixed(2)}px;`;
}

function crestHtml(team, display = CREST_DISPLAY, extra = '') {
  const cls = 'crest' + (extra ? ' ' + extra : '');
  const pos = CRESTS.teams[String(team.id)];
  if (pos) return `<span class="${cls}" style="${crestStyle(pos, display)}"></span>`;
  const colour = team.color || '#2A2E33';
  const initials = (team.symbolic || team.name || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '·';
  return `<span class="${cls} is-mono" style="background:${colour}">${escapeHtml(initials)}</span>`;
}

/* ── day strip ───────────────────────────────────────────────────────── */

function renderDays() {
  el.days.innerHTML = DAYS.map((key) => {
    const on = key === state.selected;
    const today = key === todayKey();
    const classes = ['day'];
    if (today) classes.push('is-today');
    if (on) classes.push('is-on');
    return `<button type="button" class="${classes.join(' ')}" data-day="${key}"
      aria-pressed="${on}" ${today ? 'aria-current="date"' : ''}>
      <span>${formatChipLabel(key)}</span><span class="day-num">${dayNumber(key)}</span>
    </button>`;
  }).join('');
}

/* ── rows ────────────────────────────────────────────────────────────── */

function matchRow(m) {
  const played = m.state === 'live' || m.state === 'finished';
  const drawn = played && m.home.score === m.away.score;
  const homeWins = played && !drawn && m.home.score > m.away.score;
  const awayWins = played && !drawn && m.away.score > m.home.score;

  const status = m.state === 'live'
    ? `<span class="minute"><i aria-hidden="true"></i>${escapeHtml(m.minute || 'مباشر')}</span>`
    : m.state === 'scheduled'
      ? (/Postponed/i.test(m.statusText)
        ? `<span class="tag">مؤجلة</span>`
        : `<span class="kick">${formatTime(m.start)}</span>`)
      : (/^(انتهت|انتهت للتو|Ended|Just Ended|Final Result Only)$/.test((m.statusText || '').trim())
        ? ''
        : `<span class="tag">${escapeHtml(m.statusText || '')}</span>`);

  const score = (side) => (played && side.score !== null ? String(side.score) : '');

  return `<li class="match is-${m.state}">
    ${crestHtml(m.home, CREST_DISPLAY, 'crest-a')}
    <span class="tname name-a${homeWins ? ' is-winner' : awayWins ? ' is-loser' : ''}">${escapeHtml(m.home.name)}</span>
    <span class="tscore score-a${homeWins ? ' is-winner' : drawn || !played ? '' : ' is-loser'}">${score(m.home)}</span>
    ${crestHtml(m.away, CREST_DISPLAY, 'crest-b')}
    <span class="tname name-b${awayWins ? ' is-winner' : homeWins ? ' is-loser' : ''}">${escapeHtml(m.away.name)}</span>
    <span class="tscore score-b${awayWins ? ' is-winner' : drawn || !played ? '' : ' is-loser'}">${score(m.away)}</span>
    <div class="status">${status}</div>
  </li>`;
}

function leagueSection(league) {
  const featured = league.id === FEATURED_LEAGUE;
  const pos = CRESTS.leagues[String(league.id)];
  const crest = pos ? `<span class="lg-crest" style="${crestStyle(pos, 20)}"></span>` : '';
  return `<section class="section${featured ? ' is-featured' : ''}">
    <header class="lg-head">
      ${crest}
      <span class="lg-name">${escapeHtml(league.name)}</span>
      <span class="lg-sep" aria-hidden="true"></span>
      <span class="lg-country">${escapeHtml(league.country)}</span>
    </header>
    <ul class="matches">${league.matches.map(matchRow).join('')}</ul>
  </section>`;
}

/* ── states ──────────────────────────────────────────────────────────── */

function skeleton() {
  const row = `<div class="sk-row"><span class="sk-crest"></span>
    <span class="sk-body"><span class="sk-line" style="width:58%"></span><span class="sk-line" style="width:44%"></span></span></div>`;
  return `<div class="sk" aria-hidden="true">${row.repeat(6)}</div>`;
}

function emptyState() {
  return `<div class="state">
    <span class="mark is-quiet" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 19 19" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round">
      <rect x="2.9" y="4.1" width="13.2" height="12" rx="2.6"/><path d="M2.9 7.9h13.2M6.6 2.4v2.5M12.4 2.4v2.5"/>
    </svg></span>
    <p class="state-date">${formatChipLabel(state.selected)} ${dayNumber(state.selected)}</p>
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
    <span class="mark" aria-hidden="true">!</span>
    <p class="state-title">تعذر تحميل المواعيد</p>
    <p class="state-body">${errorCopy()}</p>
    <button type="button" class="btn is-gold" id="retry">حاول تاني</button>
    <p class="state-note">مفيش بيانات محفوظة بديلة، فمفيش مواعيد هتظهر غير لما المصدر يرد.</p>
  </div>`;
}

/* ── render ──────────────────────────────────────────────────────────── */

function render() {
  const live = state.matches.filter((m) => m.state === 'live').length;
  if (live > 0) {
    el.livePill.hidden = false;
    el.liveCount.textContent = `${live} مباشر`;
  } else {
    el.livePill.hidden = true;
  }

  if (state.loading && !state.matches.length) {
    el.content.innerHTML = skeleton();
    return;
  }
  if (state.error) {
    el.content.innerHTML = errorState();
    document.getElementById('retry').addEventListener('click', load);
    return;
  }

  const day = groupByDate(state.matches, [state.selected])[0];
  if (!day || !day.leagues.length) {
    el.content.innerHTML = emptyState();
    document.getElementById('goToday').addEventListener('click', () => selectDay(todayKey()));
    return;
  }
  const total = day.leagues.reduce((n, l) => n + l.matches.length, 0);
  el.content.innerHTML =
    `<div class="day-context"><span>${formatFullDate(state.selected)}</span>` +
    `<span class="ctx-count">${total} ${total === 1 ? 'مباراة' : 'مباراة'}</span></div>` +
    day.leagues.map(leagueSection).join('');
}

function selectDay(key, { animate = true } = {}) {
  if (key === state.selected) return;
  state.selected = key;
  renderDays();
  try {
    const u = new URL(location.href);
    u.searchParams.set('day', key);
    history.replaceState(null, '', u);
  } catch { /* ignore */ }

  if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.content.classList.add('is-swapping');
    setTimeout(() => {
      render();
      el.content.classList.remove('is-swapping');
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    }, 190);
  } else {
    render();
  }
}

/* ── data ────────────────────────────────────────────────────────────── */

async function load() {
  state.loading = true;
  state.error = null;
  el.refresh.classList.add('is-busy');
  if (!state.matches.length) render();
  try {
    const payload = await fetchWindow(DAYS[0], DAYS[DAYS.length - 1]);
    state.matches = normalize(payload);
    state.updatedAt = new Date();
    if (!DAYS.includes(state.selected)) state.selected = todayKey();
  } catch (err) {
    state.matches = [];
    state.updatedAt = null;
    state.error = err && err.message ? err.message : 'خطأ غير معروف';
  } finally {
    state.loading = false;
    el.refresh.classList.remove('is-busy');
    renderDays();
    render();
  }
}

el.days.addEventListener('click', (e) => {
  const btn = e.target.closest('.day');
  if (btn) selectDay(btn.dataset.day);
});
el.refresh.addEventListener('click', load);

renderDays();
render();
load();
