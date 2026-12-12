// DoF Desk — group career, squad with key attributes and rationales, dashboard, CSV import.
// Data lives in the artifact's shared database (one artifact per group):
//   careers/{careerId}, careers/{careerId}/players/{playerId}, careers/{careerId}/events/{eventId}
// Data saved by the first, Italian version (positions, attribute names, foot) is converted on read.
import { createRules } from './rules/validators.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const money = (n) => (n == null || n === '' ? '–' : '£' + Math.round(n).toLocaleString('en-GB'));
const fmtDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
const clean = (o) => JSON.parse(JSON.stringify(o));
const sum = (a) => a.reduce((s, x) => s + (x ?? 0), 0);
const norm = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST', 'CF'];
const POS_ORDER = Object.fromEntries(POSITIONS.map((p, i) => [p, i]));
// Italian codes (first version of the app, Italian FC). TS/TD were used as the 5-3-2 wing-backs.
const IT_POS = { POR: 'GK', DC: 'CB', TS: 'LWB', TD: 'RWB', ATS: 'LWB', ATD: 'RWB', ES: 'LM', ED: 'RM', CDC: 'CDM', CC: 'CM', COC: 'CAM', AS: 'LW', AD: 'RW', ATT: 'ST', P: 'CF' };
const ATTRS = ['Acceleration', 'Sprint Speed', 'Stamina', 'Strength', 'Jumping', 'Agility', 'Balance', 'Reactions', 'Heading Accuracy', 'Short Passing', 'Long Passing', 'Vision', 'Crossing', 'Dribbling', 'Ball Control', 'Finishing', 'Long Shots', 'Shot Power', 'Att. Position', 'Interceptions', 'Def. Awareness', 'Standing Tackle', 'Sliding Tackle', 'Aggression', 'Composure', 'GK Diving', 'GK Handling', 'GK Kicking', 'GK Positioning', 'GK Reflexes'];
const ATTR_ALIASES = {
  // Italian names (first version, Italian FC) and common English variants.
  accelerazione: 'Acceleration', velocita: 'Sprint Speed', speed: 'Sprint Speed', pace: 'Sprint Speed', resistenza: 'Stamina', forza: 'Strength',
  salto: 'Jumping', agilita: 'Agility', equilibrio: 'Balance', reattivita: 'Reactions', 'colpo di testa': 'Heading Accuracy', heading: 'Heading Accuracy',
  'passaggio corto': 'Short Passing', 'passaggio lungo': 'Long Passing', visione: 'Vision', cross: 'Crossing', 'controllo palla': 'Ball Control',
  finalizzazione: 'Finishing', 'tiro da lontano': 'Long Shots', 'potenza di tiro': 'Shot Power', 'posizione offensiva': 'Att. Position', positioning: 'Att. Position',
  'attacking position': 'Att. Position', intercettazioni: 'Interceptions', marcatura: 'Def. Awareness', marking: 'Def. Awareness', 'defensive awareness': 'Def. Awareness',
  'contrasto in piedi': 'Standing Tackle', 'contrasto in scivolata': 'Sliding Tackle', aggressivita: 'Aggression', freddezza: 'Composure',
  tuffo: 'GK Diving', diving: 'GK Diving', presa: 'GK Handling', handling: 'GK Handling', rinvio: 'GK Kicking', kicking: 'GK Kicking',
  piazzamento: 'GK Positioning', riflessi: 'GK Reflexes', reflexes: 'GK Reflexes',
};
const ATTR_BY_KEY = { ...Object.fromEntries(ATTRS.map((a) => [norm(a), a])), ...ATTR_ALIASES };
const ROLE_ATTRS = {
  GK: ['GK Reflexes', 'GK Diving', 'GK Handling', 'GK Positioning', 'GK Kicking'],
  CB: ['Sprint Speed', 'Strength', 'Heading Accuracy', 'Short Passing', 'Def. Awareness', 'Standing Tackle'],
  LB: ['Sprint Speed', 'Stamina', 'Standing Tackle', 'Crossing', 'Short Passing'],
  RB: ['Sprint Speed', 'Stamina', 'Standing Tackle', 'Crossing', 'Short Passing'],
  LWB: ['Stamina', 'Sprint Speed', 'Short Passing', 'Standing Tackle', 'Crossing'],
  RWB: ['Acceleration', 'Sprint Speed', 'Stamina', 'Dribbling', 'Crossing'],
  LM: ['Stamina', 'Sprint Speed', 'Crossing', 'Dribbling'],
  RM: ['Stamina', 'Sprint Speed', 'Crossing', 'Dribbling'],
  CDM: ['Interceptions', 'Short Passing', 'Long Passing', 'Vision', 'Def. Awareness'],
  CM: ['Stamina', 'Short Passing', 'Strength', 'Standing Tackle', 'Att. Position'],
  CAM: ['Vision', 'Short Passing', 'Dribbling', 'Long Shots', 'Ball Control'],
  LW: ['Acceleration', 'Sprint Speed', 'Dribbling', 'Finishing', 'Crossing'],
  RW: ['Acceleration', 'Sprint Speed', 'Dribbling', 'Finishing', 'Crossing'],
  ST: ['Finishing', 'Sprint Speed', 'Acceleration', 'Heading Accuracy', 'Strength', 'Att. Position'],
  CF: ['Finishing', 'Ball Control', 'Short Passing', 'Att. Position', 'Composure'],
};
const REASONS = [['fit', 'Role fit'], ['price', 'Price'], ['wage', 'Wage'], ['age', 'Age'], ['potential', 'Potential'], ['resale', 'Resale'], ['offer', 'Offer'], ['contract', 'Contract'], ['other', 'Other']];
const KIND = { transfer: 'Signing', free: 'Free agent', loanIn: 'Loan in', promotion: 'Academy promotion', renewal: 'Renewal', sale: 'Sale', release: 'Release', loanOut: 'Loan out', return: 'Return from loan' };
const WINDOW_LABELS = { 'Mercato estivo': 'Summer window', 'Mercato invernale': 'January window' };
const windowLabel = (l) => WINDOW_LABELS[l] ?? l;
const NATIONS = ['ENG', 'SCO', 'WAL', 'NIR', 'IRL', 'NED', 'BEL', 'DEN', 'NOR', 'SWE', 'FIN', 'ISL', 'FRA', 'GER', 'ESP', 'ITA', 'POR', 'AUT', 'SUI', 'USA', 'CAN', 'AUS', 'JAM', 'NGA', 'GHA'];
// 5-3-2 drawn on a 68 x 105 pitch, attack at the top. `from`: positions that can fill the slot, best match first.
const SLOTS = [
  { from: ['ST', 'CF', 'LW', 'CAM'], x: 24, y: 20 }, { from: ['ST', 'CF', 'RW', 'CAM'], x: 44, y: 20 },
  { from: ['LWB', 'LB', 'LM'], x: 7, y: 50 }, { from: ['CM', 'CAM', 'CDM'], x: 20, y: 44 }, { from: ['CM', 'CAM', 'CDM'], x: 48, y: 44 }, { from: ['RWB', 'RB', 'RM'], x: 61, y: 50 },
  { from: ['CDM', 'CM'], x: 34, y: 58 },
  { from: ['CB'], x: 16, y: 78 }, { from: ['CB'], x: 34, y: 81 }, { from: ['CB'], x: 52, y: 78 },
  { from: ['GK'], x: 34, y: 97 },
];

const S = { db: null, user: null, uid: null, canWrite: null, careers: [], careersLoaded: false, careerId: null, career: null, players: [], events: [], unsub: [], barKey: '' };
let R = null;
let onSubmit = null;
let onInput = null;
let warnRules = [];

// ---------- legacy data ----------

