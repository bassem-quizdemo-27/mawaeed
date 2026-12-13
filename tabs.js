// tabs.js — standings, profile and summaries views.
import { LEAGUES } from './fixtures.js';
import { escapeHtml, crestHtml } from './ui.js';

const BASE = 'https://webws.365scores.com/web';
const PARAMS = 'appTypeId=5&langId=27&timezoneName=Africa/Cairo&userCountryId=63';

/* ── favourites (local only) ─────────────────────────────────────────── */

const FAV_KEY = 'mw:fav:v1';

export function readFav() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '{}');
    return {
      leagues: Array.isArray(raw.leagues) ? raw.leagues.map(Number) : [],
      teams: Array.isArray(raw.teams) ? raw.teams.map(Number) : [],
    };
  } catch {
    return { leagues: [], teams: [] };
  }
}

export function writeFav(fav) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(fav)); } catch { /* private mode */ }
}

/* ── standings ───────────────────────────────────────────────────────── */

export async function fetchStandings(competitionId) {
  const res = await fetch(`${BASE}/standings/?${PARAMS}&competitions=${competitionId}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const table = (data.standings || []).find((t) => Number(t.competitionId) === Number(competitionId));
  return table && table.rows && table.rows.length ? table : null;
}

function destinationColour(table, row) {
  const list = table.destinations || [];
  const hit = list.find((d) => d.num === row.destinationNum);
  return hit && hit.color ? hit.color : '';
}

export function standingsTable(table) {
  const rows = table.rows.slice().sort((a, b) => (a.position || 99) - (b.position || 99));
  const body = rows.map((r) => {
    const colour = destinationColour(table, r);
    const gd = r.ratio == null ? '' : (r.ratio > 0 ? `+${r.ratio}` : String(r.ratio));
    return `<tr>
      <td class="st-pos">${colour ? `<i class="st-key" style="background:${escapeHtml(colour)}"></i>` : ''}${r.position ?? ''}</td>
      <td class="st-team">${crestHtml(r.competitor, 22)}<span>${escapeHtml(r.competitor.name || '—')}</span></td>
      <td class="st-num">${r.gamePlayed ?? ''}</td>
      <td class="st-num">${escapeHtml(gd)}</td>
      <td class="st-num st-pts">${r.points != null ? Math.round(r.points) : ''}</td>
    </tr>`;
  }).join('');

  return `<div class="st-wrap">
    <table class="st-table">
      <thead><tr><th class="st-pos">#</th><th class="st-team">الفريق</th><th class="st-num">لعب</th><th class="st-num">+/-</th><th class="st-num">نقاط</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
  </div>`;
}

export function standingsSkeleton() {
  return `<div class="card"><div class="sk-line w40"></div><div class="sk-line w80"></div><div class="sk-line w70"></div><div class="sk-line w80"></div><div class="sk-line w60"></div></div>`;
}

/* ── summaries (held) ────────────────────────────────────────────────── */

export function summariesView() {
  return `<div class="state state-tall">
    <span class="state-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 9.5l5 2.5-5 2.5z"/>
      </svg>
    </span>
    <p class="state-title">ملخصات الفيديو مش متاحة لسه</p>
    <p class="state-body">المصدر اللي بنستخدمه مش بيرجّع فيديوهات ولا ملخصات لأي مباراة، ومش بنجيب فيديو من مكان تاني من غير إذن.</p>
    <p class="state-note">عشان القسم ده يشتغل محتاجين مصدر فيديو: قائمة ملخصات بتتحدث يدوي، أو مفتاح YouTube Data API بحصته المجانية.</p>
  </div>`;
}

/* ── profile ─────────────────────────────────────────────────────────── */

const VERSION = '1.0.0';

export function profileView(fav, teams) {
  const leagueChips = LEAGUES.map((l) => {
    const on = fav.leagues.includes(l.id);
    return `<button type="button" class="fav-chip${on ? ' is-on' : ''}" data-fav-league="${l.id}">
      <span>${escapeHtml(l.name)}</span><i aria-hidden="true">${on ? '★' : '☆'}</i>
    </button>`;
  }).join('');

  const teamRows = teams.map((t) => {
    const on = fav.teams.includes(t.id);
    return `<button type="button" class="fav-team${on ? ' is-on' : ''}" data-fav-team="${t.id}" data-name="${escapeHtml(t.name)}">
      ${crestHtml(t, 22)}<span class="fav-name">${escapeHtml(t.name)}</span><i aria-hidden="true">${on ? '★' : '☆'}</i>
    </button>`;
  }).join('');

  return `<div class="profile">
    <section class="card">
      <h2 class="card-title">الدوريات المفضلة</h2>
      <p class="card-sub">الدوريات اللي تختارها بتظهر الأول في قائمة المباريات.</p>
      <div class="fav-chips">${leagueChips}</div>
    </section>

    <section class="card">
      <h2 class="card-title">الفرق المفضلة</h2>
      <p class="card-sub">مباريات فرقك بتظهر الأول جوه دوريها.</p>
      <input type="search" class="fav-search" id="favSearch" placeholder="دوّر على فريق" aria-label="بحث عن فريق">
      <div class="fav-teams" id="favTeams">${teamRows || '<p class="na-line">مفيش فرق ظاهرة دلوقتي.</p>'}</div>
    </section>

    <section class="card">
      <h2 class="card-title">عن التطبيق</h2>
      <dl class="facts">
        <div class="fact"><dt>الإصدار</dt><dd>${VERSION}</dd></div>
        <div class="fact"><dt>المصدر</dt><dd>365scores</dd></div>
        <div class="fact"><dt>التوقيت</dt><dd>توقيت القاهرة</dd></div>
        <div class="fact"><dt>الحساب</dt><dd class="is-na">مفيش حساب ولا تسجيل دخول</dd></div>
      </dl>
      <p class="card-foot">كل حاجة هنا محفوظة على جهازك بس. مفيش سيرفر بيحفظ مفضلاتك، ومفيش بينا وبين أي حد بيانات شخصية.</p>
      <button type="button" class="btn" id="clearFav">مسح المفضلة</button>
    </section>
  </div>`;
}
