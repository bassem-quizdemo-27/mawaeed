// fixtures.js — data layer for the match-schedule app.
// One place to add a league: push an entry into LEAGUES.
// Source: 365scores public web feed (no key, no signup, CORS open).

export const LEAGUES = [
  { id: 572, name: 'دوري أبطال أوروبا', country: 'أوروبا', priority: 1 },
  { id: 573, name: 'الدوري الأوروبي', country: 'أوروبا', priority: 2 },
  { id: 11, name: 'الدوري الإسباني', country: 'إسبانيا', priority: 3 },
  { id: 7, name: 'الدوري الإنجليزي', country: 'إنجلترا', priority: 4 },
  { id: 25, name: 'الدوري الألماني', country: 'ألمانيا', priority: 5 },
  { id: 35, name: 'الدوري الفرنسي', country: 'فرنسا', priority: 6 },
  { id: 17, name: 'الدوري الإيطالي', country: 'إيطاليا', priority: 7 },
  { id: 73, name: 'الدوري البرتغالي', country: 'البرتغال', priority: 8 },
  { id: 57, name: 'الدوري الهولندي', country: 'هولندا', priority: 9 },
  { id: 78, name: 'الدوري التركي', country: 'تركيا', priority: 10 },
  { id: 649, name: 'الدوري السعودي', country: 'السعودية', priority: 11 },
  { id: 552, name: 'الدوري المصري', country: 'مصر', priority: 12 },

  // Cups: one per country, after the leagues and before the national-team block.
  { id: 13, name: 'كأس ملك إسبانيا', country: 'إسبانيا', priority: 13 },
  { id: 8, name: 'كأس الاتحاد الإنجليزي', country: 'إنجلترا', priority: 14 },
  { id: 28, name: 'كأس ألمانيا', country: 'ألمانيا', priority: 15 },
  { id: 37, name: 'كأس فرنسا', country: 'فرنسا', priority: 16 },
  { id: 20, name: 'كأس إيطاليا', country: 'إيطاليا', priority: 17 },
  { id: 75, name: 'كأس البرتغال', country: 'البرتغال', priority: 18 },
  { id: 59, name: 'كأس هولندا', country: 'هولندا', priority: 19 },
  { id: 80, name: 'كأس تركيا', country: 'تركيا', priority: 20 },
  { id: 5501, name: 'كأس خادم الحرمين الشريفين', country: 'السعودية', priority: 21 },
  { id: 553, name: 'كأس مصر', country: 'مصر', priority: 22 },

  // CAF club competitions: continental, so their country is the confederation.
  { id: 624, name: 'دوري أبطال أفريقيا', country: 'أفريقيا', priority: 23 },
  { id: 627, name: 'الكونفدرالية الافريقية', country: 'أفريقيا', priority: 24 },
];

// National-team competitions sit after every club competition, in the feed's own order.
const NATIONAL_PRIORITY_BASE = 100;

/** A game between two national teams. The feed marks them with competitor type 2. */
function isNationalGame(g) {
  return !!(g.homeCompetitor && g.awayCompetitor
    && g.homeCompetitor.type === 2 && g.awayCompetitor.type === 2);
}

const API = 'https://webws.365scores.com/web/games/allscores/';
const TZ = 'Africa/Cairo';

/** yyyy-mm-dd in Cairo, from any parseable timestamp. */
export function cairoDateKey(value) {
  const d = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
  return parts; // en-CA gives YYYY-MM-DD
}

/** Today's date key in Cairo, plus a shifted one. */
export function todayKey(offsetDays = 0) {
  const now = new Date();
  const shifted = new Date(now.getTime() + offsetDays * 86400000);
  return cairoDateKey(shifted);
}

function ddmmYYYY(dateKey) {
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Fetch the raw feed for a window of days (inclusive).
 * Throws on network failure or a non-JSON body, so callers can show a real error
 * instead of an empty screen.
 */
export async function fetchWindow(startKey, endKey, { signal } = {}) {
  const url = `${API}?appTypeId=5&langId=27&timezoneName=${encodeURIComponent(TZ)}` +
    `&userCountryId=63&sports=1&startDate=${encodeURIComponent(ddmmYYYY(startKey))}` +
    `&endDate=${encodeURIComponent(ddmmYYYY(endKey))}&onlyMajorGames=false`;
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`المصدر رد بحالة ${res.status}`);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('رد المصدر ليس بيانات صالحة');
  }
  if (!data || !Array.isArray(data.games)) throw new Error('رد المصدر ناقص');
  return data;
}

/**
 * Keep only the tracked leagues and flatten each match into what the screen needs.
 * Nothing is invented: a missing score stays null and a missing team stays '—'.
 */