function parsePos(s) {
  const p = String(s ?? '').trim().toUpperCase();
  return POSITIONS.includes(p) ? p : (IT_POS[p] ?? p);
}
const parseFoot = (s) => (/^(sin|left|l$|s$)/i.test(String(s ?? '').trim()) ? 'Left' : 'Right');

function normalizePlayer(p) {
  const o = { ...p };
  if (o.position) o.position = parsePos(o.position);
  if (o.altPositions) o.altPositions = String(o.altPositions).split(/[,/ ]+/).filter(Boolean).map(parsePos).join(', ');
  if (o.foot) o.foot = parseFoot(o.foot);
  if (o.attributes) o.attributes = Object.fromEntries(Object.entries(o.attributes).map(([k, v]) => [ATTR_BY_KEY[norm(k)] ?? k, v]));
  return o;
}

// ---------- boot ----------

boot();

async function boot() {
  try {
    const res = await fetch(new URL('./rules/rulebook.json', import.meta.url));
    if (!res.ok) throw new Error(res.status);
    R = createRules(await res.json());
  } catch {
    status("Couldn't load the rulebook: reload the page.");
    return;
  }
  if (!window.claude?.use) {
    status("Open this page in Claude: the group's database is only available there.");
    return;
  }
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  S.db = db;
  S.user = user;
  if (!db) {
    status('Database not available: open the page signed in with the invited account.');
    return;
  }
  if (user) {
    S.uid = await user.id();
    S.canWrite = (await user.can?.('data.write')) ?? null;
  }
  subscribeCareers();
}

function subscribeCareers() {
  const timer = setTimeout(() => status("The database isn't answering yet: what you see may be out of date."), 10000);
  S.db.collection('careers').onSnapshot(
    (snap) => {
      S.careers = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      if (!snap.metadata.fromCache) {
        clearTimeout(timer);
        status('');
        S.careersLoaded = true;
      }
      pickCareer();
      render();
    },
    (e) => {
      clearTimeout(timer);
      status(errText(e));
    }
  );
}

function pickCareer() {
  let id = S.careerId;
  if (!id || !S.careers.some((c) => c.id === id)) {
    let saved = null;
    try { saved = localStorage.getItem('dof.career'); } catch { /* storage unavailable */ }
    id = S.careers.some((c) => c.id === saved) ? saved : (S.careers[0]?.id ?? null);
  }
  if (id !== S.careerId) selectCareer(id);
  S.career = S.careers.find((c) => c.id === S.careerId) ?? null;
}