export function normalize(payload, leagues = LEAGUES) {
  const wanted = new Map(leagues.map((l) => [l.id, l]));
  const compList = payload.competitions || [];
  const comps = new Map(compList.map((c) => [c.id, c]));
  const feedOrder = new Map(compList.map((c, i) => [c.id, i]));
  const countries = new Map((payload.countries || []).map((c) => [c.id, c.name]));

  const matches = [];
  for (const g of payload.games || []) {
    let league = wanted.get(g.competitionId);
    // Any competition between two national teams is included, whatever its id,
    // and ordered after the club competitions by where the feed lists it.
    if (!league) {
      if (!isNationalGame(g)) continue;
      const c = comps.get(g.competitionId) || {};
      league = {
        id: g.competitionId,
        name: c.name || 'بطولات المنتخبات',
        country: '',
        priority: NATIONAL_PRIORITY_BASE + (feedOrder.has(g.competitionId) ? feedOrder.get(g.competitionId) : 9999),
        national: true,
      };
    }
    const comp = comps.get(league.id) || {};
    const home = g.homeCompetitor || {};
    const away = g.awayCompetitor || {};
    const state = g.statusGroup === 3 ? 'live'
      : g.statusGroup === 4 ? 'finished'
        : g.statusGroup === 2 ? 'scheduled' : 'other';

    matches.push({
      id: g.id,
      leagueId: league.id,
      leagueName: comp.name || league.name,
      country: league.country || countries.get(comp.countryId) || '',
      priority: league.priority,
      start: g.startTime,
      startMs: Date.parse(g.startTime),
      dateKey: cairoDateKey(g.startTime),
      state,
      statusText: g.statusText || '',
      minute: g.gameTimeDisplay || '',
      round: g.roundName || g.stageName || '',
      home: side(home),
      away: side(away),
    });
  }
  matches.sort((a, b) => a.startMs - b.startMs);
  return matches;
}

function scoreOf(team) {
  const s = team.score;
  return typeof s === 'number' && s >= 0 ? s : null;
}

/** What a row needs about one team: name, score, crest key, badge colour. */
function side(team) {
  return {
    id: team.id,
    name: team.name || '—',
    symbolic: team.symbolicName || '',
    color: team.color || '',
    score: scoreOf(team),
  };
}

/** [{ dateKey, leagues: [{ id, name, country, matches: [...] }] }] in display order. */
export function groupByDate(matches, dateKeys) {
  const byDate = new Map(dateKeys.map((k) => [k, []]));
  for (const m of matches) {
    if (byDate.has(m.dateKey)) byDate.get(m.dateKey).push(m);
  }
  return dateKeys.map((dateKey) => {
    const groups = new Map();
    for (const m of byDate.get(dateKey)) {
      if (!groups.has(m.leagueId)) {
        groups.set(m.leagueId, { id: m.leagueId, name: m.leagueName, country: m.country, priority: m.priority, matches: [] });
      }
      groups.get(m.leagueId).matches.push(m);
    }
    const leagues = [...groups.values()].sort((a, b) => a.priority - b.priority);
    return { dateKey, leagues, total: byDate.get(dateKey).length };
  });
}

const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  hour: 'numeric', minute: '2-digit', timeZone: TZ,
});
const weekdayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', timeZone: TZ });
const dayMonthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', timeZone: TZ });

export function formatTime(iso) {
  return timeFmt.format(new Date(iso));
}

/** "اليوم" / "أمس" / "غداً" / "الثلاثاء 15 ديسمبر" for a date key. */
export function formatDayLabel(dateKey, today = todayKey()) {
  const d = new Date(`${dateKey}T12:00:00+02:00`);
  if (dateKey === today) return 'اليوم';
  if (dateKey === todayKey(-1)) return 'أمس';
  if (dateKey === todayKey(1)) return 'غداً';
  return `${weekdayFmt.format(d)} ${dayMonthFmt.format(d)}`;
}

/** "الأحد 13 ديسمبر" for the day context line. */
export function formatFullDate(dateKey) {
  const d = new Date(`${dateKey}T12:00:00+02:00`);
  return `${weekdayFmt.format(d)} ${dayMonthFmt.format(d)}`;
}

/** Short chip label for the date strip. */
export function formatChipLabel(dateKey, today = todayKey()) {
  const d = new Date(`${dateKey}T12:00:00+02:00`);
  if (dateKey === today) return 'اليوم';
  if (dateKey === todayKey(-1)) return 'أمس';
  if (dateKey === todayKey(1)) return 'غداً';
  return weekdayFmt.format(d);
}

/** The day keys the app shows: yesterday through six days ahead. */
export function windowKeys() {
  return Array.from({ length: 8 }, (_, i) => todayKey(i - 1));
}