function selectCareer(id) {
  S.unsub.forEach((u) => u());
  S.unsub = [];
  S.careerId = id;
  S.players = [];
  S.events = [];
  S.career = S.careers.find((c) => c.id === id) ?? null;
  try { if (id) localStorage.setItem('dof.career', id); } catch { /* storage unavailable */ }
  if (!id) return;
  const base = `careers/${id}`;
  S.unsub.push(S.db.collection(`${base}/players`).onSnapshot(
    (snap) => { S.players = snap.docs.map((d) => normalizePlayer({ ...d.data(), id: d.id })); render(); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/events`).orderBy('at', 'desc').limit(40).onSnapshot(
    (snap) => { S.events = snap.docs.map((d) => ({ ...d.data(), id: d.id })); render(); },
    (e) => status(errText(e))
  ));
}

// ---------- helpers ----------

function status(msg) { $('#status').textContent = msg; }

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.textContent = ''; }, 6000);
}

function errText(e) {
  switch (e?.code) {
    case 'invalid_argument': return "You can't change the data: ask the owner to invite you as a Contributor.";
    case 'quota_exceeded': return "The group's database is full: delete old data before adding more.";
    case 'resource_exhausted': return 'Too many operations at once: try again in a few seconds.';
    case 'revoked': case 'not_granted': return 'The database is no longer available on this page.';
    default: return "That didn't work: try again.";
  }
}

async function run(fn, okMsg) {
  try {
    await fn();
    if (okMsg) toast(okMsg);
    return true;
  } catch (e) {
    if (e?.code === 'invalid_argument') S.canWrite = false;
    toast(errText(e));
    render();
    return false;
  }
}

const readOnly = () => S.canWrite === false;
const dis = () => (readOnly() ? ' disabled' : '');

function divName(id) {
  try { return R.division(id).name; } catch { return String(id ?? ''); }
}
function safeDivision(c) {
  return R.rulebook.divisions[c?.division] ? c.division : 'league-one';
}
const seasonLabel = (y) => (y ? `${y}/${String(Number(y) + 1).slice(2)}` : '');
const active = () => S.players.filter((p) => (p.status ?? 'active') === 'active');
const byRole = (a, b) => (POS_ORDER[a.position] ?? 99) - (POS_ORDER[b.position] ?? 99) || (b.ovr ?? 0) - (a.ovr ?? 0);
const lastShort = (p) => (p.rationales?.length ? p.rationales[p.rationales.length - 1].short : '');

function clubState(players = active()) {
  const c = S.career;
  return {
    division: safeDivision(c),
    players,
    window: { foreignersSigned: c.window?.foreignersSigned ?? 0, budgetRemaining: c.window?.budgetRemaining ?? null },
    season: { marqueeUsed: c.season?.marqueeUsed ?? 0 },
    wageBudget: c.wageBudget ?? null,
  };
}

async function addEvent(e) {
  await S.db.collection(`careers/${S.careerId}/events`).add(clean({ ...e, by: S.uid, at: Date.now() }));
}

// ---------- render ----------

function render() {
  if (!R) return;
  renderHeader();
  const v = $('#view');
  if (!S.db) { v.innerHTML = ''; return; }
  if (!S.career) {
    v.innerHTML = S.careersLoaded ? emptyHTML() : '';
    return;
  }
  v.innerHTML = deskHTML() + squadHTML() + historyHTML();
  fillNames();
}

function renderHeader() {
  const c = S.career;
  $('#club').textContent = c ? c.club || 'Unnamed career' : 'DoF Desk';
  $('#meta').textContent = c
    ? [divName(c.division), `season ${c.season?.number ?? '–'} (${seasonLabel(c.season?.year)})`, c.formation, windowLabel(c.window?.label)].filter(Boolean).join(' · ')
    : "The Director of Football's desk";
  const key = JSON.stringify([S.careers.map((x) => [x.id, x.club]), S.careerId, !!S.db, readOnly()]);
  if (key === S.barKey) return;
  S.barKey = key;
  const bar = $('#careerbar');
  const sel = S.careers.length > 1
    ? `<label for="career-select" class="note" style="color:#dbe4ff">Career</label><select id="career-select" style="width:auto">${S.careers.map((x) => `<option value="${esc(x.id)}"${x.id === S.careerId ? ' selected' : ''}>${esc(x.club || 'Unnamed')}</option>`).join('')}</select>`
    : '';
  bar.innerHTML = sel
    + (c ? `<button type="button" data-act="career-edit"${dis()}>Settings</button>` : '')
    + (S.db && S.careers.length ? `<button type="button" data-act="career-new"${dis()}>New career</button>` : '');
}

function emptyHTML() {
  return `<div class="empty">
    <h2>Start the group's career</h2>
    <p>Set the club, division, season and budget. Then add the squad: by hand, from a CSV file or by pasting a table. From then on everyone invited to this page sees the same career, updated live.</p>
    ${readOnly() ? '<p class="note">You can only read: creating the career needs a Contributor invitation.</p>' : ''}
    <button type="button" class="main" data-act="career-new"${dis()}>Create the career</button>
  </div>`;
}

function deskHTML() {
  const c = S.career;
  const div = safeDivision(c);
  const g = R.rulebook.general;
  const act = active();
  const st = clubState(act);
  const prof = R.squadProfile(st);
  const bill = sum(act.map((p) => p.wage));
  const top = R.highestWage(act);
  const lim = R.division(div).foreignersPerWindow;
  const w = c.window ?? {};
  const figs = [
    [money(w.budgetRemaining), `transfer budget left, of ${money(w.budgetStart)}`, w.budgetRemaining < 0 ? 'bad' : ''],
    [money(bill), c.wageBudget ? `weekly wage bill, of ${money(c.wageBudget)}` : 'weekly wage bill', c.wageBudget && bill > c.wageBudget ? 'bad' : ''],
    [top ? money(top * g.wageCap.multipleOfHighestWage) : '–', top ? `wage cap: ${g.wageCap.multipleOfHighestWage}× the highest (${money(top)})` : 'wage cap: needs at least one wage', ''],
    [String(act.length), `players in the squad (${g.squad.minSize}–${g.squad.maxSize} at window close)`, act.length < g.squad.minSize || act.length > g.squad.maxSize ? 'warn' : ''],
    [String(prof.young.count), `under 21 (guideline: at least ${prof.young.indicativeMin})`, prof.young.count < prof.young.indicativeMin ? 'warn' : ''],
    [String(prof.experienced.count), `over 28 (guideline: at least ${prof.experienced.indicativeMin})`, prof.experienced.count < prof.experienced.indicativeMin ? 'warn' : ''],
    [`${prof.loans}/${g.loansIn.maxInSquad}`, 'loan players in the squad', prof.loans > g.loansIn.maxInSquad ? 'bad' : ''],
    [lim == null ? String(w.foreignersSigned ?? 0) : `${w.foreignersSigned ?? 0}/${lim}`, 'players from outside the UK and Ireland signed this window', lim != null && (w.foreignersSigned ?? 0) > lim ? 'bad' : ''],
  ];
  const alerts = [
    ...R.validateSquad(st).violations,
    ...act.flatMap((p) => R.validateOvr(p, div).violations.map((v) => ({ ...v, message: `${p.name}: ${v.message}` }))),
  ];
  const bands = Object.entries(prof.byBand);
  const maxBand = Math.max(1, ...bands.map(([, n]) => n));
  return `<div class="desk">
    <div>
      <div class="pitch">${pitchSVG(act)}</div>
      <p class="note" style="margin-top:8px">The pitch lines up the 5-3-2 with the best OVR available for each role. Dashed circles are uncovered roles.</p>
    </div>
    <div>
      <h2>The club today</h2>
      <div class="figs">${figs.map(([b, s, k]) => `<div class="fig ${k}"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div>
      <ul class="alerts">${alerts.length
        ? alerts.map((a) => `<li class="${a.severity}">${a.severity === 'error' ? 'Rule: ' : 'Guideline: '}${esc(a.message)}</li>`).join('')
        : '<li class="clear">No rule broken and no guideline overridden.</li>'}</ul>
      <div class="bars" aria-label="Squad by age band">${bands.map(([k, n]) => `<div class="bar"><span>${esc(k)}</span><i class="${k === 'under 21' ? 'young' : ''}" style="width:${(n / maxBand) * 100}%"></i><s>${n}</s></div>`).join('')}</div>
    </div>
  </div>`;
}

function lineup(players) {
  const used = new Set();
  const out = SLOTS.map(() => null);
  const passes = Math.max(...SLOTS.map((s) => s.from.length));
  for (let pass = 0; pass < passes; pass++) {
    SLOTS.forEach((s, i) => {
      if (out[i] || !s.from[pass]) return;
      const best = players.filter((p) => !used.has(p.id) && p.position === s.from[pass]).sort((a, b) => (b.ovr ?? 0) - (a.ovr ?? 0))[0];
      if (best) { out[i] = best; used.add(best.id); }
    });
  }
  return out;
}

function pitchSVG(players) {
  const xi = lineup(players);
  const stripes = Array.from({ length: 10 }, (_, i) => (i % 2 ? `<rect x="0" y="${i * 10.5}" width="68" height="10.5" fill="var(--pitch2)"/>` : '')).join('');
  const L = 'fill="none" stroke="#ffffffb0" stroke-width=".35"';
  const marks = `<rect x="1" y="1" width="66" height="103" ${L}/><line x1="1" y1="52.5" x2="67" y2="52.5" ${L}/><circle cx="34" cy="52.5" r="9.15" ${L}/>
    <rect x="13.84" y="1" width="40.32" height="16.5" ${L}/><rect x="24.84" y="1" width="18.32" height="5.5" ${L}/>
    <rect x="13.84" y="87.5" width="40.32" height="16.5" ${L}/><rect x="24.84" y="98.5" width="18.32" height="5.5" ${L}/>`;
  const dots = SLOTS.map((s, i) => {
    const p = xi[i];
    const role = s.from[0];
    if (!p) {
      return `<g><circle cx="${s.x}" cy="${s.y}" r="3.9" fill="#ffffff22" stroke="#fff" stroke-width=".4" stroke-dasharray="1.2 .9"/><text x="${s.x}" y="${s.y + 1}" font-size="2.6" text-anchor="middle" fill="#fff" font-weight="700">${role}</text><text x="${s.x}" y="${s.y + 7.6}" font-size="2.7" text-anchor="middle" fill="#fff">uncovered</text></g>`;
    }
    const surname = String(p.name ?? '').trim().split(/\s+/).pop().slice(0, 13);
    return `<g><circle cx="${s.x}" cy="${s.y}" r="3.9" fill="#fff"/><text x="${s.x}" y="${s.y + 1.1}" font-size="3.1" text-anchor="middle" fill="#11151c" font-weight="700">${esc(p.ovr ?? '–')}</text><text x="${s.x}" y="${s.y + 7.6}" font-size="2.9" text-anchor="middle" fill="#fff" font-weight="600">${esc(surname)}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 68 105" role="img" aria-label="5-3-2 line-up from the squad"><rect width="68" height="105" fill="var(--pitch)"/>${stripes}${marks}${dots}</svg>`;
}

function squadHTML() {
  const act = active().sort(byRole);
  const out = S.players.filter((p) => p.status === 'out' || p.status === 'loanedOut');
  const rows = act.map((p) => {
    const why = lastShort(p);
    return `<tr data-act="player" data-id="${esc(p.id)}" tabindex="0">
      <td><b>${esc(p.name)}</b>${p.loan ? '<span class="tag">on loan</span>' : ''}${R.isForeign(p) ? '<span class="tag">non-UK/IRL</span>' : ''}</td>
      <td><span class="pos">${esc(p.position)}</span></td>
      <td class="num">${esc(p.age)}</td>
      <td class="num">${esc(p.ovr ?? '–')}${p.potential ? ` / ${esc(p.potential)}` : ''}</td>
      <td class="num">${money(p.wage)}</td>
      <td class="num">${esc(p.contractUntil ?? (p.loan ? 'loan' : '–'))}</td>
      <td><span class="why${why ? '' : ' none'}">${why ? esc(why) : 'already in the squad, no rationale'}</span></td>
    </tr>`;
  }).join('');
  const outRows = out.map((p) => {
    const ex = p.exit ?? {};
    return `<li><time>${ex.at ? fmtDate(ex.at) : ''}</time><div><b><button type="button" class="quiet" data-act="player" data-id="${esc(p.id)}" style="padding:0;min-height:0">${esc(p.name)}</button></b><p>${esc(KIND[ex.kind] ?? 'Left')}${ex.fee ? ` · ${money(ex.fee)}` : ''}${ex.club ? ` · ${esc(ex.club)}` : ''} — ${esc(lastShort(p))}</p></div></li>`;
  }).join('');
  return `<section class="sq" style="margin-top:clamp(28px,4vw,48px);padding-top:clamp(20px,3vw,32px)">
    <div class="row" style="justify-content:space-between;margin-bottom:8px">
      <h2 style="margin:0">Squad</h2>
      <div class="row">
        <button type="button" class="main" data-act="signing"${dis()}>New signing</button>
        <button type="button" data-act="add-squad"${dis()}>Player already in the squad</button>
        <button type="button" data-act="paste"${dis()}>Import CSV</button>
      </div>
    </div>
    ${act.length
      ? `<div class="scroll"><table class="stack"><thead><tr><th>Player</th><th>Pos</th><th>Age</th><th>OVR / POT</th><th>Wage</th><th>Contract</th><th>Rationale</th></tr></thead><tbody>${rows}</tbody></table></div>
         <p class="note" style="margin-top:8px">Tap a player to see the card, correct it or make a decision: renewal, sale, release, loan out.</p>`
      : `<div class="empty"><h3>The squad is empty</h3><p>Add the players you have today: "Import CSV" takes a CSV file or rows copied from a spreadsheet, attributes included. ChatGPT can prepare the CSV from FC screenshots: the import window has the instructions to copy. Signings from now on go through "New signing", with the checks and the rationale.</p></div>`}
    ${out.length ? `<details><summary>Left the club or out on loan (${out.length})</summary><ul class="log">${outRows}</ul></details>` : ''}
  </section>`;
}

function historyHTML() {
  if (!S.events.length) return '';
  return `<section class="sq" style="margin-top:clamp(28px,4vw,48px);padding-top:clamp(20px,3vw,32px)">
    <h2>Decisions</h2>
    <ul class="log">${S.events.map((e) => `<li><time>${fmtDate(e.at)}</time><div><b>${esc(KIND[e.kind] ?? e.kind)}: ${esc(e.playerName ?? '')}</b><p>${esc(e.short ?? '')}${e.by ? ` · <span data-uid="${esc(e.by)}">a member</span>` : ''}</p></div></li>`).join('')}</ul>
  </section>`;
}

async function fillNames() {
  const spans = $$('[data-uid]');
  if (!spans.length || !S.user?.profiles) return;
  const ids = [...new Set(spans.map((s) => s.dataset.uid))];
  let ps = {};
  try { ps = (await S.user.profiles(ids)) ?? {}; } catch { return; }
  for (const s of spans) {
    const id = s.dataset.uid;
    s.textContent = id === S.uid ? 'you' : (ps[id]?.name || 'a member');
  }
}

// ---------- dialog ----------

const dlg = $('#dlg');

function openDialog(html, submit, input) {
  dlg.innerHTML = `<form id="f" novalidate>${html}</form>`;
  delete dlg.dataset.player;
  onSubmit = submit;
  onInput = input ?? null;
  warnRules = [];
  dlg.showModal();
  onInput?.($('#f'));
  $('#f input:not([type=checkbox]), #f select')?.focus();
}

function closeDialog() { dlg.close(); onSubmit = null; onInput = null; }

const head = (title, sub) => `<div class="head"><div><h2 id="dlg-title" style="margin:0">${esc(title)}</h2>${sub ? `<p class="note" style="margin:4px 0 0">${esc(sub)}</p>` : ''}</div><button type="button" class="quiet" data-act="close">Close</button></div>`;
const field = (id, label, value = '', attrs = '') => `<label for="${id}">${label}<input id="${id}" value="${esc(value ?? '')}" ${attrs}></label>`;
const select = (id, label, options, value) => `<label for="${id}">${label}<select id="${id}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const val = (id) => $(`#${id}`)?.value.trim() ?? '';
const check = (id, label, on = false) => `<label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="${id}" style="width:22px;min-height:22px"${on ? ' checked' : ''}> ${label}</label>`;

// ---------- career form ----------

function careerForm(c) {
  const isNew = !c;
  const d = c ?? { club: '', division: 'league-one', formation: '5-3-2', season: { number: 1, year: new Date().getFullYear() }, window: { label: 'Summer window' } };
  const divs = R.rulebook.divisionOrder.map((id) => [id, divName(id)]);
  const win = windowLabel(d.window?.label);
  openDialog(`${head(isNew ? 'New career' : 'Career settings', isNew ? 'Everyone invited to this page will see the same career.' : '')}
    <div class="grid">
      ${field('c-club', 'Club', d.club, 'required autocomplete="off"')}
      ${select('c-div', 'Division', divs, d.division)}
      ${field('c-num', 'Season no.', d.season?.number, 'type="number" min="1" inputmode="numeric"')}
      ${field('c-year', 'Season start year', d.season?.year, 'type="number" min="2000" max="2100" inputmode="numeric"')}
      ${field('c-form', 'Formation', d.formation)}
      ${select('c-win', 'Transfer window', [['Summer window', 'Summer window'], ['January window', 'January window']], win)}
    </div>
    <div class="grid">
      ${field('c-budget', 'Transfer budget (£)', d.window?.budgetStart, 'type="number" min="0" inputmode="numeric" required')}
      ${isNew ? '' : field('c-left', 'Transfer budget left (£)', d.window?.budgetRemaining, 'type="number" inputmode="numeric"')}
      ${field('c-wages', 'Weekly wage budget (£)', d.wageBudget, 'type="number" min="0" inputmode="numeric"')}
      ${field('c-slots', 'Coach slots', d.coachSlots, 'type="number" min="0" inputmode="numeric"')}
      ${isNew ? '' : field('c-foreign', 'Non-UK/IRL players signed this window', d.window?.foreignersSigned ?? 0, 'type="number" min="0" inputmode="numeric"')}
      ${isNew ? '' : field('c-marquee', 'Marquee signings used', d.season?.marqueeUsed ?? 0, 'type="number" min="0" inputmode="numeric"')}
    </div>
    <div class="foot"><span></span><button type="submit" class="main"${dis()}>${isNew ? 'Create the career' : 'Save'}</button></div>`,
  async () => {
    if (!val('c-club') || num(val('c-budget')) == null) { toast('The club name and the transfer budget are required.'); return; }
    const data = {
      club: val('c-club'), division: val('c-div'), formation: val('c-form'),
      wageBudget: num(val('c-wages')), coachSlots: num(val('c-slots')),
    };
    if (isNew) {
      const budget = num(val('c-budget'));
      Object.assign(data, {
        season: { number: num(val('c-num')) ?? 1, year: num(val('c-year')), marqueeUsed: 0 },
        window: { label: val('c-win'), budgetStart: budget, budgetRemaining: budget, foreignersSigned: 0 },
        createdBy: S.uid, createdAt: Date.now(),
      });
      let id = null;
      const ok = await run(async () => { id = (await S.db.collection('careers').add(clean(data))).id; }, 'Career created.');
      if (ok) { closeDialog(); selectCareer(id); render(); }
    } else {
      Object.assign(data, {
        season: { number: num(val('c-num')), year: num(val('c-year')), marqueeUsed: num(val('c-marquee')) ?? 0 },
        window: { label: val('c-win'), budgetStart: num(val('c-budget')), budgetRemaining: num(val('c-left')), foreignersSigned: num(val('c-foreign')) ?? 0 },
      });
      if (await run(() => S.db.doc(`careers/${S.careerId}`).update(clean(data)), 'Settings saved.')) closeDialog();
    }
  });
}

// ---------- player form ----------

const attrLine = (name = '', v = '') => `<div class="line attr"><input list="attr-list" aria-label="Attribute" data-k="name" value="${esc(name)}" placeholder="e.g. Short Passing"><input type="number" min="1" max="99" inputmode="numeric" aria-label="Value" data-k="val" value="${esc(v)}"><button type="button" class="quiet" data-act="del-line" aria-label="Remove">✕</button></div>`;
const reasonLine = (r = {}) => `<div class="line"><select aria-label="Reason type" data-k="type">${REASONS.map(([v, l]) => `<option value="${v}"${r.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select><input aria-label="Reason" data-k="text" value="${esc(r.text ?? '')}" placeholder="e.g. short passing 78: can play as a deep-lying playmaker"><button type="button" class="quiet" data-act="del-line" aria-label="Remove">✕</button></div>`;
const ruleOptions = (sel = '') => `<option value="">no guideline</option>${warnRules.map((r) => `<option value="${esc(r.rule)}"${r.rule === sel ? ' selected' : ''}>${esc(r.label)}</option>`).join('')}`;
const againstLine = (a = {}) => `<div class="line"><select aria-label="Guideline it answers" data-k="rule">${ruleOptions(a.rule)}</select><input aria-label="Despite" data-k="text" value="${esc(a.text ?? '')}" placeholder="e.g. he is 31, but we need experience at the back"><button type="button" class="quiet" data-act="del-line" aria-label="Remove">✕</button></div>`;

function rationaleHTML() {
  return `<fieldset><legend>Rationale: why this player</legend>
    <p class="note" style="margin:0">The concrete reasons, tied to his numbers: price, wage, role fit with the attributes that prove it.</p>
    <div class="lines" id="reasons">${reasonLine()}</div>
    <div><button type="button" class="quiet" data-act="add-reason">+ Add a reason</button></div>
    <h3 style="margin:6px 0 0">Despite</h3>
    <p class="note" style="margin:0">What you accept anyway. Every guideline you override must be justified here, choosing the guideline it answers.</p>
    <div class="lines" id="against"></div>
    <div><button type="button" class="quiet" data-act="add-against">+ Add</button></div>
    <label for="short">Short form, carried into every future decision<input id="short" maxlength="150" autocomplete="off"></label>
    <div class="row"><button type="button" class="quiet" data-act="compose-short">Build from the reasons</button><span class="note" id="short-n">0/150</span></div>
  </fieldset>`;
}

function readRationale() {
  const reasons = $$('#reasons .line').map((l) => ({ type: $('[data-k=type]', l).value, text: $('[data-k=text]', l).value.trim() })).filter((r) => r.text);
  const against = $$('#against .line').map((l) => ({ rule: $('[data-k=rule]', l).value || undefined, text: $('[data-k=text]', l).value.trim() })).filter((a) => a.text);
  return { reasons, against, short: val('short') };
}

function composeShort(name) {
  const r = readRationale();
  let s = `${name ? name + ': ' : ''}${r.reasons.map((x) => x.text).join(', ')}${r.against.length ? ', despite ' + r.against.map((x) => x.text).join(', ') : ''}`;
  if (s.length > 150) s = s.slice(0, 149) + '…';
  $('#short').value = s;
  $('#short-n').textContent = `${s.length}/150`;
}

function historyBlock(p) {
  if (!p.rationales?.length) return '';
  return `<div class="hist"><h3>Rationales</h3>${p.rationales.map((r) => `<p><b>${esc(KIND[r.kind] ?? r.kind)}${r.at ? ` · ${fmtDate(r.at)}` : ''}</b> — ${esc(r.short)}</p>${r.reasons?.length ? `<p class="note">Why: ${r.reasons.map((x) => esc(x.text)).join('; ')}</p>` : ''}${r.against?.length ? `<p class="note">Despite: ${r.against.map((x) => esc(x.text)).join('; ')}</p>` : ''}`).join('')}</div>`;
}

function showChecks(res, extra = []) {
  const vs = [...res.violations, ...extra];
  warnRules = vs.filter((v) => v.severity === 'warning').map((v) => ({ rule: v.rule, label: v.message.slice(0, 70) }));
  $('#checks').innerHTML = vs.length
    ? vs.map((v) => `<li class="${v.severity}">${v.severity === 'error' ? 'Rule, blocks: ' : 'Guideline, justify it: '}${esc(v.message)}</li>`).join('')
    : '<li class="clear">All checks pass.</li>';
  for (const s of $$('#against [data-k=rule]')) {
    if (document.activeElement === s) continue;
    const cur = s.value;
    s.innerHTML = ruleOptions(cur);
  }
}

function playerFields(p = {}, mode) {
  const divs = [['', '–'], ...R.rulebook.divisionOrder.map((id) => [id, divName(id)]), ['other', 'Other league']];
  return `<div class="grid">
      ${field('p-name', 'Name', p.name, 'required autocomplete="off"')}
      ${select('p-pos', 'Position', POSITIONS.map((x) => [x, x]), p.position ?? 'CB')}
      ${field('p-alt', 'Alternative positions', p.altPositions, 'placeholder="e.g. LB, CDM"')}
      ${field('p-age', 'Age', p.age, 'type="number" min="14" max="45" inputmode="numeric" required')}
      ${field('p-nat', 'Nationality (code)', p.nationality ?? 'ENG', 'list="nat-list" autocomplete="off"')}
      ${field('p-ovr', 'OVR', p.ovr, 'type="number" min="1" max="99" inputmode="numeric"')}
      ${field('p-pot', 'Potential', p.potential, 'type="number" min="1" max="99" inputmode="numeric"')}
      ${field('p-h', 'Height (cm)', p.height, 'type="number" min="150" max="215" inputmode="numeric"')}
      ${select('p-foot', 'Foot', [['Right', 'Right'], ['Left', 'Left']], p.foot ?? 'Right')}
      ${field('p-wage', 'Weekly wage (£)', p.wage, 'type="number" min="0" inputmode="numeric"')}
      ${field('p-value', 'Market value (£)', p.value, 'type="number" min="0" inputmode="numeric"')}
      ${mode === 'signing' ? '' : field('p-until', 'Contract until', p.contractUntil, 'type="number" min="2000" max="2100" inputmode="numeric"')}
    </div>
    <datalist id="nat-list">${NATIONS.map((n) => `<option value="${n}">`).join('')}</datalist>
    <fieldset><legend>Loan</legend>
      ${check('p-loan', 'On loan from another club', !!p.loan)}
      <div class="grid">${field('p-lclub', 'Parent club', p.loan?.parentClub)}${select('p-ldiv', "Parent club's league", divs, p.loan?.parentDivision ?? '')}</div>
    </fieldset>
    <fieldset><legend>Key attributes for the role</legend>
      <p class="note" style="margin:0">The numbers the fit is based on: rationales point to them.</p>
      <div class="lines" id="attrs">${Object.entries(p.attributes ?? {}).map(([k, v]) => attrLine(k, v)).join('')}</div>
      <div class="row"><button type="button" class="quiet" data-act="suggest-attrs">Suggest for the position</button><button type="button" class="quiet" data-act="add-attr">+ Add attribute</button></div>
      <datalist id="attr-list">${ATTRS.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
    </fieldset>`;
}

function readPlayer() {
  const loan = $('#p-loan').checked ? { parentClub: val('p-lclub'), parentDivision: val('p-ldiv') || undefined } : null;
  const attributes = Object.fromEntries($$('#attrs .line').map((l) => [$('[data-k=name]', l).value.trim(), num($('[data-k=val]', l).value)]).filter(([k, v]) => k && v != null));
  return {
    name: val('p-name'), position: val('p-pos'), altPositions: val('p-alt'), age: num(val('p-age')),
    nationality: val('p-nat').toUpperCase(), ovr: num(val('p-ovr')), potential: num(val('p-pot')),
    height: num(val('p-h')), foot: val('p-foot'), wage: num(val('p-wage')), value: num(val('p-value')),
    contractUntil: $('#p-until') ? num(val('p-until')) : undefined, loan, attributes,
  };
}

function squadForm(p) {
  const isNew = !p;
  openDialog(`${head(isNew ? 'Player already in the squad' : p.name, isNew ? 'For players you already have: no market checks and no rationale.' : 'Player card')}
    ${playerFields(p ?? {}, 'squad')}
    ${p ? historyBlock(p) : ''}
    <div class="foot">
      <div class="row">${p ? `<button type="button" data-act="decide" data-id="${esc(p.id)}"${dis()}>${p.status === 'loanedOut' ? 'Return from loan' : 'Decision: renewal, sale…'}</button><button type="button" class="danger" data-act="delete" data-id="${esc(p.id)}"${dis()}>Delete</button>` : ''}</div>
      <button type="submit" class="main"${dis()}>Save</button>
    </div>`,
  async () => {
    const d = readPlayer();
    if (!d.name || d.age == null) { toast('Name and age are required.'); return; }
    if (isNew) {
      const ok = await run(() => S.db.collection(`careers/${S.careerId}/players`).add(clean({ ...d, status: 'active', addedAs: 'squad', createdAt: Date.now(), by: S.uid })), `${d.name} added to the squad.`);
      if (ok) closeDialog();
    } else {
      const ok = await run(() => S.db.doc(`careers/${S.careerId}/players/${p.id}`).update(clean({ ...d, updatedAt: Date.now() })), 'Card saved.');
      if (ok) closeDialog();
    }
  });
}

// ---------- signing ----------

function signingForm() {
  const c = S.career;
  openDialog(`${head('New signing', `${windowLabel(c.window?.label) ?? 'Window'} · transfer budget left ${money(c.window?.budgetRemaining)}`)}
    <fieldset><legend>Deal</legend>
      <div class="grid">
        ${select('o-kind', 'Type', [['transfer', 'Transfer'], ['free', 'Free agent'], ['loanIn', 'Loan in'], ['promotion', 'Academy promotion']], 'transfer')}
        ${field('o-fee', 'Fee (£)', '', 'type="number" min="0" inputmode="numeric"')}
        ${field('o-years', 'Contract length (years)', '', 'type="number" min="1" max="5" inputmode="numeric"')}
      </div>
      ${check('o-marquee', "Marquee signing: wage above the cap, with the DoF's explicit approval")}
    </fieldset>
    ${playerFields({}, 'signing')}
    <fieldset><legend>Checks</legend><ul class="checks" id="checks"></ul></fieldset>
    ${rationaleHTML()}
    <div class="foot"><span class="note">A signing that breaks a rule is not recorded.</span><button type="submit" class="main"${dis()}>Record the signing</button></div>`,
  saveSigning, () => showChecks(...signingCheck()));
}

function readOp() {
  return { kind: val('o-kind'), fee: num(val('o-fee')) ?? 0, years: num(val('o-years')), marquee: $('#o-marquee').checked };
}

function signingCheck() {
  const p = readPlayer();
  const op = readOp();
  if (op.kind === 'loanIn' && !$('#p-loan').checked) { $('#p-loan').checked = true; p.loan = { parentClub: val('p-lclub'), parentDivision: val('p-ldiv') || undefined }; }
  const st = clubState();
  const res = R.validateSigning(st, { player: { ...p, age: p.age ?? 0 }, fee: op.fee, wage: p.wage ?? 0, years: p.loan ? null : op.years, marquee: op.marquee });
  const extra = [];
  if (op.kind === 'promotion' && p.age != null) extra.push(...R.validatePromotion({ age: p.age }).violations);
  if (!p.loan && op.years == null) extra.push({ rule: 'contract.missing', severity: 'error', message: 'Set the contract length.' });
  return [res, extra];
}

async function saveSigning() {
  const c = S.career;
  const p = readPlayer();
  const op = readOp();
  if (!p.name || p.age == null) { toast('Name and age are required.'); return; }
  const [res, extra] = signingCheck();
  const all = { ok: res.ok && !extra.some((v) => v.severity === 'error'), violations: [...res.violations, ...extra] };
  if (!all.ok) { toast('Some rules are broken: fix the deal before recording it.'); return; }
  const rat = readRationale();
  if (!rat.reasons.length) { toast('Write at least one reason: why this player?'); return; }
  const missing = R.missingJustifications(all, rat);
  if (missing.length) { toast(`A "despite" is missing for: ${missing.map((m) => m.message).join(' ')}`); return; }
  if (!rat.short) composeShort(p.name);
  rat.short = val('short');
  const top = R.highestWage(active());
  const usedMarquee = op.marquee && top > 0 && (p.wage ?? 0) > top * R.rulebook.general.wageCap.multipleOfHighestWage;
  const foreign = op.kind !== 'promotion' && R.isForeign(p);
  const now = Date.now();
  const rationale = { kind: op.kind, at: now, by: S.uid, ...rat };
  const doc = {
    ...p, status: 'active', addedAs: 'signing',
    contractUntil: p.loan ? null : (c.season?.year ?? new Date().getFullYear()) + op.years,
    acquired: { kind: op.kind, fee: op.fee, years: p.loan ? null : op.years, marquee: usedMarquee, window: c.window?.label, season: c.season?.number, at: now },
    rationales: [rationale], createdAt: now, by: S.uid,
  };
  const ok = await run(async () => {
    const ref = await S.db.collection(`careers/${S.careerId}/players`).add(clean(doc));
    await S.db.doc(`careers/${S.careerId}`).update({
      window: { budgetRemaining: (c.window?.budgetRemaining ?? 0) - op.fee, foreignersSigned: (c.window?.foreignersSigned ?? 0) + (foreign ? 1 : 0) },
      season: { marqueeUsed: (c.season?.marqueeUsed ?? 0) + (usedMarquee ? 1 : 0) },
    });
    await addEvent({ type: 'signing', kind: op.kind, playerId: ref.id, playerName: p.name, short: rat.short, fee: op.fee });
  }, `${p.name}: signing recorded.`);
  if (ok) closeDialog();
}

// ---------- decisions on a player: renewal, sale, release, loan out, return ----------

function decisionForm(p) {
  if (p.status === 'loanedOut') {
    openDialog(`${head(`${p.name}: return from loan`)}<p>The player comes back into the squad.</p><div class="foot"><span></span><button type="submit" class="main"${dis()}>Confirm the return</button></div>`, async () => {
      const ok = await run(async () => {
        await S.db.doc(`careers/${S.careerId}/players/${p.id}`).update({ status: 'active', exit: null });
        await addEvent({ type: 'decision', kind: 'return', playerId: p.id, playerName: p.name, short: 'Back from loan' });
      }, `${p.name} is back.`);
      if (ok) closeDialog();
    });
    return;
  }
  openDialog(`${head(`Decision on ${p.name}`, `${p.position ?? ''} · age ${p.age} · OVR ${p.ovr ?? '–'} · ${money(p.wage)} a week · contract until ${p.contractUntil ?? '–'}`)}
    ${historyBlock(p) || '<p class="note">No rationale recorded: he was already in the squad.</p>'}
    <fieldset><legend>Decision</legend>
      <div class="grid">
        ${select('d-kind', 'Type', [['renewal', 'Renewal'], ['sale', 'Sale'], ['release', 'Release'], ['loanOut', 'Loan out']], 'renewal')}
        <div data-for="renewal">${field('d-years', 'Renewal length (years)', '', 'type="number" min="1" max="5" inputmode="numeric"')}</div>
        <div data-for="renewal">${field('d-wage', 'New weekly wage (£)', p.wage, 'type="number" min="0" inputmode="numeric"')}</div>
        <div data-for="sale">${field('d-fee', 'Fee received (£)', '', 'type="number" min="0" inputmode="numeric"')}</div>
        <div data-for="sale">${field('d-sellon', 'Sell-on clause (%)', '', 'type="number" min="0" max="50" inputmode="numeric"')}</div>
        <div data-for="sale loanOut">${field('d-club', 'Destination club', '')}</div>
      </div>
    </fieldset>
    <fieldset><legend>Checks</legend><ul class="checks" id="checks"></ul></fieldset>
    ${rationaleHTML()}
    <p class="note" style="margin:0">If there were rationales, also say whether the original reasons still hold.</p>
    <div class="foot"><span></span><button type="submit" class="main"${dis()}>Record the decision</button></div>`,
  () => saveDecision(p), () => { toggleKind(); showChecks(decisionCheck(p)); });
  dlg.dataset.player = p.name;
}

function toggleKind() {
  const k = val('d-kind');
  for (const el of $$('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(k);
}

function decisionCheck(p) {
  const k = val('d-kind');
  if (k === 'renewal') {
    const years = num(val('d-years'));
    const others = active().filter((x) => x.id !== p.id);
    const v = [
      ...(years == null ? [{ rule: 'contract.missing', severity: 'error', message: 'Set the renewal length.' }] : R.validateContract({ age: p.age, years }).violations),
      ...R.validateWage({ wage: num(val('d-wage')) ?? p.wage ?? 0 }, clubState(others)).violations,
    ];
    return { ok: !v.some((x) => x.severity === 'error'), violations: v };
  }
  if (k === 'sale') return R.validateYouthSale({ age: p.age, sellOnPercent: num(val('d-sellon')) });
  return { ok: true, violations: [] };
}

async function saveDecision(p) {
  const c = S.career;
  const k = val('d-kind');
  const res = decisionCheck(p);
  if (!res.ok) { toast('Some rules are broken: fix the decision before recording it.'); return; }
  const rat = readRationale();
  if (!rat.reasons.length) { toast('Write at least one reason: why this decision?'); return; }
  const missing = R.missingJustifications(res, rat);
  if (missing.length) { toast(`A "despite" is missing for: ${missing.map((m) => m.message).join(' ')}`); return; }
  if (!rat.short) composeShort(p.name);
  rat.short = val('short');
  const now = Date.now();
  const rationales = [...(p.rationales ?? []), { kind: k, at: now, by: S.uid, ...rat }];
  const ref = S.db.doc(`careers/${S.careerId}/players/${p.id}`);
  let patch;
  let fee = 0;
  if (k === 'renewal') {
    patch = { wage: num(val('d-wage')) ?? p.wage, contractUntil: (c.season?.year ?? new Date().getFullYear()) + num(val('d-years')), rationales };
  } else {
    fee = k === 'sale' ? num(val('d-fee')) ?? 0 : 0;
    patch = { status: k === 'loanOut' ? 'loanedOut' : 'out', exit: { kind: k, fee, sellOn: num(val('d-sellon')), club: val('d-club') || undefined, window: c.window?.label, season: c.season?.number, at: now }, rationales };
  }
  const ok = await run(async () => {
    await ref.update(clean(patch));
    if (fee) await S.db.doc(`careers/${S.careerId}`).update({ window: { budgetRemaining: (c.window?.budgetRemaining ?? 0) + fee } });
    await addEvent({ type: 'decision', kind: k, playerId: p.id, playerName: p.name, short: rat.short, fee });
  }, `${p.name}: ${KIND[k].toLowerCase()} recorded.`);
  if (ok) closeDialog();
}

// ---------- import: CSV file or pasted table ----------

// Header aliases, English and Italian, compared after norm() (lower case, no accents).
const HEADERS = {
  name: ['name', 'player', 'nome', 'giocatore'], position: ['position', 'pos', 'ruolo', 'posizione'],
  altPositions: ['alternative positions', 'alt positions', 'alt', 'ruoli alternativi', 'altri ruoli'], age: ['age', 'eta'],
  ovr: ['ovr', 'overall', 'val'], potential: ['potential', 'pot', 'potenziale'],
  nationality: ['nationality', 'nation', 'nat', 'naz', 'nazionalita'], wage: ['wage', 'weekly wage', 'ingaggio', 'stipendio'],
  value: ['value', 'market value', 'valore', 'valore di mercato'], contractUntil: ['contract', 'contract until', 'contratto', 'scadenza'],
  height: ['height', 'altezza'], foot: ['foot', 'preferred foot', 'piede'],
};
const DEFAULT_COLS = ['name', 'position', 'age', 'ovr', 'potential', 'nationality', 'wage', 'contractUntil', 'height', 'foot'];
const CSV_TEMPLATE = 'Name;Position;Alternative positions;Age;OVR;Potential;Nationality;Wage;Value;Contract;Height;Foot;Sprint Speed;Strength;Short Passing;Finishing\nJohn Smith;CB;CDM;27;67;70;ENG;6500;900000;2029;188;Right;68;74;71;40';
const GPT_PROMPT = `From the images I send you (EA SPORTS FC 26 squad or player screenshots), extract every player's data and give me ONLY a CSV, with no other text, using a semicolon as separator and exactly this header:
Name;Position;Alternative positions;Age;OVR;Potential;Nationality;Wage;Value;Contract;Height;Foot
Rules:
- Position as FC codes: GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, ST, CF.
- Nationality as a three-letter code: ENG, SCO, WAL, NIR, IRL, NED, FRA…
- Weekly wage and value as whole numbers in pounds, no symbols (e.g. 6500, 900000).
- Contract: the expiry year only (e.g. 2029). Height in centimetres (e.g. 188). Foot: Right or Left.
- If the screenshots show attributes, add one column for each, named as in FC (e.g. Sprint Speed;Strength;Short Passing;Finishing), with the number.
- If a value can't be read, leave the cell empty: do not guess it.`;

function splitCSV(text) {
  text = String(text ?? '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const count = (ch) => first.split(ch).length - 1;
  const sep = first.includes('\t') ? '\t' : count(';') >= count(',') && count(';') > 0 ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endRow = () => { row.push(cell.trim()); if (row.some((c) => c !== '')) rows.push(row); row = []; cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else cell += ch;
  }
  endRow();
  return rows;
}

function parseMoney(s) {
  let t = String(s ?? '').trim().toLowerCase().replace(/[£€$\s]/g, '');
  if (!t) return null;
  let mult = 1;
  if (t.endsWith('m')) { mult = 1e6; t = t.slice(0, -1); } else if (t.endsWith('k')) { mult = 1e3; t = t.slice(0, -1); }
  t = mult > 1 ? t.replace(',', '.') : t.replace(/[.,]/g, '');
  const n = parseFloat(t);
  return Number.isNaN(n) ? null : Math.round(n * mult);
}
const parseInt10 = (s) => { const m = String(s ?? '').match(/\d+/); return m ? Number(m[0]) : null; };
const parseYear = (s) => { const m = String(s ?? '').match(/(19|20)\d{2}/g); return m ? Number(m[m.length - 1]) : null; };
function parseHeight(s) {
  const h = parseFloat(String(s ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
  if (Number.isNaN(h)) return null;
  return Math.round(h < 3 ? h * 100 : h);
}
const dropEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ''));

function parseTable(text) {
  const rows = splitCSV(text);
  if (!rows.length) return [];
  const first = rows[0].map(norm);
  const isHeader = first.some((c) => Object.values(HEADERS).some((a) => a.includes(c)));
  const cols = isHeader
    ? first.map((c) => Object.keys(HEADERS).find((k) => HEADERS[k].includes(c)) ?? (ATTR_BY_KEY[c] ? `attr:${ATTR_BY_KEY[c]}` : null))
    : DEFAULT_COLS;
  return (isHeader ? rows.slice(1) : rows).map((r) => {
    const o = {};
    const attributes = {};
    cols.forEach((k, i) => {
      if (!k || r[i] == null || r[i] === '') return;
      if (k.startsWith('attr:')) { const v = parseInt10(r[i]); if (v != null) attributes[k.slice(5)] = v; } else o[k] = r[i];
    });
    // Only the fields the file actually has: an update must never blank a value the file leaves out.
    return dropEmpty({
      name: o.name ?? '', position: o.position ? parsePos(o.position) : undefined,
      altPositions: o.altPositions ? String(o.altPositions).split(/[,/ ]+/).filter(Boolean).map(parsePos).join(', ') : undefined,
      age: parseInt10(o.age), ovr: parseInt10(o.ovr), potential: parseInt10(o.potential),
      nationality: o.nationality ? String(o.nationality).trim().toUpperCase() : undefined,
      wage: parseMoney(o.wage), value: parseMoney(o.value), contractUntil: parseYear(o.contractUntil),
      height: parseHeight(o.height), foot: o.foot ? parseFoot(o.foot) : undefined,
      attributes,
    });
  }).filter((p) => p.name && p.age != null);
}

async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); } catch { toast("Couldn't copy: select the text and copy it by hand."); }
}

function importForm() {
  const existing = new Map(active().map((p) => [norm(p.name), p]));
  openDialog(`${head('Import the squad', 'From a CSV file, or by pasting rows copied from a spreadsheet.')}
    <label for="t-file">CSV file<input type="file" id="t-file" accept=".csv,text/csv,.txt,text/plain"></label>
    <label for="t-text">Or paste the rows<textarea id="t-text" rows="7" placeholder="${esc(CSV_TEMPLATE)}"></textarea></label>
    <p class="note" style="margin:0">Separator: semicolon, comma or tab. With a header row the column order is free, and columns named after an attribute (e.g. Short Passing) go into the player card. Italian headers and positions work too.</p>
    <div class="row">
      <button type="button" class="quiet" data-act="copy-template">Copy the CSV template</button>
      <button type="button" class="quiet" data-act="copy-gpt">Copy the instructions for ChatGPT</button>
    </div>
    ${check('t-update', 'Update players already in the squad with the same name (OVR, wage, attributes…) instead of skipping them', true)}
    <div id="t-prev"></div>
    <div class="foot"><span class="note">Check the preview: one misread OVR skews every calculation.</span><button type="submit" class="main" id="t-go" disabled>Import</button></div>`,
  async () => {
    const list = parseTable(val('t-text'));
    if (!list.length || readOnly()) return;
    const update = $('#t-update').checked;
    const go = $('#t-go');
    go.disabled = true;
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const ok = await run(async () => {
      for (const [i, p] of list.entries()) {
        go.textContent = `Importing ${i + 1} of ${list.length}…`;
        const old = existing.get(norm(p.name));
        if (old && !update) { skipped++; continue; }
        if (old) {
          await S.db.doc(`careers/${S.careerId}/players/${old.id}`).update(clean({ ...p, attributes: { ...(old.attributes ?? {}), ...p.attributes }, updatedAt: Date.now() }));
          updated++;
        } else {
          await S.db.collection(`careers/${S.careerId}/players`).add(clean({ ...p, status: 'active', addedAs: 'squad', createdAt: Date.now(), by: S.uid }));
          added++;
        }
      }
    });
    if (ok) {
      toast([added && `${plural(added, 'player', 'players')} added`, updated && `${updated} updated`, skipped && `${skipped} skipped (already in the squad)`].filter(Boolean).join(', ') + '.');
      closeDialog();
    }
  },
  () => {
    const list = parseTable(val('t-text'));
    const update = $('#t-update').checked;
    const go = $('#t-go');
    const isOld = (p) => existing.has(norm(p.name));
    const nNew = list.filter((p) => !isOld(p)).length;
    const nOld = list.length - nNew;
    go.disabled = !list.length || readOnly() || (!update && !nNew);
    go.textContent = list.length ? `Import ${plural(update ? list.length : nNew, 'player', 'players')}` : 'Import';
    $('#t-prev').innerHTML = list.length
      ? `<p class="note" style="margin:0 0 6px">${nNew} new${nOld ? `, ${nOld} already in the squad (${update ? 'only the fields in the file are updated' : 'skipped'})` : ''}.</p>
        <div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Pos</th><th>Age</th><th>OVR / POT</th><th>Nat</th><th>Wage</th><th>Contract</th><th>Attributes</th></tr></thead><tbody>${list.slice(0, 12).map((p) => `<tr><td>${esc(p.name)}${isOld(p) ? '<span class="tag">in squad</span>' : ''}</td><td>${esc(p.position ?? '')}</td><td>${esc(p.age)}</td><td>${esc(p.ovr ?? '–')}${p.potential ? ` / ${esc(p.potential)}` : ''}</td><td>${esc(p.nationality ?? '')}</td><td>${money(p.wage)}</td><td>${esc(p.contractUntil ?? '')}</td><td>${Object.keys(p.attributes ?? {}).length || ''}</td></tr>`).join('')}</tbody></table></div>${list.length > 12 ? `<p class="note">…and ${list.length - 12} more.</p>` : ''}`
      : (val('t-text') ? '<p class="note">No valid rows: each needs at least a name and an age.</p>' : '');
  });
  $('#t-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) { toast('File too large: a squad CSV is a few KB.'); return; }
    $('#t-text').value = await file.text();
    onInput?.($('#f'));
  });
}

// ---------- events ----------

const player = (id) => S.players.find((p) => p.id === id);

const ACTIONS = {
  close: () => closeDialog(),
  'career-new': () => careerForm(null),
  'career-edit': () => S.career && careerForm(S.career),
  'add-squad': () => squadForm(null),
  signing: () => signingForm(),
  paste: () => importForm(),
  'copy-template': () => copyText(CSV_TEMPLATE, 'CSV template copied.'),
  'copy-gpt': () => copyText(GPT_PROMPT, 'Instructions copied: paste them into ChatGPT with the screenshots.'),
  player: (b) => { const p = player(b.dataset.id); if (p) squadForm(p); },
  decide: (b) => { const p = player(b.dataset.id); if (p) decisionForm(p); },
  delete: async (b) => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Confirm: delete the card'; return; }
    const p = player(b.dataset.id);
    if (p && await run(() => S.db.doc(`careers/${S.careerId}/players/${p.id}`).delete(), `${p.name} deleted.`)) closeDialog();
  },
  'del-line': (b) => { b.closest('.line').remove(); onInput?.($('#f')); },
  'add-attr': () => $('#attrs').insertAdjacentHTML('beforeend', attrLine()),
  'suggest-attrs': () => {
    const have = new Set($$('#attrs [data-k=name]').map((i) => i.value.trim()));
    for (const a of ROLE_ATTRS[val('p-pos')] ?? []) if (!have.has(a)) $('#attrs').insertAdjacentHTML('beforeend', attrLine(a));
  },
  'add-reason': () => $('#reasons').insertAdjacentHTML('beforeend', reasonLine()),
  'add-against': () => $('#against').insertAdjacentHTML('beforeend', againstLine()),
  'compose-short': () => composeShort($('#p-name') ? val('p-name') : dlg.dataset.player),
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  if (b.tagName === 'TR' && e.target.closest('button,a')) return;
  ACTIONS[b.dataset.act]?.(b, e);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches?.('tr[data-act]')) ACTIONS.player(e.target);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'career-select') { selectCareer(e.target.value); render(); }
});
dlg.addEventListener('input', () => {
  const s = $('#short');
  if (s) $('#short-n').textContent = `${s.value.length}/150`;
  onInput?.($('#f'));
});
dlg.addEventListener('change', () => onInput?.($('#f')));
dlg.addEventListener('submit', (e) => {
  e.preventDefault();
  onSubmit?.();
});
dlg.addEventListener('close', () => { onSubmit = null; onInput = null; });
