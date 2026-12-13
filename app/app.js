// DoF Desk — phase 2: group career, squad with key attributes and rationales, dashboard.
// Data lives in the artifact's shared database (one artifact per group):
//   careers/{careerId}, careers/{careerId}/players/{playerId}, careers/{careerId}/events/{eventId}
import { createRules } from './rules/validators.js';
import { ATTR_ABBR, FIT_MIN, bestEleven, bestSlot, CANDIDATE_STATUS, faceCheck, IDENTIKIT_TOOL, identikitFor, identikitLines, identikitMisses, matchByName, namesMatch, readIdentikit, NOTEBOOK_TOOL, NOTE_KINDS, NOTE_WHEN, OUTCOME_IT, readNotebook, nextDivision, parsePlayStyles, seasonEnd, suggestedOutcome, PROPOSAL_TOOL, RANKING_TOOL, ROLE_SLOTS, SIGNING_KINDS, buildPrompt, candidateCost, candidateFit, candidateSlot, findTeam, fitFor, readProposal, readRanking, readStandings, squadByRole, zoneOf } from './dof.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const money = (n) => (n == null || n === '' ? '–' : '€' + Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }));
const fmtTime = (t) => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDate = (t) => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: '2-digit' });
const clean = (o) => JSON.parse(JSON.stringify(o));
const sum = (a) => a.reduce((s, x) => s + (x ?? 0), 0);

const POSITIONS = ['POR', 'DC', 'TS', 'TD', 'ES', 'ED', 'CDC', 'CC', 'COC', 'AS', 'AD', 'ATT'];
const POS_ORDER = Object.fromEntries(POSITIONS.map((p, i) => [p, i]));
const EN_POS = { GK: 'POR', CB: 'DC', LB: 'TS', RB: 'TD', LWB: 'ES', RWB: 'ED', CDM: 'CDC', CM: 'CC', CAM: 'COC', LM: 'ES', RM: 'ED', LW: 'AS', RW: 'AD', ST: 'ATT', CF: 'ATT' };
// Attribute names as in FC 26 (Italian), in the game's order.
const ATTRS = ['Accelerazione', 'Velocità scatto', 'Finalizzazione', 'Posizionamento in attacco', 'Potenza tiro', 'Tiri dalla distanza', 'Rigori', 'Tiri al volo', 'Visione', 'Cross', 'Precisione punizioni', 'Passaggio lungo', 'Passaggio corto', 'Effetto', 'Agilità', 'Equilibrio', 'Reattività', 'Freddezza', 'Controllo palla', 'Dribbling', 'Intercettazioni', 'Precisione di testa', 'Lettura difensiva', 'Contrasto in piedi', 'Scivolata', 'Elevazione', 'Resistenza', 'Forza', 'Aggressività', 'Tuffo', 'Presa', 'Rinvio', 'Riflessi', 'Piazzamento'];
// Other names for the same attribute: the game's abbreviations, the names used by the first version of the app, English.
const ATTR_ALIASES = {
  ...Object.fromEntries(Object.entries(ATTR_ABBR).map(([name, abbr]) => [abbr.toLowerCase(), name])), 'por: piazzamento': 'Piazzamento',
  velocita: 'Velocità scatto', salto: 'Elevazione', 'colpo di testa': 'Precisione di testa', 'tiro da lontano': 'Tiri dalla distanza',
  'potenza di tiro': 'Potenza tiro', 'posizione offensiva': 'Posizionamento in attacco', marcatura: 'Lettura difensiva', 'contrasto in scivolata': 'Scivolata',
  acceleration: 'Accelerazione', 'sprint speed': 'Velocità scatto', stamina: 'Resistenza', strength: 'Forza', jumping: 'Elevazione', agility: 'Agilità',
  balance: 'Equilibrio', reactions: 'Reattività', 'heading accuracy': 'Precisione di testa', 'short passing': 'Passaggio corto', 'long passing': 'Passaggio lungo',
  vision: 'Visione', crossing: 'Cross', 'ball control': 'Controllo palla', finishing: 'Finalizzazione', 'long shots': 'Tiri dalla distanza', 'shot power': 'Potenza tiro',
  'att. position': 'Posizionamento in attacco', interceptions: 'Intercettazioni', 'def. awareness': 'Lettura difensiva', 'standing tackle': 'Contrasto in piedi',
  'sliding tackle': 'Scivolata', aggression: 'Aggressività', composure: 'Freddezza', 'gk diving': 'Tuffo', 'gk handling': 'Presa', 'gk kicking': 'Rinvio',
  'gk positioning': 'Piazzamento', 'gk reflexes': 'Riflessi', penalties: 'Rigori', volleys: 'Tiri al volo', 'fk accuracy': 'Precisione punizioni', curve: 'Effetto',
  // The labels FC 26 shows in Italian.
  'acceleraz.': 'Accelerazione', 'vel. scatto': 'Velocità scatto', 'finalizzaz.': 'Finalizzazione', 'pos. attacco': 'Posizionamento in attacco', 'pot. tiro': 'Potenza tiro',
  'tiri dist.': 'Tiri dalla distanza', 'prec. puniz.': 'Precisione punizioni', 'pass. lungo': 'Passaggio lungo', 'pass. corto': 'Passaggio corto', 'contr. palla': 'Controllo palla',
  'intercettaz.': 'Intercettazioni', 'prec. testa': 'Precisione di testa', 'lettura dif.': 'Lettura difensiva', 'contr. piedi': 'Contrasto in piedi', 'piazzam.': 'Piazzamento',
};
const attrName = (k) => ATTR_BY_KEY[norm(k)] ?? k;
const ROLE_ATTRS = {
  POR: ['Riflessi', 'Tuffo', 'Presa', 'Piazzamento', 'Rinvio'],
  DC: ['Velocità scatto', 'Forza', 'Precisione di testa', 'Passaggio corto', 'Lettura difensiva', 'Contrasto in piedi'],
  TS: ['Resistenza', 'Velocità scatto', 'Passaggio corto', 'Contrasto in piedi', 'Cross'],
  TD: ['Accelerazione', 'Velocità scatto', 'Resistenza', 'Dribbling', 'Cross'],
  ES: ['Resistenza', 'Velocità scatto', 'Cross', 'Dribbling', 'Contrasto in piedi'],
  ED: ['Resistenza', 'Velocità scatto', 'Cross', 'Dribbling', 'Contrasto in piedi'],
  CDC: ['Intercettazioni', 'Passaggio corto', 'Passaggio lungo', 'Visione', 'Contrasto in piedi'],
  CC: ['Resistenza', 'Passaggio corto', 'Forza', 'Contrasto in piedi', 'Posizionamento in attacco'],
  COC: ['Visione', 'Passaggio corto', 'Dribbling', 'Tiri dalla distanza', 'Controllo palla'],
  AS: ['Accelerazione', 'Velocità scatto', 'Dribbling', 'Finalizzazione', 'Cross'],
  AD: ['Accelerazione', 'Velocità scatto', 'Dribbling', 'Finalizzazione', 'Cross'],
  ATT: ['Finalizzazione', 'Velocità scatto', 'Accelerazione', 'Precisione di testa', 'Forza', 'Posizionamento in attacco'],
};
const REASONS = [['fit', 'Fit col ruolo'], ['price', 'Prezzo'], ['wage', 'Ingaggio'], ['age', 'Età'], ['potential', 'Potenziale'], ['resale', 'Rivendita'], ['offer', 'Offerta'], ['contract', 'Contratto'], ['other', 'Altro']];
const KIND = { transfer: 'Acquisto', free: 'Svincolato', loanIn: 'Prestito in entrata', promotion: "Promozione dall'Academy", renewal: 'Rinnovo', sale: 'Cessione', release: 'Svincolo', loanOut: 'Prestito in uscita', return: 'Rientro dal prestito', expired: 'Fine contratto', loanEnd: 'Fine prestito' };
// Data saved during the short English version of the app (12/12/2026) is converted on read.
const EN_TO_IT_POS = { GK: 'POR', CB: 'DC', LB: 'TS', RB: 'TD', LWB: 'TS', RWB: 'TD', CDM: 'CDC', CM: 'CC', CAM: 'COC', LM: 'ES', RM: 'ED', LW: 'AS', RW: 'AD', ST: 'ATT', CF: 'ATT' };
const WINDOW_IT = { 'Summer window': 'Mercato estivo', 'January window': 'Mercato invernale' };
const itPos = (x) => { const u = String(x ?? '').trim().toUpperCase(); return EN_TO_IT_POS[u] ?? u; };
function normalizePlayer(p) {
  const o = { ...p };
  if (o.position) o.position = itPos(o.position);
  if (o.altPositions) o.altPositions = String(o.altPositions).split(/[,/ ·]+/).filter(Boolean).map(itPos).join(', ');
  if (o.foot === 'Right') o.foot = 'Destro';
  if (o.foot === 'Left') o.foot = 'Sinistro';
  if (o.attributes) o.attributes = Object.fromEntries(Object.entries(o.attributes).map(([k, v]) => [attrName(k), v]));
  return o;
}
const NATIONS = ['ENG', 'SCO', 'WAL', 'NIR', 'IRL', 'NED', 'BEL', 'DEN', 'NOR', 'SWE', 'FIN', 'ISL', 'FRA', 'GER', 'ESP', 'ITA', 'POR', 'AUT', 'SUI', 'USA', 'CAN', 'AUS', 'JAM', 'NGA', 'GHA'];
// Where each role of the 5-3-2 (ROLE_SLOTS in dof.js) sits on a 68 x 105 pitch, attack at the top.
const PITCH = {
  'ATT-S': [24, 20], 'ATT-D': [44, 20], TS: [7, 50], 'CC-S': [20, 44], 'CC-D': [48, 44], TD: [61, 50],
  CDC: [34, 58], 'DC-S': [16, 78], 'DC-C': [34, 81], 'DC-D': [52, 78], POR: [34, 97],
};

const S = {
  db: null, user: null, uid: null, myName: '', names: {}, canWrite: null, careers: [], careersLoaded: false, careerId: null, career: null,
  players: [], events: [], chat: [], proposals: [], reports: [], unsub: [], barKey: '',
  sample: undefined, // claude.use('sample'): undefined while loading, null when this view can't ask Claude
  dof: { busy: false, streaming: '', pendingText: '', abort: null, denied: false },
};
let R = null;
let onSubmit = null;
let onInput = null;
let warnRules = [];

// ---------- boot ----------

boot();

async function boot() {
  try {
    const res = await fetch(new URL('./rules/rulebook.json', import.meta.url));
    if (!res.ok) throw new Error(res.status);
    R = createRules(await res.json());
  } catch {
    status('Non riesco a caricare il regolamento: ricarica la pagina.');
    return;
  }
  if (!window.claude?.use) {
    status('Apri questa pagina in Claude: il database del gruppo è disponibile solo lì.');
    return;
  }
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  S.db = db;
  S.user = user;
  if (!db) {
    status("Database non disponibile: apri la pagina dopo aver fatto l'accesso con l'account invitato.");
    return;
  }
  if (user) {
    S.uid = await user.id();
    S.canWrite = (await user.can?.('data.write')) ?? null;
    user.profiles?.([S.uid]).then((ps) => { S.myName = ps?.[S.uid]?.name || ''; }).catch(() => {});
  }
  subscribeCareers();
  claude.use('sample').then((s) => { S.sample = s; renderDof(); }, () => { S.sample = null; renderDof(); });
}

function subscribeCareers() {
  const timer = setTimeout(() => status('Il database non risponde ancora: i dati mostrati potrebbero non essere aggiornati.'), 10000);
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
  S.chat = [];
  S.proposals = [];
  S.reports = [];
  S.candidates = [];
  S.searches = [];
  S.seasons = [];
  S.notes = [];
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
  S.unsub.push(S.db.collection(`${base}/chat`).orderBy('at', 'desc').limit(40).onSnapshot(
    (snap) => { S.chat = snap.docs.map((d) => ({ ...d.data(), id: d.id })).reverse(); renderDof(); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/candidates`).orderBy('at', 'desc').limit(80).onSnapshot(
    (snap) => { S.candidates = snap.docs.map((d) => ({ ...d.data(), id: d.id })); render(); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/seasons`).orderBy('at', 'desc').limit(5).onSnapshot(
    (snap) => { S.seasons = snap.docs.map((d) => ({ ...d.data(), id: d.id })); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/notes`).orderBy('at', 'desc').limit(60).onSnapshot(
    (snap) => { S.notes = snap.docs.map((d) => ({ ...d.data(), id: d.id })); renderDof(); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/searches`).orderBy('at', 'desc').limit(30).onSnapshot(
    (snap) => { S.searches = snap.docs.map((d) => ({ ...d.data(), id: d.id })); render(); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/reports`).orderBy('at', 'desc').limit(6).onSnapshot(
    (snap) => { S.reports = snap.docs.map((d) => ({ ...d.data(), id: d.id })); render(); },
    (e) => status(errText(e))
  ));
  S.unsub.push(S.db.collection(`${base}/proposals`).orderBy('at', 'desc').limit(30).onSnapshot(
    (snap) => { S.proposals = snap.docs.map((d) => ({ ...d.data(), id: d.id })); renderDof(); },
    (e) => status(errText(e))
  ));
}

// ---------- helpers ----------

function status(msg) { $('#status').textContent = msg; }

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  // An open modal dialog sits above the whole page: the message must live inside it to be seen.
  if (dlg.open) { if (t.parentNode !== dlg) dlg.append(t); } else if (t.parentNode !== document.body) document.body.append(t);
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.textContent = ''; }, 6000);
}

function errText(e) {
  switch (e?.code) {
    case 'invalid_argument': return 'Non puoi modificare i dati: chiedi al proprietario di invitarti come Collaboratore.';
    case 'quota_exceeded': return 'Il database del gruppo è pieno: elimina dati vecchi prima di aggiungerne altri.';
    case 'resource_exhausted': return 'Troppe operazioni in poco tempo: riprova tra qualche secondo.';
    case 'revoked': case 'not_granted': return 'Accesso al database non più disponibile in questa pagina.';
    default: return 'Operazione non riuscita: riprova.';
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
const WEEKS = () => R.rulebook.general.budget.wageWeeksCharged;
const costLine = (cost) => (cost > 0 ? `Toglie dal budget ${money(cost)}` : cost < 0 ? `Rimette nel budget ${money(-cost)}` : 'Nessun effetto sul budget');
const seasonLabel = (y) => (y ? `${y}/${String(Number(y) + 1).slice(2)}` : '');
const active = () => S.players.filter((p) => (p.status ?? 'active') === 'active');
const byRole = (a, b) => (POS_ORDER[a.position] ?? 99) - (POS_ORDER[b.position] ?? 99) || (b.ovr ?? 0) - (a.ovr ?? 0);
// The role a player fits best (among those he plays) and his fit there.
function fitCell(p) {
  const f = bestSlot(p);
  return f?.score == null ? '–' : `<b>${f.score}</b> <span class="note">${esc(f.slot)}</span>`;
}
const lastShort = (p) => (p.rationales?.length ? p.rationales[p.rationales.length - 1].short : '');

function clubState(players = active()) {
  const c = S.career;
  return {
    division: safeDivision(c),
    players,
    window: { foreignersSigned: c.window?.foreignersSigned ?? 0, budgetRemaining: c.window?.budgetRemaining ?? null },
    season: { marqueeUsed: c.season?.marqueeUsed ?? 0 },
    wageBudget: null, // one budget for fees and wages (rulebook general.budget)
  };
}

async function addEvent(e) {
  await S.db.collection(`careers/${S.careerId}/events`).add(clean({ window: S.career?.window?.label, season: S.career?.season?.number, ...e, by: S.uid, at: Date.now() }));
}

// ---------- render ----------

function render() {
  if (!R) return;
  renderHeader();
  const v = $('#view');
  if (!S.db || !S.career) {
    delete v.dataset.career;
    v.innerHTML = S.db && S.careersLoaded ? emptyHTML() : '';
    return;
  }
  // The DoF's panel is built once per career and updated in place, so typing and scrolling survive live updates.
  if (v.dataset.career !== S.careerId || !$('#v-dof')) {
    v.dataset.career = S.careerId;
    v.innerHTML = '<div id="v-desk"></div><section id="v-dof" class="sq dof" aria-labelledby="dof-title"></section><div id="v-rest"></div>';
  }
  $('#v-desk').innerHTML = deskHTML();
  $('#v-rest').innerHTML = squadHTML() + marketHTML() + historyHTML();
  renderDof();
  fillNames();
}

function renderHeader() {
  const c = S.career;
  $('#club').textContent = c ? c.club || 'Carriera senza nome' : 'DoF Desk';
  $('#meta').textContent = c
    ? [divName(c.division), `stagione ${c.season?.number ?? '–'} (${seasonLabel(c.season?.year)})`, c.formation, WINDOW_IT[c.window?.label] ?? c.window?.label].filter(Boolean).join(' · ')
    : 'La scrivania del Direttore Sportivo';
  const key = JSON.stringify([S.careers.map((x) => [x.id, x.club]), S.careerId, !!S.db, readOnly()]);
  if (key === S.barKey) return;
  S.barKey = key;
  const bar = $('#careerbar');
  const sel = S.careers.length > 1
    ? `<label for="career-select" class="note" style="color:#dbe4ff">Carriera</label><select id="career-select" style="width:auto">${S.careers.map((x) => `<option value="${esc(x.id)}"${x.id === S.careerId ? ' selected' : ''}>${esc(x.club || 'Senza nome')}${x.restoredAt ? ` (ripristino del ${fmtDate(x.restoredAt)})` : ''}</option>`).join('')}</select>`
    : '';
  bar.innerHTML = sel
    + (c ? `<button type="button" data-act="season-close"${dis()}>Chiudi la stagione</button><button type="button" data-act="career-edit"${dis()}>Impostazioni</button>` : '')
    + (S.db && S.careers.length ? `<button type="button" data-act="career-new"${dis()}>Nuova carriera</button>` : '');
}

function emptyHTML() {
  return `<div class="empty">
    <h2>Apri la carriera del gruppo</h2>
    <p>Indica club, categoria, stagione e budget. Poi inserisci la rosa: a mano o incollando una tabella. Da quel momento chi è invitato a questa pagina vede la stessa carriera, aggiornata in tempo reale.</p>
    ${readOnly() ? '<p class="note">Puoi solo leggere: per creare la carriera serve essere invitati come Collaboratore.</p>' : ''}
    <div class="row" style="justify-content:center"><button type="button" class="main" data-act="career-new"${dis()}>Crea la carriera</button><button type="button" data-act="backup-import"${dis()}>Ripristina da un backup</button></div>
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
    [money(w.budgetRemaining), `budget residuo (cartellini e ingaggi), su ${money(w.budgetStart)}`, w.budgetRemaining < 0 ? 'bad' : ''],
    [money(bill), `monte ingaggi a settimana (${money(bill * WEEKS())} all'anno)`, ''],
    [top ? money(top * g.wageCap.multipleOfHighestWage) : '–', top ? `tetto ingaggi: ${g.wageCap.multipleOfHighestWage}× il più alto (${money(top)})` : 'tetto ingaggi: serve almeno un ingaggio', ''],
    [String(act.length), 'giocatori in rosa', ''],
    [String(prof.young.count), `under 21 (indicazione: almeno ${prof.young.indicativeMin})`, prof.young.count < prof.young.indicativeMin ? 'warn' : ''],
    [String(prof.experienced.count), `over 28 (indicazione: almeno ${prof.experienced.indicativeMin})`, prof.experienced.count < prof.experienced.indicativeMin ? 'warn' : ''],
    [`${prof.loans}/${g.loansIn.maxInSquad}`, 'giocatori in prestito in rosa', prof.loans > g.loansIn.maxInSquad ? 'bad' : ''],
    [lim == null ? String(w.foreignersSigned ?? 0) : `${w.foreignersSigned ?? 0}/${lim}`, 'stranieri extra UK/Irlanda presi in questa finestra', lim != null && (w.foreignersSigned ?? 0) > lim ? 'bad' : ''],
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
      <p class="note" style="margin-top:8px">Il campo schiera il 5-3-2 con la formazione che massimizza il fit di ruolo (0-99, nel cerchio): ognuno in un solo ruolo. Ognuno gioca solo nei suoi ruoli (principale o secondari). Bordo arancione: ruolo secondario o un attributo indispensabile sotto soglia (tocca il cerchio per i dettagli). Tratteggiato: ruolo vuoto, nessuno in rosa lo ha tra i suoi ruoli con fit almeno ${FIT_MIN}.</p>
    </div>
    <div>
      <h2>La situazione del club</h2>
      <div class="figs">${figs.map(([b, s, k]) => `<div class="fig ${k}"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div>
      ${standingHTML(div)}
      <ul class="alerts">${alerts.length
        ? alerts.map((a) => `<li class="${a.severity}">${a.severity === 'error' ? 'Vincolo: ' : 'Indicazione: '}${esc(a.message.replace(/^Indicazione: /, ''))}</li>`).join('')
        : '<li class="clear">Nessun vincolo violato e nessuna indicazione disattesa.</li>'}</ul>
      <div class="bars" aria-label="Rosa per fascia d'età">${bands.map(([k, n]) => `<div class="bar"><span>${esc(k)}</span><i class="${k === 'under 21' ? 'young' : ''}" style="width:${(n / maxBand) * 100}%"></i><s>${n}</s></div>`).join('')}</div>
    </div>
  </div>`;
}

const seasonReports = () => S.reports.filter((r) => r.season == null || r.season === S.career?.season?.number);
const PHASE_LABEL = { mid: 'metà stagione', end: 'fine stagione', other: 'in corso' };

function standingHTML(div) {
  const rep = seasonReports()[0];
  const us = rep?.table?.find((r) => r.team === rep.ourTeam);
  if (!us) return '';
  const zone = zoneOf(R, div, us.pos);
  const cls = zone === 'retrocessione' ? 'bad' : zone === 'promozione diretta' || zone === 'playoff' ? 'good' : '';
  return `<p class="standing ${cls}"><b>${esc(us.pos)}°</b> ${esc(zone)} · ${esc(us.pts)} pt${us.played ? ` dopo ${esc(us.played)} giornate` : ''} · GF ${esc(us.gf ?? '–')} GS ${esc(us.ga ?? '–')}<span class="note"> · classifica di ${esc(PHASE_LABEL[rep.phase] ?? '')}, ${fmtDate(rep.at)}</span></p>`;
}

function pitchSVG(players) {
  const xi = bestEleven(players);
  const stripes = Array.from({ length: 10 }, (_, i) => (i % 2 ? `<rect x="0" y="${i * 10.5}" width="68" height="10.5" fill="var(--pitch2)"/>` : '')).join('');
  const L = 'fill="none" stroke="#ffffffb0" stroke-width=".35"';
  const marks = `<rect x="1" y="1" width="66" height="103" ${L}/><line x1="1" y1="52.5" x2="67" y2="52.5" ${L}/><circle cx="34" cy="52.5" r="9.15" ${L}/>
    <rect x="13.84" y="1" width="40.32" height="16.5" ${L}/><rect x="24.84" y="1" width="18.32" height="5.5" ${L}/>
    <rect x="13.84" y="87.5" width="40.32" height="16.5" ${L}/><rect x="24.84" y="98.5" width="18.32" height="5.5" ${L}/>`;
  const dots = xi.map(({ slot, p, fit }) => {
    const [x, y] = PITCH[slot.id];
    const role = slot.id.replace('-S', ' sx').replace('-C', ' c').replace('-D', ' dx');
    if (!p) {
      return `<g><circle cx="${x}" cy="${y}" r="3.9" fill="#ffffff22" stroke="#fff" stroke-width=".4" stroke-dasharray="1.2 .9"/><text x="${x}" y="${y + 1}" font-size="2.3" text-anchor="middle" fill="#fff" font-weight="700">${esc(role)}</text><text x="${x}" y="${y + 7.6}" font-size="2.7" text-anchor="middle" fill="#fff">vuoto</text></g>`;
    }
    const surname = String(p.name ?? '').trim().split(/\s+/).pop().slice(0, 13);
    // Orange ring: an indispensable attribute under its floor, or a role he does not play naturally.
    const warn = fit.weak?.length || !fit.natural;
    const tip = `${slot.label}: ${p.name}, fit ${fit.score ?? '–'} (OVR ${p.ovr ?? '–'})${fit.natural ? '' : ', ruolo secondario'}${fit.weak?.length ? `, sotto soglia: ${fit.weak.map((w) => `${w.attr} ${w.value}/${w.min}`).join(', ')}` : ''}`;
    return `<g><title>${esc(tip)}</title><circle cx="${x}" cy="${y}" r="3.9" fill="#fff"${warn ? ' stroke="#f59e0b" stroke-width=".9"' : ''}/><text x="${x}" y="${y + 1.1}" font-size="3.1" text-anchor="middle" fill="#11151c" font-weight="700">${esc(fit.score ?? p.ovr ?? '–')}</text><text x="${x}" y="${y + 7.6}" font-size="2.9" text-anchor="middle" fill="#fff" font-weight="600">${esc(surname)}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 68 105" role="img" aria-label="Formazione 5-3-2 con i giocatori in rosa"><rect width="68" height="105" fill="var(--pitch)"/>${stripes}${marks}${dots}</svg>`;
}

// The squad table's order: a column and a direction, kept between visits on this device.
const SQUAD_SORT = {
  role: { label: 'Ruolo', dir: 1, cmp: byRole },
  name: { label: 'Giocatore', dir: 1, cmp: (a, b) => surnameKey(a).localeCompare(surnameKey(b), 'it') },
  age: { label: 'Età', dir: 1, cmp: (a, b) => (a.age ?? 99) - (b.age ?? 99) },
  ovr: { label: 'OVR', dir: -1, cmp: (a, b) => (a.ovr ?? 0) - (b.ovr ?? 0) },
  pot: { label: 'Potenziale', dir: -1, cmp: (a, b) => (a.potential ?? 0) - (b.potential ?? 0) },
  fit: { label: 'Fit', dir: -1, cmp: (a, b) => (bestSlot(a).score ?? -1) - (bestSlot(b).score ?? -1) },
  value: { label: 'Valore', dir: -1, cmp: (a, b) => (a.value ?? 0) - (b.value ?? 0) },
  wage: { label: 'Ingaggio', dir: -1, cmp: (a, b) => (a.wage ?? 0) - (b.wage ?? 0) },
  contract: { label: 'Contratto', dir: 1, cmp: (a, b) => (a.contractUntil ?? 9999) - (b.contractUntil ?? 9999) },
};
const surnameKey = (p) => String(p.name ?? '').trim().split(/\s+/).pop().toLowerCase();

function squadSort() {
  if (!S.squadSort) {
    try { S.squadSort = JSON.parse(localStorage.getItem('dof.squadSort')) ?? null; } catch { /* storage unavailable */ }
    if (!SQUAD_SORT[S.squadSort?.key]) S.squadSort = { key: 'role', dir: 1 };
  }
  return S.squadSort;
}

function setSquadSort(key, dir) {
  const cur = squadSort();
  S.squadSort = { key, dir: dir ?? (cur.key === key ? -cur.dir : SQUAD_SORT[key].dir) };
  try { localStorage.setItem('dof.squadSort', JSON.stringify(S.squadSort)); } catch { /* storage unavailable */ }
  render();
}

function sortHead(key, label = SQUAD_SORT[key].label) {
  const st = squadSort();
  const on = st.key === key;
  return `<th aria-sort="${on ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sort${on ? ' on' : ''}" data-act="sort" data-key="${key}">${esc(label)}<span aria-hidden="true">${on ? (st.dir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`;
}

function squadHTML() {
  const st = squadSort();
  const sorter = SQUAD_SORT[st.key];
  const act = active().sort((a, b) => sorter.cmp(a, b) * st.dir || byRole(a, b));
  const out = S.players.filter((p) => p.status === 'out' || p.status === 'loanedOut');
  const rows = act.map((p) => {
    const why = lastShort(p);
    return `<tr data-act="player" data-id="${esc(p.id)}" tabindex="0">
      <td><b>${esc(p.name)}</b>${p.loan ? '<span class="tag">prestito</span>' : ''}${R.isForeign(p) ? '<span class="tag">extra UK/IRL</span>' : ''}</td>
      <td><span class="pos">${esc(p.position)}</span></td>
      <td class="num">${esc(p.age)}</td>
      <td class="num">${esc(p.ovr ?? '–')}${p.potential ? ` / ${esc(p.potential)}` : ''}</td>
      <td class="num">${fitCell(p)}</td>
      <td class="num">${p.value != null ? money(p.value) : '–'}</td>
      <td class="num">${money(p.wage)}</td>
      <td class="num">${esc(p.contractUntil ?? (p.loan ? 'prestito' : '–'))}</td>
      <td><span class="why${why ? '' : ' none'}">${why ? esc(why) : 'già in rosa, senza motivazione'}</span></td>
    </tr>`;
  }).join('');
  const outRows = out.map((p) => {
    const ex = p.exit ?? {};
    return `<li><time>${ex.at ? fmtDate(ex.at) : ''}</time><div><b><button type="button" class="quiet" data-act="player" data-id="${esc(p.id)}" style="padding:0;min-height:0">${esc(p.name)}</button></b><p>${esc(KIND[ex.kind] ?? 'Uscito')}${ex.fee ? ` · ${money(ex.fee)}` : ''}${ex.club ? ` · ${esc(ex.club)}` : ''} — ${esc(lastShort(p))}</p></div></li>`;
  }).join('');
  return `<section class="sq" style="margin-top:clamp(28px,4vw,48px);padding-top:clamp(20px,3vw,32px)">
    <div class="row" style="justify-content:space-between;margin-bottom:8px">
      <h2 style="margin:0">Rosa</h2>
      <div class="row">
        <button type="button" class="main" data-act="signing"${dis()}>Nuovo acquisto</button>
        <button type="button" data-act="add-squad"${dis()}>Giocatore già in rosa</button>
        <button type="button" data-act="paste"${dis()}>Importa CSV</button>
      </div>
    </div>
    ${act.length
      ? `<label class="sort-mobile">Ordina per<select id="squad-sort">${Object.entries(SQUAD_SORT).map(([k, x]) => `<option value="${k}"${st.key === k ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
        <div class="scroll"><table class="stack"><thead><tr>${sortHead('name')}${sortHead('role')}${sortHead('age')}${sortHead('ovr', 'OVR / POT')}${sortHead('fit')}${sortHead('value')}${sortHead('wage')}${sortHead('contract')}<th>Motivazione</th></tr></thead><tbody>${rows}</tbody></table></div>
         <p class="note" style="margin-top:8px">Tocca un giocatore per vederne la scheda, correggerla o prendere una decisione: rinnovo, cessione, svincolo, prestito.</p>`
      : `<div class="empty"><h3>La rosa è vuota</h3><p>Inserisci i giocatori che hai oggi: "Importa CSV" accetta un file CSV o righe copiate da un foglio, anche con gli attributi. Il CSV si può far preparare a ChatGPT dalle schermate di FC: nella finestra di import trovi le istruzioni da copiare. Gli acquisti fatti da qui in poi passano da "Nuovo acquisto", con i controlli e la motivazione.</p></div>`}
    ${out.length ? `<details><summary>Usciti e in prestito altrove (${out.length})</summary><ul class="log">${outRows}</ul></details>` : ''}
  </section>`;
}

function historyHTML() {
  if (!S.events.length) return '';
  return `<section class="sq" style="margin-top:clamp(28px,4vw,48px);padding-top:clamp(20px,3vw,32px)">
    <h2>Decisioni</h2>
    <ul class="log">${S.events.map((e) => `<li${e.undone ? ' style="opacity:.55"' : ''}><time>${fmtDate(e.at)}</time><div><b${e.undone ? ' style="text-decoration:line-through"' : ''}>${esc(KIND[e.kind] ?? e.kind)}: ${esc(e.playerName ?? '')}</b><p>${esc(e.short ?? '')}${e.by ? ` · <span data-uid="${esc(e.by)}">un membro</span>` : ''}${e.undone ? ` · annullata${e.undoneBy === S.uid ? ' da te' : e.undoneBy ? ` da <span data-uid="${esc(e.undoneBy)}">un membro</span>` : ''}` : ''}</p>
      ${canUndo(e) ? `<button type="button" class="quiet" data-act="undo" data-id="${esc(e.id)}" style="padding:2px 10px;min-height:0"${dis()}>Annulla</button>` : ''}</div></li>`).join('')}</ul>
    <p class="note">Si può annullare l'ultima decisione su ogni giocatore, finché la finestra è aperta: rosa e budget tornano com'erano.</p>
  </section>`;
}

// ---------- undo: the last decision on a player, while its window is open ----------

function inThisWindow(e) {
  const c = S.career;
  const w = c?.window ?? {};
  if (w.openedAt) return e.at >= w.openedAt;
  return (WINDOW_IT[e.window] ?? e.window) === (WINDOW_IT[w.label] ?? w.label) && e.season === c?.season?.number;
}

function canUndo(e) {
  if (e.undone || !e.undo || !e.playerId || !inThisWindow(e)) return false;
  // Only the latest decision on that player: an older one would undo on top of a newer one.
  return !S.events.some((x) => x !== e && !x.undone && x.playerId === e.playerId && x.at > e.at);
}

async function undoEvent(e) {
  if (!canUndo(e) || readOnly()) return false;
  const c = S.career;
  const base = `careers/${S.careerId}`;
  return run(async () => {
    if (e.type === 'signing') {
      await S.db.doc(`${base}/players/${e.playerId}`).delete();
      // The profile goes back to the market, and its search reopens with the profiles it dropped.
      const cand = S.candidates.find((x) => x.status === 'signed' && norm(x.name) === norm(e.playerName));
      if (cand) {
        await S.db.doc(`${base}/candidates/${cand.id}`).update({ status: 'watch', closedAt: null });
        const sr = cand.search?.id && S.searches.find((x) => x.id === cand.search.id && x.status === 'closed' && x.signed === cand.name);
        if (sr) {
          for (const id of sr.dropped ?? []) await S.db.doc(`${base}/candidates/${id}`).update({ status: 'watch', closedAt: null });
          await S.db.doc(`${base}/searches/${sr.id}`).update({ status: 'open', signed: null, dropped: [], closedAt: null });
        }
      }
    } else {
      const b = e.undo.before;
      await S.db.doc(`${base}/players/${e.playerId}`).update({ status: b.status, exit: b.exit ?? null, wage: b.wage, contractUntil: b.contractUntil, rationales: b.rationales ?? [] });
    }
    await S.db.doc(base).update({
      window: {
        budgetRemaining: (c.window?.budgetRemaining ?? 0) + (e.cost ?? 0),
        foreignersSigned: Math.max(0, (c.window?.foreignersSigned ?? 0) - (e.undo.foreign ? 1 : 0)),
      },
      season: { marqueeUsed: Math.max(0, (c.season?.marqueeUsed ?? 0) - (e.undo.marquee ? 1 : 0)) },
    });
    await S.db.doc(`${base}/events/${e.id}`).update({ undone: true, undoneBy: S.uid, undoneAt: Date.now() });
  }, `Annullata: ${(KIND[e.kind] ?? e.kind).toLowerCase()} di ${e.playerName}.`);
}

async function fillNames() {
  const spans = $$('[data-uid]');
  if (!spans.length || !S.user?.profiles) return;
  const ids = [...new Set(spans.map((s) => s.dataset.uid))];
  let ps = {};
  try { ps = (await S.user.profiles(ids)) ?? {}; } catch { return; }
  for (const s of spans) {
    const id = s.dataset.uid;
    s.textContent = id === S.uid ? 'tu' : (ps[id]?.name || 'un membro');
  }
}

// ---------- dialog ----------

const dlg = $('#dlg');

function openDialog(html, submit, input) {
  document.body.append($('#toast')); // out of the dialog before its content is replaced
  dlg.innerHTML = `<form id="f" novalidate>${html}</form>`;
  delete dlg.dataset.player;
  delete dlg.dataset.proposal;
  onSubmit = submit;
  onInput = input ?? null;
  warnRules = [];
  dlg.showModal();
  onInput?.($('#f'));
  $('#f input:not([type=checkbox]), #f select')?.focus();
}

function closeDialog() { dlg.close(); onSubmit = null; onInput = null; }

const head = (title, sub) => `<div class="head"><div><h2 id="dlg-title" style="margin:0">${esc(title)}</h2>${sub ? `<p class="note" style="margin:4px 0 0">${esc(sub)}</p>` : ''}</div><button type="button" class="quiet" data-act="close">Chiudi</button></div>`;
const field = (id, label, value = '', attrs = '') => `<label for="${id}">${label}<input id="${id}" value="${esc(value ?? '')}" ${attrs}></label>`;
const select = (id, label, options, value) => `<label for="${id}">${label}<select id="${id}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const val = (id) => $(`#${id}`)?.value.trim() ?? '';
const check = (id, label, on = false) => `<label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="${id}" style="width:22px;min-height:22px"${on ? ' checked' : ''}> ${label}</label>`;

// ---------- career form ----------

function careerForm(c) {
  const isNew = !c;
  const d = c ?? { club: '', division: 'league-one', formation: '5-3-2 contenimento', season: { number: 1, year: new Date().getFullYear() }, window: { label: 'Mercato estivo' } };
  const divs = R.rulebook.divisionOrder.map((id) => [id, divName(id)]);
  openDialog(`${head(isNew ? 'Nuova carriera' : 'Impostazioni della carriera', isNew ? 'Chi è invitato a questa pagina vedrà la stessa carriera.' : '')}
    <div class="grid">
      ${field('c-club', 'Club', d.club, 'required autocomplete="off"')}
      ${select('c-div', 'Categoria', divs, d.division)}
      ${field('c-num', 'Stagione n.', d.season?.number, 'type="number" min="1" inputmode="numeric"')}
      ${field('c-year', 'Anno di inizio stagione', d.season?.year, 'type="number" min="2000" max="2100" inputmode="numeric"')}
      ${field('c-form', 'Modulo', d.formation)}
      ${select('c-win', 'Finestra di mercato', [['Mercato estivo', 'Mercato estivo'], ['Mercato invernale', 'Mercato invernale']], WINDOW_IT[d.window?.label] ?? d.window?.label)}
    </div>
    <div class="grid">
      ${field('c-budget', 'Budget della finestra, cartellini e ingaggi (€)', d.window?.budgetStart, 'type="number" min="0" inputmode="numeric" required')}
      ${isNew ? '' : field('c-left', 'Budget residuo (€)', d.window?.budgetRemaining, 'type="number" inputmode="numeric"')}
      ${field('c-slots', 'Slot preparatori', d.coachSlots, 'type="number" min="0" inputmode="numeric"')}
      ${isNew ? '' : field('c-foreign', 'Stranieri presi in questa finestra', d.window?.foreignersSigned ?? 0, 'type="number" min="0" inputmode="numeric"')}
      ${isNew ? '' : field('c-marquee', 'Colpi stagionali usati', d.season?.marqueeUsed ?? 0, 'type="number" min="0" inputmode="numeric"')}
    </div>
    <div class="foot">${isNew ? `<button type="button" class="quiet" data-act="backup-import"${dis()}>Ripristina da un backup</button>` : '<button type="button" class="quiet" data-act="backup-export">Scarica un backup</button>'}<button type="submit" class="main"${dis()}>${isNew ? 'Crea la carriera' : 'Salva'}</button></div>`,
  async () => {
    if (!val('c-club') || num(val('c-budget')) == null) { toast('Servono almeno il nome del club e il budget trasferimenti.'); return; }
    const data = {
      club: val('c-club'), division: val('c-div'), formation: val('c-form'),
      wageBudget: null, coachSlots: num(val('c-slots')),
    };
    if (isNew) {
      const budget = num(val('c-budget'));
      Object.assign(data, {
        season: { number: num(val('c-num')) ?? 1, year: num(val('c-year')), marqueeUsed: 0 },
        window: { label: val('c-win'), budgetStart: budget, budgetRemaining: budget, foreignersSigned: 0 },
        createdBy: S.uid, createdAt: Date.now(),
      });
      let id = null;
      const ok = await run(async () => { id = (await S.db.collection('careers').add(clean(data))).id; }, 'Carriera creata.');
      if (ok) { closeDialog(); selectCareer(id); render(); }
    } else {
      Object.assign(data, {
        season: { number: num(val('c-num')), year: num(val('c-year')), marqueeUsed: num(val('c-marquee')) ?? 0 },
        window: { label: val('c-win'), budgetStart: num(val('c-budget')), budgetRemaining: num(val('c-left')), foreignersSigned: num(val('c-foreign')) ?? 0 },
      });
      if (await run(() => S.db.doc(`careers/${S.careerId}`).update(clean(data)), 'Impostazioni salvate.')) closeDialog();
    }
  });
}

// ---------- player form ----------

const attrLine = (name = '', v = '') => `<div class="line attr"><input list="attr-list" aria-label="Attributo" data-k="name" value="${esc(name)}" placeholder="es. Passaggio corto"><input type="number" min="1" max="99" inputmode="numeric" aria-label="Valore" data-k="val" value="${esc(v)}"><button type="button" class="quiet" data-act="del-line" aria-label="Rimuovi">✕</button></div>`;
const reasonLine = (r = {}) => `<div class="line"><select aria-label="Tipo di ragione" data-k="type">${REASONS.map(([v, l]) => `<option value="${v}"${r.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select><input aria-label="Ragione" data-k="text" value="${esc(r.text ?? '')}" placeholder="es. passaggio corto 78: può fare il regista difensivo"><button type="button" class="quiet" data-act="del-line" aria-label="Rimuovi">✕</button></div>`;
const ruleOptions = (sel = '') => `<option value="">nessuna regola</option>${warnRules.map((r) => `<option value="${esc(r.rule)}"${r.rule === sel ? ' selected' : ''}>${esc(r.label)}</option>`).join('')}`;
const againstLine = (a = {}) => `<div class="line"><select aria-label="Indicazione a cui risponde" data-k="rule">${ruleOptions(a.rule)}</select><input aria-label="Nonostante" data-k="text" value="${esc(a.text ?? '')}" placeholder="es. ha 31 anni, ma serve esperienza in difesa"><button type="button" class="quiet" data-act="del-line" aria-label="Rimuovi">✕</button></div>`;

function rationaleHTML() {
  return `<fieldset><legend>Motivazione: perché questo giocatore</legend>
    <p class="note" style="margin:0">Le ragioni concrete, legate ai suoi numeri: prezzo, ingaggio, fit col ruolo con gli attributi che lo dimostrano.</p>
    <div class="lines" id="reasons">${reasonLine()}</div>
    <div><button type="button" class="quiet" data-act="add-reason">+ Aggiungi ragione</button></div>
    <h3 style="margin:6px 0 0">Nonostante</h3>
    <p class="note" style="margin:0">Cosa si accetta lo stesso. Ogni indicazione disattesa va motivata qui, scegliendo la regola a cui risponde.</p>
    <div class="lines" id="against"></div>
    <div><button type="button" class="quiet" data-act="add-against">+ Aggiungi</button></div>
    <label for="short">Forma breve, riportata in ogni decisione futura<input id="short" maxlength="150" autocomplete="off"></label>
    <div class="row"><button type="button" class="quiet" data-act="compose-short">Componi dalle ragioni</button><span class="note" id="short-n">0/150</span></div>
  </fieldset>`;
}

function readRationale() {
  const reasons = $$('#reasons .line').map((l) => ({ type: $('[data-k=type]', l).value, text: $('[data-k=text]', l).value.trim() })).filter((r) => r.text);
  const against = $$('#against .line').map((l) => ({ rule: $('[data-k=rule]', l).value || undefined, text: $('[data-k=text]', l).value.trim() })).filter((a) => a.text);
  return { reasons, against, short: val('short') };
}

function composeShort(name) {
  const r = readRationale();
  let s = `${name ? name + ': ' : ''}${r.reasons.map((x) => x.text).join(', ')}${r.against.length ? ', nonostante ' + r.against.map((x) => x.text).join(', ') : ''}`;
  if (s.length > 150) s = s.slice(0, 149) + '…';
  $('#short').value = s;
  $('#short-n').textContent = `${s.length}/150`;
}

function historyBlock(p) {
  if (!p.rationales?.length) return '';
  return `<div class="hist"><h3>Motivazioni</h3>${p.rationales.map((r) => `<p><b>${esc(KIND[r.kind] ?? r.kind)}${r.at ? ` · ${fmtDate(r.at)}` : ''}</b> — ${esc(r.short)}</p>${r.reasons?.length ? `<p class="note">Perché: ${r.reasons.map((x) => esc(x.text)).join('; ')}</p>` : ''}${r.against?.length ? `<p class="note">Nonostante: ${r.against.map((x) => esc(x.text)).join('; ')}</p>` : ''}`).join('')}</div>`;
}

function showChecks(res, extra = []) {
  const vs = [...res.violations, ...extra];
  warnRules = vs.filter((v) => v.severity === 'warning').map((v) => ({ rule: v.rule, label: v.message.replace(/^Indicazione: /, '').slice(0, 70) }));
  $('#checks').innerHTML = vs.length
    ? vs.map((v) => `<li class="${v.severity}">${v.severity === 'error' ? 'Vincolo, blocca: ' : 'Indicazione, va motivata: '}${esc(v.message.replace(/^Indicazione: /, ''))}</li>`).join('')
    : '<li class="clear">Tutti i controlli sono rispettati.</li>';
  for (const s of $$('#against [data-k=rule]')) {
    if (document.activeElement === s) continue;
    const cur = s.value;
    s.innerHTML = ruleOptions(cur);
  }
}

function playerFields(p = {}, mode) {
  const divs = [['', '–'], ...R.rulebook.divisionOrder.map((id) => [id, divName(id)]), ['other', 'Altro campionato']];
  return `<div class="grid">
      ${field('p-name', 'Nome', p.name, 'required autocomplete="off"')}
      ${select('p-pos', 'Ruolo', POSITIONS.map((x) => [x, x]), p.position ?? 'DC')}
      ${field('p-alt', 'Ruoli alternativi', p.altPositions, 'placeholder="es. TS, CDC"')}
      ${field('p-age', 'Età', p.age, 'type="number" min="14" max="45" inputmode="numeric" required')}
      ${field('p-nat', 'Nazionalità (codice)', p.nationality ?? 'ENG', 'list="nat-list" autocomplete="off"')}
      ${field('p-ovr', 'OVR', p.ovr, 'type="number" min="1" max="99" inputmode="numeric"')}
      ${field('p-pot', 'Potenziale', p.potential, 'type="number" min="1" max="99" inputmode="numeric"')}
      ${field('p-h', 'Altezza (cm)', p.height, 'type="number" min="150" max="215" inputmode="numeric"')}
      ${select('p-foot', 'Piede', [['Destro', 'Destro'], ['Sinistro', 'Sinistro']], p.foot ?? 'Destro')}
      ${field('p-wage', 'Ingaggio a settimana (€)', p.wage, 'type="number" min="0" inputmode="numeric"')}
      ${field('p-value', 'Valore di mercato (€)', p.value, 'type="number" min="0" inputmode="numeric"')}
      ${mode === 'signing' ? '' : field('p-until', 'Contratto fino al', p.contractUntil, 'type="number" min="2000" max="2100" inputmode="numeric"')}
    </div>
    <label for="p-ps">PlayStyles<input id="p-ps" value="${esc((p.playStyles ?? []).join(', '))}" placeholder="separati da virgole, PlayStyle+ con il + finale (es. Rapido+, Contrasto)" autocomplete="off"></label>
    <datalist id="nat-list">${NATIONS.map((n) => `<option value="${n}">`).join('')}</datalist>
    <fieldset><legend>Prestito</legend>
      <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="p-loan" style="width:22px;min-height:22px"${p.loan ? ' checked' : ''}> In prestito da un altro club</label>
      <div class="grid">${field('p-lclub', 'Club proprietario', p.loan?.parentClub)}${select('p-ldiv', 'Campionato del club', divs, p.loan?.parentDivision ?? '')}</div>
    </fieldset>
    <fieldset><legend>Attributi chiave del ruolo</legend>
      <p class="note" style="margin:0">Sono i numeri su cui si basa il fit: le motivazioni li citano.</p>
      <div class="lines" id="attrs">${Object.entries(p.attributes ?? {}).map(([k, v]) => attrLine(k, v)).join('')}</div>
      <div class="row"><button type="button" class="quiet" data-act="suggest-attrs">Suggerisci per il ruolo</button><button type="button" class="quiet" data-act="add-attr">+ Aggiungi attributo</button></div>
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
    contractUntil: $('#p-until') ? num(val('p-until')) : undefined, loan, attributes, playStyles: parsePlayStyles(val('p-ps')),
  };
}

function squadForm(p) {
  const isNew = !p;
  openDialog(`${head(isNew ? 'Giocatore già in rosa' : p.name, isNew ? 'Per i giocatori che hai già: senza controlli di mercato e senza motivazione.' : 'Scheda del giocatore')}
    ${p && !Object.keys(p.attributes ?? {}).length ? '<p class="down" style="margin:0">Mancano gli attributi: senza quelli non c\'è fit e il campo non lo considera. Compilali dalle foto qui sotto.</p>' : ''}
    ${photoBlock('Compila dalle foto', 'Le schermate del giocatore (scheda e attributi): Claude compila i campi qui sotto, poi salvi.')}
    ${playerFields(p ?? {}, 'squad')}
    ${p ? historyBlock(p) : ''}
    <div class="foot">
      <div class="row">${p ? `<button type="button" data-act="decide" data-id="${esc(p.id)}"${dis()}>${p.status === 'loanedOut' ? 'Rientro dal prestito' : 'Decisione: rinnovo, cessione…'}</button><button type="button" class="danger" data-act="delete" data-id="${esc(p.id)}"${dis()}>Elimina</button>` : ''}</div>
      <button type="submit" class="main"${dis()}>Salva</button>
    </div>`,
  async () => {
    const d = readPlayer();
    if (!d.name || d.age == null) { toast('Servono almeno nome ed età.'); return; }
    if (isNew) {
      const ok = await run(() => S.db.collection(`careers/${S.careerId}/players`).add(clean({ ...d, status: 'active', addedAs: 'squad', createdAt: Date.now(), by: S.uid })), `${d.name} aggiunto alla rosa.`);
      if (ok) closeDialog();
    } else {
      const ok = await run(() => S.db.doc(`careers/${S.careerId}/players/${p.id}`).update(clean({ ...d, loan: d.loan, updatedAt: Date.now() })), 'Scheda salvata.');
      if (ok) closeDialog();
    }
  });
  wirePhotoReader(SIGNING_PHOTOS(), 1, fillPlayerFromCSV);
}

// ---------- verdicts: the same checks for forms, the DoF's proposals and their confirmation ----------

// Errors block; every warning needs a "despite" with its rule; at least one reason is required.
function verdict(violations, rat) {
  const errors = violations.filter((v) => v.severity === 'error');
  return {
    ok: !errors.length && rat.reasons.length > 0 && !R.missingJustifications({ violations }, rat).length,
    errors,
    warnings: violations.filter((v) => v.severity === 'warning'),
    missing: R.missingJustifications({ violations }, rat),
    noReasons: !rat.reasons.length,
  };
}

function verdictText(v, question) {
  if (v.errors.length) return `Ci sono vincoli violati: ${v.errors.map((e) => e.message).join(' ')}`;
  if (v.noReasons) return `Scrivi almeno una ragione: ${question}`;
  if (v.missing.length) return `Manca il "nonostante" per: ${v.missing.map((m) => m.message.replace(/^Indicazione: /, '')).join(' ')}`;
  return '';
}

const setVal = (id, v) => { const e = $(`#${id}`); if (e && v != null) e.value = v; };

// Fills the rationale block of an open form (a proposal being edited). Warnings must be computed first,
// so that the "despite" lines can select the guideline they answer.
function fillRationale(rat) {
  if (!rat) return;
  $('#reasons').innerHTML = rat.reasons?.length ? rat.reasons.map(reasonLine).join('') : reasonLine();
  onInput?.($('#f'));
  $('#against').innerHTML = (rat.against ?? []).map(againstLine).join('');
  setVal('short', rat.short ?? '');
  $('#short-n').textContent = `${val('short').length}/150`;
  onInput?.($('#f'));
}

// ---------- signing ----------

function signingForm(prefill = null, proposalId = null) {
  const c = S.career;
  openDialog(`${head(prefill?.title ?? (prefill ? `Proposta del DS: ${prefill.playerName}` : 'Nuovo acquisto'), `${WINDOW_IT[c.window?.label] ?? c.window?.label ?? 'Finestra'} · budget residuo ${money(c.window?.budgetRemaining)}`)}
    <fieldset><legend>Operazione</legend>
      <div class="grid">
        ${select('o-kind', 'Tipo', [['transfer', 'Acquisto'], ['free', 'Svincolato'], ['loanIn', 'Prestito in entrata'], ['promotion', "Promozione dall'Academy"]], prefill?.op.kind ?? 'transfer')}
        ${field('o-fee', 'Costo del cartellino (€)', prefill?.op.fee ?? '', 'type="number" min="0" inputmode="numeric"')}
        ${field('o-years', 'Anni di contratto', prefill?.op.years ?? '', 'type="number" min="1" max="5" inputmode="numeric"')}
      </div>
      ${check('o-marquee', "Colpo stagionale: ingaggio oltre il tetto, con l'ok esplicito del DS", !!prefill?.op.marquee)}
    </fieldset>
    ${photoBlock('Compila dalle foto', 'Le schermate del giocatore (scheda e attributi, della rosa o del mercato): Claude compila i campi qui sotto.')}
    ${playerFields(prefill?.player ?? {}, 'signing')}
    <fieldset><legend>Controlli</legend><p class="note" id="cost" style="margin:0"></p><ul class="checks" id="checks"></ul></fieldset>
    ${rationaleHTML()}
    <div class="foot"><span class="note">Gli acquisti con un vincolo violato non si registrano.</span><button type="submit" class="main"${dis()}>Registra l'acquisto</button></div>`,
  saveSigning, () => {
    const op = readOp();
    const wage = num(val('p-wage')) ?? 0;
    $('#cost').textContent = `${costLine(R.operationCost({ fee: op.fee, wage }))}: cartellino ${money(op.fee)} + un anno di ingaggio ${money(wage * WEEKS())} (${money(wage)} × ${WEEKS()}).`;
    showChecks(...signingCheck());
  });
  if (proposalId) dlg.dataset.proposal = proposalId;
  if (prefill) fillRationale(prefill.rationale);
  wirePhotoReader(SIGNING_PHOTOS(), 1, fillPlayerFromCSV);
}

const SIGNING_PHOTOS = () => `Dalle immagini che ti mando (foto o screenshot di EA SPORTS FC 26) estrai i dati di UN SOLO giocatore e restituiscimi SOLO un CSV di due righe (intestazione e una sola riga per il giocatore, con i dati di tutte le foto insieme), senza altro testo, con separatore punto e virgola e questa intestazione, seguita dalle colonne degli attributi:
Nome;Ruolo;Ruoli alternativi;Età;OVR;Potenziale;Nazionalità;Altezza;Piede;PlayStyles;Tot Vel;Tot Tir;Tot Pas;Tot Dri;Tot Dif;Tot Fis
Regole:
${PHOTO_COMMON}
Le schermate possono essere quelle della rosa o quelle del mercato.
${SQUAD_SCREENS}
${MARKET_SCREENS}`;

// Fills the signing form from what the photos say; the fields the photos do not show stay as they are.
function fillPlayerFromCSV(csv) {
  const rows = parseTable(csv);
  if (!rows.length) return 'Nelle foto non ho trovato un giocatore: prova con la scheda Attributi.';
  // The photos are of one player: rows the names did not join (one per screen) are the same player.
  const p = rows.reduce((acc, r) => ({ ...r, ...dropBlank(acc), attributes: { ...r.attributes, ...acc.attributes }, faces: acc.faces ?? r.faces, stats: acc.stats ?? r.stats }), { attributes: {} });
  if (rows.length > 1) p.name = rows.map((r) => r.name).filter(Boolean).sort((x, y) => y.length - x.length)[0] ?? p.name;
  const set = (id, v) => { if (v != null && v !== '' && $(`#${id}`)) $(`#${id}`).value = v; };
  set('p-name', p.name); set('p-alt', p.altPositions); set('p-age', p.age); set('p-nat', p.nationality);
  set('p-ovr', p.ovr); set('p-pot', p.potential); set('p-h', p.height); set('p-foot', p.foot);
  if (POSITIONS.includes(p.position)) set('p-pos', p.position);
  if (p.playStyles?.length) set('p-ps', p.playStyles.join(', '));
  if (Object.keys(p.attributes ?? {}).length) {
    const had = Object.fromEntries($$('#attrs .line').map((l) => [$('[data-k=name]', l).value.trim(), num($('[data-k=val]', l).value)]));
    $('#attrs').innerHTML = Object.entries({ ...had, ...p.attributes }).filter(([k, v]) => k && v != null).map(([k, v]) => attrLine(k, v)).join('');
  }
  onInput?.($('#f'));
  if (!Object.keys(p.attributes ?? {}).length) return `Compilato: ${p.name}, ma senza attributi: senza quelli non c'è fit. Aggiungi la foto con gli attributi (Piani di crescita, oppure Tecnica, Fisico e Mentale) e rileggi.`;
  const chk = readingCheck(p);
  const tail = $('#o-kind') ? 'Costo, ingaggio e anni li metti tu.' : 'Controlla e salva.';
  return chk.warn ? `Compilato: ${p.name}. Da ricontrollare: ${chk.html.replace(/<[^>]+>/g, '')}.` : `Compilato: ${p.name}, ${Object.keys(p.attributes).length} attributi. ${tail}`;
}

const dropBlank = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) && !(Array.isArray(v) && !v.length)));

function readOp() {
  return { kind: val('o-kind'), fee: num(val('o-fee')) ?? 0, years: num(val('o-years')), marquee: $('#o-marquee').checked };
}

// A loan signing always carries a loan, even if the parent club is not known yet.
const withLoan = (p, op) => (op.kind === 'loanIn' && !p.loan ? { ...p, loan: { parentClub: '' } } : p);

function signingChecks(p, op) {
  p = withLoan(p, op);
  const res = R.validateSigning(clubState(), { player: { ...p, age: p.age ?? 0 }, fee: op.fee, wage: p.wage ?? 0, years: p.loan ? null : op.years, marquee: op.marquee });
  const extra = [];
  if (op.kind === 'promotion' && p.age != null) extra.push(...R.validatePromotion({ age: p.age }).violations);
  if (!p.loan && op.years == null) extra.push({ rule: 'contract.missing', severity: 'error', message: 'Indica gli anni di contratto.' });
  if (p.wage == null) extra.push({ rule: 'wage.missing', severity: 'error', message: "Indica l'ingaggio settimanale: senza, il costo sul budget non torna." });
  return [res, extra];
}

function signingCheck() {
  if (val('o-kind') === 'loanIn' && !$('#p-loan').checked) $('#p-loan').checked = true;
  return signingChecks(readPlayer(), readOp());
}

async function saveSigning() {
  const p = readPlayer();
  const op = readOp();
  if (!p.name || p.age == null) { toast('Servono almeno nome ed età.'); return; }
  if (!val('short')) composeShort(p.name);
  const rat = readRationale();
  const [res, extra] = signingChecks(p, op);
  const v = verdict([...res.violations, ...extra], rat);
  if (!v.ok) {
    toast(verdictText(v, 'perché questo giocatore?'));
    if (!v.errors.length && v.noReasons) $('#reasons [data-k=text]')?.focus();
    return;
  }
  const proposalId = dlg.dataset.proposal;
  if (await commitSigning(p, op, rat)) {
    await closeProposal(proposalId, 'registered');
    closeDialog();
  }
}

async function commitSigning(p, op, rat) {
  const c = S.career;
  p = withLoan(p, op);
  const top = R.highestWage(active());
  const usedMarquee = op.marquee && top > 0 && (p.wage ?? 0) > top * R.rulebook.general.wageCap.multipleOfHighestWage;
  const foreign = op.kind !== 'promotion' && R.isForeign(p);
  const cost = R.operationCost({ fee: op.fee, wage: p.wage ?? 0 });
  const now = Date.now();
  const doc = {
    ...p, status: 'active', addedAs: 'signing',
    contractUntil: p.loan ? null : (c.season?.year ?? new Date().getFullYear()) + op.years,
    acquired: { kind: op.kind, fee: op.fee, years: p.loan ? null : op.years, marquee: usedMarquee, window: c.window?.label, season: c.season?.number, at: now },
    rationales: [{ kind: op.kind, at: now, by: S.uid, ...rat }], createdAt: now, by: S.uid,
  };
  const ok = await run(async () => {
    const ref = await S.db.collection(`careers/${S.careerId}/players`).add(clean(doc));
    await S.db.doc(`careers/${S.careerId}`).update({
      window: { budgetRemaining: (c.window?.budgetRemaining ?? 0) - cost, foreignersSigned: (c.window?.foreignersSigned ?? 0) + (foreign ? 1 : 0) },
      season: { marqueeUsed: (c.season?.marqueeUsed ?? 0) + (usedMarquee ? 1 : 0) },
    });
    await addEvent({ type: 'signing', kind: op.kind, playerId: ref.id, playerName: p.name, short: rat.short, fee: op.fee, cost, undo: { foreign, marquee: usedMarquee } });
  }, `${p.name}: acquisto registrato.`);
  if (ok) await markSigned(p.name);
  return ok;
}

// ---------- decisions on a player: renewal, sale, release, loan out, return ----------

function decisionForm(p, prefill = null, proposalId = null) {
  if (p.status === 'loanedOut') {
    openDialog(`${head(`${p.name}: rientro dal prestito`)}<p>Il giocatore torna in rosa.</p><div class="foot"><span></span><button type="submit" class="main"${dis()}>Conferma il rientro</button></div>`, async () => {
      const proposal = dlg.dataset.proposal;
      if (await commitDecision(p, { kind: 'return' }, prefill?.rationale ?? { reasons: [], against: [], short: 'Rientro dal prestito' })) {
        await closeProposal(proposal, 'registered');
        closeDialog();
      }
    });
    if (proposalId) dlg.dataset.proposal = proposalId;
    return;
  }
  const d = prefill?.d ?? {};
  openDialog(`${head(`${prefill ? 'Proposta del DS' : 'Decisione'} su ${p.name}`, `${p.position} · ${p.age} anni · OVR ${p.ovr ?? '–'} · ${money(p.wage)} a settimana · contratto fino al ${p.contractUntil ?? '–'}`)}
    ${historyBlock(p) || '<p class="note">Nessuna motivazione registrata: era già in rosa.</p>'}
    <fieldset><legend>Decisione</legend>
      <div class="grid">
        ${select('d-kind', 'Tipo', [['renewal', 'Rinnovo'], ['sale', 'Cessione'], ['release', 'Svincolo'], ['loanOut', 'Prestito in uscita']], d.kind ?? 'renewal')}
        <div data-for="renewal">${field('d-years', 'Anni di rinnovo', d.years ?? '', 'type="number" min="1" max="5" inputmode="numeric"')}</div>
        <div data-for="renewal">${field('d-wage', 'Nuovo ingaggio a settimana (€)', d.wage ?? p.wage, 'type="number" min="0" inputmode="numeric"')}</div>
        <div data-for="sale">${field('d-fee', 'Incasso (€)', d.fee || '', 'type="number" min="0" inputmode="numeric"')}</div>
        <div data-for="release">${field('d-relcost', 'Costo dello svincolo (€)', d.releaseCost || '', 'type="number" min="0" inputmode="numeric"')}</div>
        <div data-for="sale">${field('d-sellon', 'Percentuale sulla rivendita', d.sellOn ?? '', 'type="number" min="0" max="50" inputmode="numeric"')}</div>
        <div data-for="sale loanOut">${field('d-club', 'Club di destinazione', d.club ?? '')}</div>
      </div>
    </fieldset>
    <fieldset><legend>Controlli</legend><p class="note" id="cost" style="margin:0"></p><ul class="checks" id="checks"></ul></fieldset>
    ${rationaleHTML()}
    <p class="note" style="margin:0">Se c'erano motivazioni, di' anche se le ragioni originali valgono ancora.</p>
    <div class="foot"><span></span><button type="submit" class="main"${dis()}>Registra la decisione</button></div>`,
  () => saveDecision(p), () => {
    toggleKind();
    const dd = readDecision(p);
    const m = decisionMoney(p, dd);
    const why = { renewal: `differenza di ingaggio ${money(m.wage - m.oldWage)} a settimana × ${WEEKS()}`, sale: `incasso ${money(-m.fee)} + un anno di ingaggio liberato ${money(m.oldWage * WEEKS())}`, release: `un anno di ingaggio liberato ${money(m.oldWage * WEEKS())}${m.fee ? ` − costo dello svincolo ${money(m.fee)}` : ''}`, loanOut: 'il prestito non cambia il budget' }[dd.kind];
    $('#cost').textContent = `${costLine(R.operationCost(m))}: ${why}.`;
    showChecks(decisionChecks(p, dd));
  });
  dlg.dataset.player = p.name;
  if (proposalId) dlg.dataset.proposal = proposalId;
  if (prefill) fillRationale(prefill.rationale);
}

function toggleKind() {
  const k = val('d-kind');
  for (const el of $$('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(k);
}

function readDecision(p) {
  return {
    kind: val('d-kind'), years: num(val('d-years')), wage: num(val('d-wage')) ?? p.wage ?? 0, fee: num(val('d-fee')) ?? 0,
    sellOn: num(val('d-sellon')), club: val('d-club') || undefined, releaseCost: num(val('d-relcost')) ?? 0,
  };
}

// What a decision moves in the single budget, as { fee, wage, oldWage } for R.operationCost.
function decisionMoney(p, d) {
  const old = p.wage ?? 0;
  switch (d.kind) {
    case 'renewal': return { fee: 0, wage: d.wage ?? old, oldWage: old };
    case 'sale': return { fee: -(d.fee ?? 0), wage: 0, oldWage: old };
    case 'release': return { fee: d.releaseCost ?? 0, wage: 0, oldWage: old };
    default: return { fee: 0, wage: 0, oldWage: 0 };
  }
}

function decisionChecks(p, d) {
  if (d.kind === 'renewal') {
    const others = active().filter((x) => x.id !== p.id);
    const v = [
      ...(d.years == null ? [{ rule: 'contract.missing', severity: 'error', message: 'Indica gli anni di rinnovo.' }] : R.validateContract({ age: p.age, years: d.years }).violations),
      ...R.validateWage({ wage: d.wage ?? p.wage ?? 0 }, clubState(others)).violations,
      ...R.validateBudget(decisionMoney(p, d), clubState()).violations,
    ];
    return { ok: !v.some((x) => x.severity === 'error'), violations: v };
  }
  if (d.kind === 'sale') return R.validateYouthSale({ age: p.age, sellOnPercent: d.sellOn });
  if (d.kind === 'release') return R.validateBudget(decisionMoney(p, d), clubState());
  return { ok: true, violations: [] };
}

async function saveDecision(p) {
  const d = readDecision(p);
  if (!val('short')) composeShort(p.name);
  const rat = readRationale();
  const v = verdict(decisionChecks(p, d).violations, rat);
  if (!v.ok) { toast(verdictText(v, 'perché questa decisione?')); return; }
  const proposalId = dlg.dataset.proposal;
  if (await commitDecision(p, d, rat)) {
    await closeProposal(proposalId, 'registered');
    closeDialog();
  }
}

async function commitDecision(p, d, rat) {
  const c = S.career;
  const k = d.kind;
  const now = Date.now();
  const rationales = rat.reasons?.length ? [...(p.rationales ?? []), { kind: k, at: now, by: S.uid, ...rat }] : (p.rationales ?? []);
  const cost = R.operationCost(decisionMoney(p, d));
  let patch;
  if (k === 'renewal') {
    patch = { wage: d.wage ?? p.wage, contractUntil: (c.season?.year ?? new Date().getFullYear()) + d.years, rationales };
  } else if (k === 'return') {
    patch = { status: 'active', exit: null, rationales };
  } else {
    patch = { status: k === 'loanOut' ? 'loanedOut' : 'out', exit: { kind: k, fee: k === 'sale' ? d.fee : 0, releaseCost: k === 'release' ? d.releaseCost : undefined, sellOn: d.sellOn, club: d.club, window: c.window?.label, season: c.season?.number, at: now }, rationales };
  }
  return run(async () => {
    await S.db.doc(`careers/${S.careerId}/players/${p.id}`).update(clean(patch));
    if (cost) await S.db.doc(`careers/${S.careerId}`).update({ window: { budgetRemaining: (c.window?.budgetRemaining ?? 0) - cost } });
    // What the player was before, so that the decision can be undone in this window.
    const before = { status: p.status ?? 'active', exit: p.exit ?? null, wage: p.wage ?? null, contractUntil: p.contractUntil ?? null, rationales: p.rationales ?? [] };
    await addEvent({ type: 'decision', kind: k, playerId: p.id, playerName: p.name, short: rat.short, fee: k === 'sale' ? d.fee : 0, cost, undo: { before } });
  }, k === 'return' ? `${p.name} è rientrato.` : `${p.name}: decisione registrata (${KIND[k].toLowerCase()}).`);
}

// ---------- the market: candidates, role fit, searches ranked by the DoF, window close ----------

// A search: the 4-5 profiles for a role, in the DoF's order of preference (careers/{id}/searches). The coach buys the
// first he can in FC and brings only the outcome; recording the signing closes the search and drops the others.
const openCandidates = () => S.candidates.filter((c) => c.status === 'watch');
const candidate = (id) => S.candidates.find((c) => c.id === id);
const surname = (name) => String(name ?? '').trim().split(/\s+/).pop();
const openSearches = () => S.searches.filter((s) => s.status === 'open');

function capText(cap) {
  if (!cap || (cap.fee == null && cap.wage == null)) return '';
  return [cap.fee != null ? `cartellino ${money(cap.fee)}` : '', cap.wage != null ? `ingaggio ${money(cap.wage)}/sett` : '', cap.years ? `${cap.years} anni` : ''].filter(Boolean).join(' · ');
}

function candidateRow(x, ranked, kit = null) {
  const { fit, diff } = candidateFit(x, S.players);
  const sr = x.search;
  const miss = kit ? identikitMisses(x, kit) : [];
  return `<tr data-act="cand" data-id="${esc(x.id)}" tabindex="0"${sr?.avoid ? ' style="opacity:.6"' : ''}>
    ${ranked ? `<td class="num"><b>${esc(sr?.rank ?? '')}°</b></td>` : ''}
    <td><b>${esc(x.name)}</b>${R.isForeign(x) ? '<span class="tag">extra UK/IRL</span>' : ''}${x.loan ? '<span class="tag">prestito</span>' : ''}${sr?.avoid ? '<span class="tag">sconsigliato</span>' : ''}<br><span class="note">${esc([x.position, x.altPositions].filter(Boolean).join(', '))}${x.fromClub ? ` · ${esc(x.fromClub)}` : ''}${x.playStyles?.length ? ` · ${esc(x.playStyles.join(', '))}` : ''}</span>${ranked && sr?.why ? `<br><span class="note">${esc(sr.why)}</span>` : ''}${kit ? `<br><span class="${miss.length ? 'down' : 'up'}" style="font-size:13px">${miss.length ? `fuori identikit: ${esc(miss.join(', '))}` : 'identikit rispettato'}</span>` : ''}</td>
    <td class="num">${esc(x.age ?? '–')}</td>
    <td class="num">${esc(x.ovr ?? '–')}${x.potential ? ` / ${esc(x.potential)}` : ''}</td>
    <td class="num"><b>${fit.score ?? '–'}</b>${diff != null ? ` <span class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${diff}</span>` : ''}</td>
    <td class="num">${x.height ? `${esc(x.height)} cm` : '–'}${fit.heightOff ? ` <span class="down">${fit.heightOff > 0 ? '+' : ''}${fit.heightOff}</span>` : ''}</td>
    <td class="num">${x.loan ? '' : `${money(x.askingFee)}<br>`}${money(x.askingWage)}/sett${ranked && capText(sr?.cap) ? `<br><span class="note">tetto: ${esc(capText(sr.cap))}</span>` : ''}</td>
  </tr>`;
}

const CAND_HEAD = (ranked) => `<thead><tr>${ranked ? '<th>#</th>' : ''}<th>Candidato</th><th>Età</th><th>OVR / POT</th><th>Fit (vs rosa)</th><th>Altezza</th><th>Chiede</th></tr></thead>`;

// Before the analysis: how fresh the squad, its statistics and the table are.
function sessionStatus() {
  const act = active();
  const last = Math.max(0, ...act.map((p) => p.updatedAt ?? p.createdAt ?? 0));
  const withStats = act.filter((p) => p.stats && p.stats.season === S.career.season?.number).length;
  const rep = seasonReports()[0];
  return `<p class="note" style="margin:6px 0 0">Per l'analisi: rosa ${act.length ? `aggiornata il ${fmtDate(last)}` : 'vuota'} · statistiche della stagione per ${withStats} su ${act.length} · ${rep ? `classifica del ${fmtDate(rep.at)}` : 'nessuna classifica di questa stagione'}.
    <button type="button" class="quiet" data-act="paste" style="padding:0 4px;min-height:0"${dis()}>Aggiorna la rosa</button>
    <button type="button" class="quiet" data-act="standings" style="padding:0 4px;min-height:0"${dis()}>Classifica</button></p>`;
}

function marketHTML() {
  const c = S.career;
  const open = openCandidates();
  const searches = openSearches().sort((a, b) => (a.identikit?.priority ?? 99) - (b.identikit?.priority ?? 99)).map((s) => ({ s, list: open.filter((x) => x.search?.id === s.id).sort((a, b) => a.search.rank - b.search.rank) }));
  const loose = open.filter((x) => !x.search?.id || !searches.some((g) => g.s.id === x.search.id));
  // Profiles not ranked yet that belong to an open identikit (same role) show under it.
  for (const g of searches) g.arrived = g.list.length ? [] : loose.filter((x) => identikitFor(x, S.searches)?.id === g.s.id);
  const loose2 = loose.filter((x) => !searches.some((g) => g.arrived.includes(x)));
  const roles = squadByRole(S.players);
  const mine = (slotId) => {
    const ps = roles.find((r) => r.slot.id === slotId)?.players.slice(0, 3) ?? [];
    return ps.length ? ps.map(({ p, fit }) => `${esc(surname(p.name))} ${fit.score ?? '–'}${fit.natural ? '' : '*'}`).join(', ') : 'nessuno per questo ruolo';
  };
  const byRole = ROLE_SLOTS.map((slot) => ({ slot, list: loose2.filter((x) => candidateSlot(x).id === slot.id) })).filter((g) => g.list.length);
  const closed = S.searches.filter((s) => s.status === 'closed').slice(0, 10);
  const canAsk = loose.length && S.sample && !readOnly();
  return `<section class="sq" style="margin-top:clamp(28px,4vw,48px);padding-top:clamp(20px,3vw,32px)">
    <div class="row" style="justify-content:space-between;margin-bottom:8px">
      <div><h2 style="margin:0">Mercato</h2><p class="note" style="margin:4px 0 0">${esc(WINDOW_IT[c.window?.label] ?? c.window?.label ?? 'Finestra')} · budget residuo ${money(c.window?.budgetRemaining)}</p>${sessionStatus()}</div>
      <div class="row">
        <button type="button" class="main" data-act="dof-quick" data-q="analisi"${S.sample && !readOnly() && !S.dof.busy ? '' : ' disabled'}>Analisi e identikit</button>
        <button type="button" data-act="identikit-ask"${S.sample && !readOnly() ? '' : ' disabled'}>Un identikit</button>
        <button type="button" data-act="cand-import"${dis()}>Importa profili</button>
        <button type="button" data-act="cand-new"${dis()}>Nuovo profilo</button>
        <button type="button" class="quiet" data-act="window-close"${dis()}>Chiudi la finestra</button>
      </div>
    </div>
    ${searches.map(({ s, list, arrived }) => `<div style="margin-top:18px">
        <div class="row" style="justify-content:space-between"><h3 style="margin:0">${s.identikit?.priority ? `<span class="tag" style="margin:0 6px 0 0">priorità ${esc(s.identikit.priority)}</span>` : ''}${esc(s.label)} <span class="note">${esc(SLOT_BY_ID_APP(s.slot)?.label ?? s.slot)}</span></h3>
        <button type="button" class="quiet" data-act="search-close" data-id="${esc(s.id)}"${dis()}>${list.length ? 'Non preso nessuno: chiudi' : 'Chiudi la ricerca'}</button></div>
        ${s.identikit ? `<div class="card" style="margin:6px 0">
          <p style="margin:0"><b>Identikit del DS</b> · ${esc(s.identikit.why)}</p>
          <ul style="margin:4px 0 0;padding-inline-start:18px">${identikitLines(s.identikit).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
          <div class="row" style="margin-top:6px"><button type="button" class="quiet" data-act="identikit-copy" data-id="${esc(s.id)}">Copia l'identikit</button></div>
        </div>` : ''}
        ${list.length ? `<p class="note" style="margin:2px 0 4px">In ordine di preferenza del DS. In rosa per il ruolo: ${mine(s.slot)}. Prendete il primo che riuscite e scrivete al DS solo l'esito.</p>
        <div class="scroll"><table class="stack">${CAND_HEAD(true)}<tbody>${list.map((x) => candidateRow(x, true, s.identikit)).join('')}</tbody></table></div>`
        : arrived.length ? `<div class="row" style="justify-content:space-between;margin:6px 0 4px"><p class="note" style="margin:0">Profili arrivati (${arrived.length}). In rosa per il ruolo: ${mine(s.slot)}.</p>
          <button type="button" class="main" data-act="cand-ask"${S.sample && !readOnly() ? '' : ' disabled'}>Chiedi al DS di ordinarli</button></div>
          <div class="scroll"><table class="stack">${CAND_HEAD(false)}<tbody>${arrived.map((x) => candidateRow(x, false, s.identikit)).join('')}</tbody></table></div>`
        : `<p class="note" style="margin:2px 0 4px">Ora cercate in FC 4-5 profili con questo identikit e importateli con "Importa profili" (anche dalle foto): finiscono qui sotto, e il DS li mette in ordine.</p>`}
      </div>`).join('')}
    ${byRole.length ? `<div style="margin-top:18px">
        <div class="row" style="justify-content:space-between"><h3 style="margin:0">Da ordinare</h3>
        <button type="button" class="main" data-act="cand-ask"${canAsk ? '' : ' disabled'}>Chiedi al DS di ordinarli</button></div>
        ${byRole.map(({ slot, list }) => `<p class="note" style="margin:10px 0 4px"><b>${esc(slot.label)}</b> ${slot.height[0]}-${slot.height[1]} cm · in rosa: ${mine(slot.id)}</p>
        <div class="scroll"><table class="stack">${CAND_HEAD(false)}<tbody>${list.map((x) => candidateRow(x, false)).join('')}</tbody></table></div>`).join('')}
      </div>` : ''}
    ${!searches.length && !byRole.length ? `<div class="empty"><h3>Nessuna ricerca aperta</h3><p>Come funziona: 1) aggiornate la rosa intera con le statistiche ("Importa CSV", anche dalle foto) e la classifica; 2) "Analisi e identikit": il DS trova i punti deboli e per ognuno vi dà un identikit con cui cercare in FC; 3) per ogni identikit cercate 4-5 alternative e importatele (anche dalle foto); 4) il DS le mette in ordine; 5) comprate la prima che riuscite e premete "Preso" con le cifre finali: il DS scrive la motivazione e registra l'acquisto.</p></div>` : ''}
    <p class="note" style="margin-top:8px">Fit 0-99: media pesata degli attributi chiave del ruolo, meno una penalità per altezza fuori range e ruolo secondario (*); solo nei ruoli del giocatore, altrimenti non c'è fit. Accanto, la differenza con il migliore in rosa per quel ruolo.</p>
    ${closed.length ? `<details><summary>Ricerche chiuse (${closed.length})</summary><ul class="log">${closed.map((s) => `<li><time>${s.closedAt ? fmtDate(s.closedAt) : ''}</time><div><b>${esc(s.label)}</b><p>${s.signed ? `preso ${esc(s.signed)}` : 'nessuno preso'}</p></div></li>`).join('')}</ul></details>` : ''}
  </section>`;
}

const SLOT_BY_ID_APP = (id) => ROLE_SLOTS.find((s) => s.id === id);

function candidateCard(x) {
  const { slot, fit, best, diff } = candidateFit(x, S.players);
  const others = ROLE_SLOTS.map((s) => fitFor(x, s)).filter((f) => f.inRole && f.slot !== slot.id && f.score != null).sort((a, b) => b.score - a.score).slice(0, 3);
  const a = x.attributes ?? {};
  const sr = x.search;
  const isOpen = x.status === 'watch';
  openDialog(`${head(x.name, `${[x.position, x.altPositions].filter(Boolean).join(', ')} · ${x.age ?? '–'} anni · OVR ${x.ovr ?? '–'}${x.potential ? `/${x.potential}` : ''} · ${CANDIDATE_STATUS[x.status]}`)}
    ${(() => { const k = (S.searches.find((s2) => s2.id === sr?.id) ?? identikitFor(x, S.searches))?.identikit; if (!k) return ''; const m = identikitMisses(x, k); return `<p style="margin:0" class="${m.length ? 'down' : 'up'}">${m.length ? `Fuori identikit: ${esc(m.join(', '))}` : 'Rispetta l\'identikit del DS'}</p>`; })()}
    ${sr ? `<fieldset><legend>Ricerca: ${esc(sr.label)}</legend>
      <p style="margin:0"><b>${esc(sr.rank)}ª scelta</b>${sr.avoid ? ' · sconsigliato' : ''}${capText(sr.cap) ? ` · tetto: ${esc(capText(sr.cap))}` : ''}</p>
      <p style="margin:0">${esc(sr.why ?? '')}</p></fieldset>` : ''}
    <div class="grid">
      <div><span class="note">Provenienza</span><br>${esc(x.loan ? `in prestito da ${x.loan.parentClub || x.fromClub || '–'}` : [x.fromClub, x.fromLeague].filter(Boolean).join(' · ') || '–')}</div>
      <div><span class="note">Chiede</span><br>${x.loan ? '' : `${money(x.askingFee)} + `}${money(x.askingWage)}/sett</div>
      <div><span class="note">Costo sul budget</span><br>${money(candidateCost(R, x))}</div>
      <div><span class="note">Nazionalità · altezza · piede</span><br>${esc([x.nationality, x.height ? `${x.height} cm` : '', x.foot].filter(Boolean).join(' · ') || '–')}</div>
    </div>
    <fieldset><legend>Fit per ${esc(slot.label)}</legend>
      <p style="margin:0"><b style="font-size:22px">${fit.score ?? '–'}</b>${best ? ` · migliore in rosa ${esc(best.p.name)} ${best.fit.score ?? '–'}${diff != null ? ` (${diff > 0 ? '+' : ''}${diff})` : ''}` : ' · nessuno in rosa per questo ruolo'}</p>
      ${fit.score == null ? '<p class="note" style="margin:0">Servono almeno metà degli attributi chiave del ruolo per calcolare il fit.</p>' : ''}
      <div class="scroll"><table><thead><tr><th>Attributo chiave</th><th>Peso</th><th>Valore</th></tr></thead><tbody>${Object.entries(slot.weights).map(([k, w]) => `<tr><td>${esc(k)}</td><td class="num">×${w}</td><td class="num">${a[k] ?? '–'}</td></tr>`).join('')}</tbody></table></div>
      <p class="note" style="margin:0">Altezza: ${x.height ? `${esc(x.height)} cm` : 'non indicata'} (range ${slot.height[0]}-${slot.height[1]})${fit.natural ? '' : fit.inRole ? ' · ruolo alternativo, −2' : ' · non gioca in questo ruolo, −8'}.${others.length ? ` Altri ruoli: ${others.map((f) => `${f.slot} ${f.score}`).join(', ')}.` : ''}</p>
    </fieldset>
    <p style="margin:0"><span class="note">PlayStyles</span><br>${x.playStyles?.length ? x.playStyles.map((t) => `<span class="tag" style="margin:0 6px 0 0">${esc(t)}</span>`).join('') : '<span class="note">nessuno indicato</span>'}</p>
    ${x.notes ? `<p class="note" style="margin:0">Note: ${esc(x.notes)}</p>` : ''}
    <div class="foot">
      <div class="row">
        <button type="button" data-act="cand-edit" data-id="${esc(x.id)}"${dis()}>Modifica</button>
        ${isOpen ? `<button type="button" class="quiet" data-act="cand-status" data-id="${esc(x.id)}" data-status="dropped"${dis()}>Scarta</button>` : `<button type="button" class="quiet" data-act="cand-status" data-id="${esc(x.id)}" data-status="watch"${dis()}>Rimetti in osservazione</button>`}
        <button type="button" class="danger" data-act="cand-delete" data-id="${esc(x.id)}"${dis()}>Elimina</button>
      </div>
      ${isOpen ? `<button type="submit" class="main"${dis()}>Preso: registra l'acquisto</button>` : '<span></span>'}
    </div>`,
  () => (S.sample ? outcomeForm(x) : signFromCandidate(x)));
}

// Asking the DoF for an identikit: a role (or let it choose) and, if useful, a word on what is wanted.
function identikitAskForm() {
  openDialog(`${head('Chiedi un identikit', "Il DS definisce il giocatore che serve e i requisiti per cercarlo in FC. Poi cercate 4-5 profili e glieli mandate.")}
    ${select('k-slot', 'Ruolo', [['', 'Decidi tu: il ruolo che ci serve di più'], ...ROLE_SLOTS.map((x) => [x.id, x.label])], '')}
    <label for="k-note">Indicazioni (facoltative)<input id="k-note" autocomplete="off" placeholder="es. giovane da far crescere, meglio in prestito, budget basso"></label>
    <div class="foot"><span></span><button type="submit" class="main"${S.sample && !readOnly() ? '' : ' disabled'}>Chiedi al DS</button></div>`,
  () => {
    const slot = SLOT_BY_ID_APP(val('k-slot'));
    closeDialog();
    sendToDof(`${slot ? `Ci serve un giocatore per ${slot.id} (${slot.label}).` : 'Quale ruolo ci serve di più in questa finestra?'} Definisci l'identikit${slot ? '' : ' per quel ruolo'} con cui cercarlo in FC.${val('k-note') ? ` Indicazioni: ${val('k-note')}.` : ''}`);
  });
}

function identikitText(s) {
  return [`${s.label} (${SLOT_BY_ID_APP(s.slot)?.label ?? s.slot})`, s.identikit.why, ...identikitLines(s.identikit).map((l) => `- ${l}`)].join('\n');
}

// The outcome of a search, as the group brings it: who, and the final figures agreed in FC. The DoF writes the
// rationale and registers the signing; "Compila a mano" keeps the full form.
function outcomeForm(x) {
  const sr = x.search ?? {};
  const loan = !!x.loan;
  const fee = loan ? 0 : sr.cap?.fee ?? x.askingFee ?? '';
  openDialog(`${head(`Preso: ${x.name}`, sr.label ? `${sr.rank ? `${sr.rank}ª scelta` : 'Profilo'} della ricerca "${sr.label}". Metti le cifre finali concordate in FC: la motivazione la scrive il DS e registra l'acquisto.` : "Metti le cifre finali concordate in FC: la motivazione la scrive il DS e registra l'acquisto.")}
    <div class="grid">
      ${select('x-kind', 'Tipo', [['transfer', 'Acquisto'], ['free', 'Svincolato'], ['loanIn', 'Prestito in entrata']], loan ? 'loanIn' : fee === 0 ? 'free' : 'transfer')}
      ${field('x-fee', 'Cartellino (€)', fee, 'type="number" min="0" inputmode="numeric"')}
      ${field('x-wage', 'Ingaggio a settimana (€)', sr.cap?.wage ?? x.askingWage ?? '', 'type="number" min="0" inputmode="numeric" required')}
      ${field('x-years', 'Anni di contratto', sr.cap?.years ?? '', 'type="number" min="1" max="5" inputmode="numeric"')}
    </div>
    <label for="x-note">Qualcosa da sapere sulla trattativa (facoltativo)<input id="x-note" autocomplete="off" placeholder="es. clausola di rivendita del 20%, preso all'ultimo giorno"></label>
    <div class="foot"><button type="button" class="quiet" id="x-manual">Compila a mano</button><button type="submit" class="main"${dis()}>Registra con la motivazione del DS</button></div>`,
  () => {
    const kind = val('x-kind');
    const fee = kind === 'transfer' ? num(val('x-fee')) : 0;
    const wage = num(val('x-wage'));
    const years = num(val('x-years'));
    if (wage == null) { toast("Metti l'ingaggio settimanale concordato."); return; }
    if (kind === 'transfer' && fee == null) { toast('Metti il costo del cartellino.'); return; }
    if (kind !== 'loanIn' && years == null) { toast('Metti gli anni di contratto.'); return; }
    const what = { transfer: 'acquisto', free: 'svincolato', loanIn: 'prestito in entrata' }[kind];
    const terms = [kind === 'transfer' ? `cartellino ${fee} €` : '', `ingaggio ${wage} € a settimana`, years != null ? `${years} anni di contratto` : ''].filter(Boolean).join(', ');
    closeDialog();
    sendToDof(`Esito${sr.label ? ` della ricerca "${sr.label}"` : ''}: abbiamo preso ${x.name}${sr.rank ? ` (${sr.rank}ª scelta)` : ''}, ${what}: ${terms}.${val('x-note') ? ` ${val('x-note')}.` : ''} È già fatto in FC: registralo tu (concluso) con la tua motivazione.`);
    toast('Il DS scrive la motivazione e registra l\'acquisto: segui la chat.');
  });
  $('#x-manual').addEventListener('click', () => signFromCandidate(x));
}

// Bought in the game without going through the chat: the signing form opens with the candidate's data, the cap (or
// the asking price) and the DoF's reason from the search, to correct with the final numbers.
function signFromCandidate(x) {
  const sr = x.search ?? {};
  const fee = x.loan ? 0 : sr.cap?.fee ?? x.askingFee ?? 0;
  signingForm({
    title: `Acquisto: ${x.name}`,
    playerName: x.name,
    player: { name: x.name, position: x.position, altPositions: x.altPositions, age: x.age, nationality: x.nationality, ovr: x.ovr, potential: x.potential, height: x.height, foot: x.foot, wage: sr.cap?.wage ?? x.askingWage, value: x.value, loan: x.loan, attributes: x.attributes, playStyles: x.playStyles },
    op: { kind: x.loan ? 'loanIn' : fee ? 'transfer' : 'free', fee, years: sr.cap?.years },
    rationale: sr.why ? { reasons: [{ type: 'fit', text: sr.why }], against: [], short: `${sr.rank}ª scelta per ${sr.label}`.slice(0, 150) } : null,
  });
  toast('Metti le cifre finali concordate in FC prima di registrare.');
}


function candidateForm(x = null) {
  openDialog(`${head(x ? `Modifica: ${x.name}` : 'Nuovo profilo', 'Il fit per ruolo si calcola dagli attributi chiave: mettine più che puoi.')}
    <fieldset><legend>Mercato</legend>
      <div class="grid">
        ${field('c-club', 'Club', x?.fromClub)}
        ${field('c-league', 'Campionato', x?.fromLeague)}
        ${field('c-fee', 'Prezzo richiesto (€)', x?.askingFee, 'type="number" min="0" inputmode="numeric"')}
        ${select('c-slot', 'Ruolo nel nostro modulo', [['', 'Automatico: dove rende di più'], ...ROLE_SLOTS.map((s) => [s.id, s.label])], x?.slot ?? '')}
      </div>
      <label for="c-notes">Note<textarea id="c-notes" rows="2">${esc(x?.notes ?? '')}</textarea></label>
      <p class="note" style="margin:0">L'ingaggio richiesto va in "Ingaggio a settimana", qui sotto.</p>
    </fieldset>
    ${playerFields(x ? { ...x, wage: x.askingWage } : { nationality: '' }, 'signing')}
    <div class="foot"><span></span><button type="submit" class="main"${dis()}>${x ? 'Salva' : 'Aggiungi il profilo'}</button></div>`,
  async () => {
    const p = readPlayer();
    if (!p.name || p.age == null) { toast('Servono almeno nome ed età.'); return; }
    const { wage, contractUntil, ...rest } = p;
    const data = { ...rest, askingWage: wage, askingFee: p.loan ? 0 : num(val('c-fee')), fromClub: val('c-club') || undefined, fromLeague: val('c-league') || undefined, slot: val('c-slot') || null, notes: val('c-notes') || undefined };
    const ok = x
      ? await run(() => S.db.doc(`careers/${S.careerId}/candidates/${x.id}`).update(clean({ ...data, updatedAt: Date.now() })), 'Candidato salvato.')
      : await run(() => S.db.collection(`careers/${S.careerId}/candidates`).add(clean({ ...data, status: 'watch', window: S.career.window?.label, season: S.career.season?.number, at: Date.now(), by: S.uid })), `${p.name} aggiunto ai candidati.`);
    if (ok) closeDialog();
  });
}

// What FC 26 (in Italian) writes on screen, mapped to the CSV columns. Shared by the ChatGPT instructions and the photo reader.
const PHOTO_COMMON = `- Ruolo e ruoli alternativi: in alto a sinistra della scheda, es. "69 | CDC · CC · DC": 69 è l'OVR, CDC il Ruolo, gli altri (CC, DC) vanno in Ruoli alternativi separati da virgole. Sigle italiane: POR, DC, TS, TD, ES, ED, CDC, CC, COC, AS, AD, ATT.
- Nome: Iniziale. Cognome con le maiuscole normali (es. "SAMUEL / LEACH HOLM" diventa S. Leach Holm); i cognomi composti per intero. Se vedi solo il cognome scrivi solo quello.
- Nazionalità dalla bandiera, come codice a tre lettere (ENG, SCO, WAL, NIR, IRL, NOR, SWE, NED, FRA…); vuota se non sei sicuro. Altezza: solo i centimetri. Piede: Destro o Sinistro (D = Destro, S = Sinistro).
- Attributi: una colonna per ciascuno, con queste abbreviazioni (etichetta del gioco = colonna): Acceleraz.=Acc, Vel. scatto=VSc, Finalizzaz.=Fin, Pos. attacco=PosA, Pot. tiro=PotT, Tiri dist.=TirD, Rigori=Rig, Tiri al volo=Vol, Visione=Vis, Cross=Cro, Prec. puniz.=Pun, Pass. lungo=PasL, Pass. corto=PasC, Effetto=Eff, Agilità=Agi, Equilibrio=Equ, Reattività=Rea, Freddezza=Fre, Contr. palla=ConP, Dribbling=Dri, Intercettaz.=Int, Prec. testa=Tes, Lettura dif.=Let, Contr. piedi=ConD, Scivolata=Sciv, Elevazione=Ele, Resistenza=Res, Forza=For, Aggressività=Agg; portieri: Tuffo=Tuf, Presa=Pri, Rinvio=Rin, Riflessi=Rif, Piazzamento=Pia. Un giocatore di movimento ne ha 29.
- Le foto sono fatte al televisore, spesso di sbieco: in ogni colonna i numeri possono stare un po' più in basso delle etichette. Abbina etichette e numeri per ordine (il primo numero della colonna è del primo attributo, il secondo del secondo…) e controlla che siano tanti quanti le etichette. Non abbinare per vicinanza.
- Leggi solo il numero: ignora frecce, trattini, simboli +, stelle (Mosse abilità, Piede debole) e colori.
- Lo stesso giocatore compare in più foto: unisci tutto in una sola riga per giocatore.
- Se un numero è sfocato, riflesso o coperto lascia la cella vuota: non indovinare.`;
const SQUAD_SCREENS = `Le statistiche: dalla schermata delle statistiche della rosa (la lista dei giocatori con partite giocate, gol, assist, voto medio, porte inviolate per i portieri) prendi solo i numeri della stagione in corso e mettili in Presenze, Gol, Assist, Voto medio (con la virgola, es. 6,8) e Porta inviolata. Una foto di questa lista vale per tutti i giocatori che mostra.
Le schermate della rosa, di solito due per giocatore:
- "Piani di crescita": a sinistra la lista, il giocatore è quello evidenziato (riquadro chiaro, con il cognome). In alto a destra c'è il nome del piano di crescita (es. Tornante offensivo), NON il nome del giocatore. Sotto: le sei medie (VELOCITÀ, TIRO, PASSAGGI, DRIBBLING, DIFESA, FISICO) e tutti gli attributi.
- "Attributi" (scheda): OVR e ruoli, nome, bandiera, Età, Altezza e peso, Piede; nel Riepilogo le stesse sei medie.
- Le sei medie vanno in Tot Vel, Tot Tir, Tot Pas, Tot Dri, Tot Dif, Tot Fis: servono a controllare gli attributi letti. Per i portieri lasciale vuote.
- I "Progressi" del piano di crescita (es. 71 → 72) non sono il potenziale: lascia Potenziale vuoto se non è scritto altrove.
- Gli stili di gioco della scheda sono solo icone senza nome: lascia vuota la colonna PlayStyles.
- Ingaggio settimanale e Valore come numeri interi in euro, senza simboli; Durata come la mostra il gioco (es. 1a 11m). Se non ci sono le schermate delle finanze lasciali vuoti.`;
const MARKET_SCREENS = `Le schede del mercato, di solito tre per giocatore, tutte con OVR, ruoli, nome, bandiera, "Età | Altezza | Piede" e lo stemma del club con la sua sigla:
- "Stili di gioco": i nomi scritti sotto le icone, separati da virgole. Un'icona dorata (vedi la Legenda) è un PlayStyle+: aggiungi + al nome (es. Passaggio lungo+). Ignora i rombi vuoti (Sconosciuto).
- "Tecnica": due colonne (Contr. palla, Cross, Dribbling, Finalizzaz., Prec. puniz., Prec. testa, Pass. lungo, Pass. corto; Lettura dif., Pot. tiro, Tiri dist., Contr. piedi, Scivolata, Tiri al volo, Effetto, Rigori).
- "Fisico" e "Mentale": Acceleraz., Vel. scatto, Agilità, Equilibrio, Elevazione, Resistenza, Forza; Reattività, Aggressività, Freddezza, Intercettaz., Pos. attacco, Visione.
- Club: la sigla sotto lo stemma (es. CAR) o il nome se è scritto. Campionato vuoto se non è scritto.
- Prezzo (quanto chiede il club), Ingaggio settimanale e Valore come numeri interi in euro, solo se sono nelle foto; altrimenti vuoti.
- Le sei medie (Tot Vel…Tot Fis) solo se c'è la schermata che le mostra; altrimenti vuote.`;
const CAND_TEMPLATE = 'Nome;Ruolo;Ruoli alternativi;Età;OVR;Potenziale;Nazionalità;Altezza;Piede;Club;Campionato;Prezzo;Ingaggio;PlayStyles;VSc;Acc;For;Fin\nMario Rossi;ATT;AS;24;66;72;ENG;188;Destro;Exeter City;League One;450000;3500;Colpo di testa+, Rapido;70;68;75;71';
const CAND_GPT = `Dalle immagini che ti mando (foto o screenshot delle schede di giocatori di EA SPORTS FC 26 che sto valutando per il mercato) estrai i dati di ogni giocatore e restituiscimi SOLO un CSV, senza altro testo, con separatore punto e virgola e questa intestazione, seguita dalle colonne degli attributi:
Nome;Ruolo;Ruoli alternativi;Età;OVR;Potenziale;Nazionalità;Altezza;Piede;Club;Campionato;Prezzo;Ingaggio;Valore;PlayStyles;Tot Vel;Tot Tir;Tot Pas;Tot Dri;Tot Dif;Tot Fis
Regole:
${PHOTO_COMMON}
${MARKET_SCREENS}`;

function candidateImportForm() {
  const open = S.candidates.filter((c) => c.status !== 'signed');
  const old = (p) => matchByName(open, p.name);
  openDialog(`${head('Importa profili', 'Dalle foto delle schede dei giocatori o da un CSV. Poi il DS li mette in ordine.')}
    ${photoBlock()}
    <label for="t-file">File CSV<input type="file" id="t-file" accept=".csv,text/csv,.txt,text/plain"></label>
    <label for="t-text">Oppure incolla le righe<textarea id="t-text" rows="6" placeholder="${esc(CAND_TEMPLATE)}"></textarea></label>
    <p class="note" style="margin:0">Colonne in più rispetto alla rosa: Club, Campionato, Prezzo (quanto chiede il club). Ingaggio = quello richiesto. Gli attributi con le abbreviazioni di FC 26 servono per il fit.</p>
    <div class="row"><button type="button" class="quiet" data-act="copy-cand-gpt">Copia le istruzioni per ChatGPT</button></div>
    <div id="t-prev"></div>
    <div class="foot"><span class="note">Un candidato con lo stesso nome viene aggiornato.</span><button type="submit" class="main" id="t-go" disabled>Importa</button></div>`,
  async () => {
    const list = parseTable(val('t-text'));
    if (!list.length || readOnly()) return;
    $('#t-go').disabled = true;
    const ok = await run(async () => {
      for (const p of list) {
        const { wage, contractUntil, faces, ...rest } = p;
        const data = { ...rest, askingWage: wage };
        const was = old(p);
        if (was) await S.db.doc(`careers/${S.careerId}/candidates/${was.id}`).update(clean({ ...data, name: was.name, attributes: { ...(was.attributes ?? {}), ...data.attributes }, updatedAt: Date.now() }));
        else await S.db.collection(`careers/${S.careerId}/candidates`).add(clean({ ...data, status: 'watch', window: S.career.window?.label, season: S.career.season?.number, at: Date.now(), by: S.uid }));
      }
    }, `${plural(list.length, 'candidato importato', 'candidati importati')}.`);
    if (ok) closeDialog();
  },
  () => {
    const list = parseTable(val('t-text'));
    $('#t-go').disabled = !list.length || readOnly();
    $('#t-go').textContent = list.length ? `Importa ${list.length} candidati` : 'Importa';
    $('#t-prev').innerHTML = list.length
      ? `${checkNote(list)}<div class="scroll"><table class="stack"><thead><tr><th>Nome</th><th>Ruolo</th><th>Età</th><th>OVR</th><th>Altezza</th><th>Club</th><th>Prezzo</th><th>Fit</th><th>PlayStyles</th><th>Lettura</th></tr></thead><tbody>${list.slice(0, 30).map((p) => { const x = { ...p, askingWage: p.wage }; const f = fitFor(x, candidateSlot(x)); return `<tr><td>${esc(p.name)}${old(p) ? '<span class="tag">aggiorna</span>' : ''}</td><td>${esc(p.position ?? '')}</td><td>${esc(p.age)}</td><td>${esc(p.ovr ?? '–')}</td><td>${esc(p.height ?? '–')}</td><td>${esc(p.fromClub ?? '')}</td><td>${money(p.askingFee)}</td><td>${f.score ?? '–'} ${esc(f.slot)}</td><td>${esc((p.playStyles ?? []).join(', '))}</td><td>${readingCheck(p).html}</td></tr>`; }).join('')}</tbody></table></div>`
      : (val('t-text') ? '<p class="note">Nessuna riga valida: servono almeno nome ed età.</p>' : '');
  });
  $('#t-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) { toast('File troppo grande.'); return; }
    $('#t-text').value = await file.text();
    onInput?.($('#f'));
  });
  wirePhotoReader(CAND_GPT, 3);
}

async function setCandidateStatus(id, status) {
  return run(() => S.db.doc(`careers/${S.careerId}/candidates/${id}`).update({ status, closedAt: status === 'signed' || status === 'dropped' ? Date.now() : null }));
}

// Closes a search: the candidates still open are dropped; signed names the one bought, if any.
async function closeSearch(id, signed = null) {
  const open = S.candidates.filter((c) => c.search?.id === id && c.status === 'watch' && c.name !== signed);
  return run(async () => {
    for (const x of open) {
      await S.db.doc(`careers/${S.careerId}/candidates/${x.id}`).update({ status: 'dropped', closedAt: Date.now() });
    }
    await S.db.doc(`careers/${S.careerId}/searches/${id}`).update({ status: 'closed', signed, dropped: open.map((x) => x.id), closedAt: Date.now() });
  });
}

// A candidate with the signed player's name leaves the market once the signing is recorded, and his search closes.
async function markSigned(name) {
  const x = S.candidates.find((c) => c.status === 'watch' && norm(c.name) === norm(name));
  if (!x) return;
  await setCandidateStatus(x.id, 'signed');
  if (x.search?.id && S.searches.some((s) => s.id === x.search.id && s.status === 'open')) {
    await closeSearch(x.search.id, x.name);
    toast(`Ricerca "${x.search.label}" chiusa: preso ${x.name}, gli altri profili sono scartati.`);
  }
}

// classifica_candidati: the DoF's order of preference for a search. Every profile it would buy must be buyable now
// (fixed rules and budget, at the cap or the asking price), or the ranking goes back with the problems.
// The identikit opens a search; the profiles found in FC join it and the DoF's ranking completes it.
async function saveIdentikitFromDof(input, kits = []) {
  const r = readIdentikit(input);
  if (r.error) return { esito: 'respinto', problema: r.error };
  const k = r.identikit;
  if (k.cap && (k.cap.fee != null || k.cap.wage != null)) {
    // The cap must be affordable: a home-grown player of the identikit's age and OVR, bought at the cap.
    const age = k.age?.[1] ?? k.age?.[0] ?? 25;
    const res = R.validateSigning(clubState(), { player: { name: 'identikit', position: SLOT_BY_ID_APP(r.slot)?.positions?.[0] ?? 'CC', age, ovr: k.ovrMin ?? 60, nationality: 'ENG' }, fee: k.cap.fee ?? 0, wage: k.cap.wage ?? 0, years: k.cap.years ?? 3 });
    const errors = res.violations.filter((v) => v.severity === 'error');
    if (errors.length) return { esito: 'respinto', problemi_del_tetto: errors.map((v) => v.message), cosa_fare: 'Abbassa il tetto (cartellino o ingaggio) o cambia i requisiti, e rimanda l\'identikit.' };
  }
  const same = openSearches().find((s) => norm(s.label) === norm(r.label));
  try {
    if (same) await S.db.doc(`careers/${S.careerId}/searches/${same.id}`).update(clean({ slot: r.slot, identikit: k, updatedAt: Date.now() }));
    else await S.db.collection(`careers/${S.careerId}/searches`).add(clean({ label: r.label, slot: r.slot, status: 'open', size: 0, identikit: k, window: S.career.window?.label, season: S.career.season?.number, by: S.uid, at: Date.now() }));
  } catch (err) {
    return { esito: 'non salvato', problema: errText(err) };
  }
  kits.push(r.label);
  const capCost = (kk) => (kk?.cap ? R.operationCost({ fee: kk.cap.fee ?? 0, wage: kk.cap.wage ?? 0 }) : 0);
  const others = openSearches().filter((x) => x.identikit && norm(x.label) !== norm(r.label));
  const total = capCost(k) + others.reduce((t, x) => t + capCost(x.identikit), 0);
  const budget = S.career.window?.budgetRemaining ?? 0;
  return {
    esito: same ? `identikit della ricerca "${r.label}" aggiornato` : `ricerca "${r.label}" aperta con l'identikit`, identikit: identikitLines(k),
    tetti_aperti: `${money(total)} in tutto (${others.length + 1} identikit) su ${money(budget)} di budget`,
    ...(total > budget ? { attenzione: 'I tetti degli identikit aperti superano il budget insieme: abbassane qualcuno o di\' quale ha la precedenza.' } : {}),
  };
}

async function saveRankingFromDof(input) {
  const r = readRanking(input, S.candidates);
  if (r.error) return { esito: 'respinta', problema: r.error };
  const rows = r.entries.map((e) => {
    const x = { ...(e.existing ?? {}), ...e.data, attributes: { ...(e.existing?.attributes ?? {}), ...(e.data.attributes ?? {}) }, slot: r.slot };
    const fee = x.loan ? 0 : e.cap.fee ?? x.askingFee ?? 0;
    const wage = e.cap.wage ?? x.askingWage ?? 0;
    const res = R.validateSigning(clubState(), { player: { ...x, age: x.age ?? 0 }, fee, wage, years: x.loan ? null : e.cap.years });
    return { e, x, errors: res.violations.filter((v) => v.severity === 'error'), warnings: res.violations.filter((v) => v.severity === 'warning') };
  });
  const blocked = rows.filter((w) => !w.e.avoid && w.errors.length);
  if (blocked.length) {
    return {
      esito: 'respinta',
      problemi: blocked.map((w) => ({ candidato: w.x.name, vincoli: w.errors.map((v) => v.message) })),
      cosa_fare: 'Abbassa il tetto se il problema è il budget, oppure segna sconsigliato chi non si può comprare, e rimanda la classifica intera.',
    };
  }
  const label = r.label;
  let reuse = null;
  try {
    // The search its identikit opened (same name, or the only identikit for the role not ranked yet), else a new one.
    // A profile in an older open search moves to this one; a search left empty closes.
    const kitFree = openSearches().filter((s) => s.identikit && s.slot === r.slot && !S.candidates.some((c) => c.search?.id === s.id && c.status === 'watch'));
    reuse = openSearches().find((s) => norm(s.label) === norm(label)) ?? (kitFree.length === 1 ? kitFree[0] : null);
    const ref = reuse
      ? (await S.db.doc(`careers/${S.careerId}/searches/${reuse.id}`).update({ size: rows.length, rankedAt: Date.now() }), { id: reuse.id })
      : await S.db.collection(`careers/${S.careerId}/searches`).add(clean({ label, slot: r.slot, status: 'open', size: rows.length, by: S.uid, at: Date.now() }));
    for (const { e, x } of rows) {
      const search = { id: ref.id, label, rank: e.rank, why: e.why, avoid: e.avoid, cap: e.cap };
      const { id, ...data } = x;
      if (e.existing) await S.db.doc(`careers/${S.careerId}/candidates/${e.existing.id}`).update(clean({ ...data, search, updatedAt: Date.now() }));
      else await S.db.collection(`careers/${S.careerId}/candidates`).add(clean({ ...data, search, status: 'watch', window: S.career.window?.label, season: S.career.season?.number, at: Date.now(), by: S.uid }));
    }
    const moved = new Set(rows.map((w) => w.e.existing?.search?.id).filter((id) => id && id !== ref.id));
    for (const sid of moved) {
      const left = S.candidates.filter((c) => c.search?.id === sid && c.status === 'watch' && !rows.some((w) => w.e.existing?.id === c.id));
      if (!left.length && !S.searches.find((x) => x.id === sid)?.identikit) await S.db.doc(`careers/${S.careerId}/searches/${sid}`).update({ status: 'closed', signed: null, closedAt: Date.now() });
    }
  } catch (err) {
    return { esito: 'non salvata', problema: errText(err) };
  }
  return {
    esito: `ricerca "${label}" salvata con ${rows.length} profili`,
    ordine: rows.map(({ e, x, warnings }) => {
      const { fit, best, diff } = candidateFit(x, S.players);
      const kit = (reuse ?? null)?.identikit;
      const miss = kit ? identikitMisses(x, kit) : [];
      return {
        posizione: e.rank, nome: x.name, fit: fit.score, attributi_chiave_noti: `${Math.round(fit.coverage * 100)}%`,
        migliore_in_rosa: best ? `${best.p.name} ${best.fit.score ?? '?'}` : 'nessuno', differenza: diff,
        costo_sul_budget: money(R.operationCost({ fee: x.loan ? 0 : e.cap.fee ?? x.askingFee ?? 0, wage: e.cap.wage ?? x.askingWage ?? 0 })),
        ...(e.avoid ? { sconsigliato: true } : {}),
        ...(miss.length ? { fuori_identikit: miss } : {}),
        ...(warnings.length ? { indicazioni_da_motivare_all_acquisto: warnings.map((v) => v.message) } : {}),
      };
    }),
  };
}

// ---------- window close ----------

const NEXT_WINDOW = { 'Mercato estivo': 'Mercato invernale', 'Mercato invernale': 'Mercato estivo' };

function windowSummary() {
  const c = S.career;
  const w = c.window ?? {};
  const label = WINDOW_IT[w.label] ?? w.label;
  const inWindow = S.events.filter((e) => !e.undone && (w.openedAt ? e.at >= w.openedAt : (!e.window || (WINDOW_IT[e.window] ?? e.window) === label) && (e.season == null || e.season === c.season?.number)));
  const act = active();
  return {
    season: c.season?.number, label, budgetStart: w.budgetStart ?? null, budgetEnd: w.budgetRemaining ?? null,
    spent: (w.budgetStart ?? 0) - (w.budgetRemaining ?? 0),
    signings: inWindow.filter((e) => e.type === 'signing').map((e) => ({ name: e.playerName, kind: e.kind, fee: e.fee ?? 0, cost: e.cost ?? 0 })),
    exits: inWindow.filter((e) => e.type === 'decision' && ['sale', 'release', 'loanOut'].includes(e.kind)).map((e) => ({ name: e.playerName, kind: e.kind, fee: e.fee ?? 0 })),
    renewals: inWindow.filter((e) => e.kind === 'renewal').map((e) => e.playerName),
    squadSize: act.length, wageBill: sum(act.map((p) => p.wage)), topWage: R.highestWage(act),
    loans: act.filter((p) => p.loan).length, foreigners: w.foreignersSigned ?? 0,
  };
}

function windowCloseForm() {
  const c = S.career;
  const label = WINDOW_IT[c.window?.label] ?? c.window?.label ?? 'Mercato estivo';
  const res = R.validateSquad(clubState(), { phase: 'close' });
  const sm = windowSummary();
  const errors = res.violations.filter((v) => v.severity === 'error');
  const list = (xs, f) => (xs.length ? xs.map(f).join(', ') : 'nessuno');
  openDialog(`${head(`Chiudi: ${label}`, `Stagione ${c.season?.number ?? '–'}`)}
    <fieldset><legend>Controlli di fine finestra</legend><ul class="checks">${res.violations.length ? res.violations.map((v) => `<li class="${v.severity}">${v.severity === 'error' ? 'Vincolo, blocca: ' : 'Indicazione: '}${esc(v.message.replace(/^Indicazione: /, ''))}</li>`).join('') : '<li class="clear">Rosa in regola per la chiusura.</li>'}</ul></fieldset>
    <fieldset><legend>Resoconto</legend>
      <p style="margin:0">Budget: ${money(sm.budgetStart)} all'apertura, ${money(sm.budgetEnd)} ora (${sm.spent >= 0 ? `speso ${money(sm.spent)}` : `incassato ${money(-sm.spent)}`}).</p>
      <p style="margin:0">Acquisti: ${esc(list(sm.signings, (s) => `${s.name}${s.fee ? ` (${money(s.fee)})` : ''}`))}.</p>
      <p style="margin:0">Uscite: ${esc(list(sm.exits, (s) => `${s.name} (${KIND[s.kind].toLowerCase()}${s.fee ? `, ${money(s.fee)}` : ''})`))}. Rinnovi: ${esc(list(sm.renewals, (s) => s))}.</p>
      <p style="margin:0">Rosa ${sm.squadSize} · monte ingaggi ${money(sm.wageBill)}/sett · ingaggio più alto ${money(sm.topWage)} · prestiti ${sm.loans} · extra UK/IRL presi ${sm.foreigners}.</p>
    </fieldset>
    <fieldset><legend>Prossima finestra</legend>
      <div class="grid">
        ${select('w-next', 'Finestra', [['Mercato invernale', 'Mercato invernale'], ['Mercato estivo', 'Mercato estivo']], NEXT_WINDOW[label] ?? 'Mercato invernale')}
        ${field('w-budget', 'Budget (€)', c.window?.budgetRemaining ?? 0, 'type="number" min="0" inputmode="numeric"')}
      </div>
      <p class="note" style="margin:0">Di solito è il budget residuo; mettilo come lo mostra il gioco. Il contatore extra UK/IRL riparte da zero. Se passate alla stagione successiva, aggiornate stagione e anno in Impostazioni.</p>
      ${check('w-ask', 'Chiedi il resoconto al DS', !!S.sample)}
    </fieldset>
    <div class="foot"><span class="note">${errors.length ? 'Sistema la rosa prima di chiudere: un vincolo è violato.' : ''}</span><button type="submit" class="main"${errors.length || readOnly() ? ' disabled' : ''}>Chiudi la finestra</button></div>`,
  async () => {
    if (R.validateSquad(clubState(), { phase: 'close' }).violations.some((v) => v.severity === 'error')) return;
    const budget = num(val('w-budget')) ?? 0;
    const next = val('w-next');
    const ask = $('#w-ask').checked && S.sample;
    const ok = await run(async () => {
      await S.db.collection(`careers/${S.careerId}/windows`).add(clean({ ...windowSummary(), by: S.uid, at: Date.now() }));
      await S.db.doc(`careers/${S.careerId}`).update({ window: { label: next, budgetStart: budget, budgetRemaining: budget, foreignersSigned: 0, openedAt: Date.now() } });
    }, `${label} chiuso. Si apre: ${next}.`);
    if (!ok) return;
    closeDialog();
    if (ask) sendToDof(`Il ${label.toLowerCase()} si è chiuso. Acquisti: ${list(sm.signings, (x) => `${x.name} (${KIND[x.kind].toLowerCase()}, costo sul budget ${money(x.cost)})`)}. Uscite: ${list(sm.exits, (x) => `${x.name} (${KIND[x.kind].toLowerCase()}${x.fee ? `, ${money(x.fee)}` : ''})`)}. Rinnovi: ${list(sm.renewals, (x) => x)}. Budget da ${money(sm.budgetStart)} a ${money(sm.budgetEnd)}. Rosa ${sm.squadSize}, monte ingaggi ${money(sm.wageBill)} a settimana, ${sm.loans} in prestito, ${sm.foreigners} extra UK/IRL presi. Fai il resoconto (acquisti, uscite, budget, rosa e monte ingaggi che ne risultano, rispetto alle lacune di inizio finestra) e dimmi cosa resta da fare nel ${next.toLowerCase()}.`);
  });
}

// ---------- season close: outcome, division, contracts and loans that end, ages, the summer window ----------

function seasonCloseForm() {
  const c = S.career;
  const year = c.season?.year ?? new Date().getFullYear();
  const number = c.season?.number ?? 1;
  const div = safeDivision(c);
  const saved = S.reports.find((r) => r.season === number && r.table?.length && r.ourTeam);
  const finalSaved = saved?.phase === 'end' ? saved : null;
  // The final table: the one saved at the end of this season, or the one pasted here (saved with the close).
  let rep = finalSaved ?? saved ?? null;
  let us = rep?.table.find((r) => r.team === rep.ourTeam) ?? null;
  let outcomeTouched = false;
  const outcome0 = us ? suggestedOutcome(R, div, us.pos) : 'stayed';
  const usLine = () => (us ? `${us.pos}° con ${us.pts} pt, GF ${us.gf ?? '–'} GS ${us.ga ?? '–'} (${PHASE_LABEL[rep.phase] ?? 'classifica'})${zoneOf(R, div, us.pos) === 'playoff' ? ' · zona playoff: se li avete vinti, scegli "Promossi"' : ''}` : 'Nessuna classifica: incolla quella finale qui sotto, oppure scegli l\'esito a mano.');
  const end = seasonEnd(S.players, year);
  const box = (cls, p, label, on = true) => `<label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" class="${cls}" data-id="${esc(p.id)}" style="width:22px;min-height:22px"${on ? ' checked' : ''}> ${label}</label>`;
  const who = (p) => `<b>${esc(p.name)}</b> <span class="note">${esc(p.position ?? '')} · ${esc(p.age ?? '–')} anni · OVR ${esc(p.ovr ?? '–')}</span>`;
  openDialog(`${head(`Chiudi la stagione ${number} (${seasonLabel(year)})`, divName(div))}
    ${finalSaved ? '' : `<fieldset><legend>Classifica finale</legend>
      <label for="n-table">Incollala qui (o il CSV di ChatGPT dalla schermata)<textarea id="n-table" rows="5" placeholder="Pos;Squadra;G;V;N;P;GF;GS;Pt"></textarea></label>
      <div class="row"><button type="button" class="quiet" data-act="copy-table-gpt">Copia le istruzioni per ChatGPT</button></div>
      <div id="n-teambox"></div>
    </fieldset>`}
    <fieldset><legend>Esito</legend>
      <p style="margin:0" id="n-us">${esc(usLine())}</p>
      <div class="grid">
        ${select('n-out', 'Com\'è andata', [['promoted', 'Promossi'], ['stayed', 'Salvi, stessa categoria'], ['relegated', 'Retrocessi']], outcome0)}
        ${select('n-div', 'Categoria della prossima stagione', R.rulebook.divisionOrder.map((id) => [id, divName(id)]), nextDivision(R, div, outcome0))}
      </div>
      <p class="note" style="margin:0">Con la nuova categoria cambiano le regole del club che l'app controlla (prestiti, stranieri, quote).</p>
    </fieldset>
    <fieldset><legend>Contratti in scadenza (${end.expiring.length})</legend>
      ${end.expiring.length ? `<p class="note" style="margin:0">Scadono a fine stagione: con la spunta lasciano il club a parametro zero. Se uno l'avete rinnovato, togli la spunta e registra il rinnovo dalla sua scheda.</p>${end.expiring.map((p) => box('n-exp', p, `${who(p)} <span class="note">fino al ${esc(p.contractUntil)}</span>`)).join('')}` : '<p class="note" style="margin:0">Nessun contratto scade quest\'anno.</p>'}
    </fieldset>
    <fieldset><legend>Prestiti</legend>
      ${end.loansIn.map((p) => box('n-lin', p, `${who(p)} <span class="note">torna al ${esc(p.loan?.parentClub || 'club proprietario')}</span>`)).join('') || ''}
      ${end.loansOut.map((p) => box('n-lout', p, `${who(p)} <span class="note">rientra dal prestito</span>`)).join('') || ''}
      ${!end.loansIn.length && !end.loansOut.length ? '<p class="note" style="margin:0">Nessun prestito in corso.</p>' : ''}
    </fieldset>
    <fieldset><legend>Prossima stagione</legend>
      <div class="grid">
        ${field('n-budget', 'Budget del mercato estivo, cartellini e ingaggi (€)', c.window?.budgetRemaining ?? '', 'type="number" min="0" inputmode="numeric" required')}
      </div>
      ${check('n-age', "Aggiungi un anno all'età di tutti i giocatori", true)}
      <label for="n-notes">Note sulla stagione (facoltative)<textarea id="n-notes" rows="2" placeholder="es. capocannoniere, coppe, infortuni pesanti"></textarea></label>
      <p class="note" id="n-sum" style="margin:0"></p>
      ${check('n-ask', 'Chiedi al DS il bilancio e le priorità per il mercato estivo', !!S.sample)}
    </fieldset>
    <div class="foot"><span class="note">Si apre la stagione ${number + 1} (${seasonLabel(year + 1)}) con il mercato estivo.</span><button type="submit" class="main"${dis()}>Chiudi la stagione</button></div>`,
  async () => {
    const budget = num(val('n-budget'));
    if (budget == null) { toast('Indica il budget del mercato estivo.'); return; }
    const ids = (cls) => $$(`.${cls}`).filter((i) => i.checked).map((i) => i.dataset.id);
    const expired = ids('n-exp').map(player).filter(Boolean);
    const loanEnds = ids('n-lin').map(player).filter(Boolean);
    const returns = ids('n-lout').map(player).filter(Boolean);
    const outcome = val('n-out');
    const division = val('n-div');
    const notes = val('n-notes');
    const ageUp = $('#n-age').checked;
    const ask = $('#n-ask').checked && S.sample;
    const leaving = new Set([...expired, ...loanEnds].map((p) => p.id));
    const now = Date.now();
    const pasted = rep && rep !== saved && rep !== finalSaved ? rep : null;
    const ok = await run(async () => {
      if (pasted) await S.db.collection(`careers/${S.careerId}/reports`).add(clean({ ...pasted, by: S.uid, at: now - 1 }));
      for (const p of expired) {
        await S.db.doc(`careers/${S.careerId}/players/${p.id}`).update(clean({ status: 'out', exit: { kind: 'expired', season: number, at: now } }));
        await addEvent({ type: 'decision', kind: 'expired', playerId: p.id, playerName: p.name, short: `Contratto scaduto (fino al ${p.contractUntil})`, fee: 0, cost: 0 });
      }
      for (const p of loanEnds) {
        await S.db.doc(`careers/${S.careerId}/players/${p.id}`).update(clean({ status: 'out', exit: { kind: 'loanEnd', club: p.loan?.parentClub, season: number, at: now } }));
        await addEvent({ type: 'decision', kind: 'loanEnd', playerId: p.id, playerName: p.name, short: `Torna al ${p.loan?.parentClub || 'club proprietario'}`, fee: 0, cost: 0 });
      }
      for (const p of returns) {
        await S.db.doc(`careers/${S.careerId}/players/${p.id}`).update({ status: 'active', exit: null });
        await addEvent({ type: 'decision', kind: 'return', playerId: p.id, playerName: p.name, short: 'Rientro a fine stagione', fee: 0, cost: 0 });
      }
      if (ageUp) {
        for (const p of S.players.filter((x) => ['active', 'loanedOut', undefined].includes(x.status) && !leaving.has(x.id) && x.age != null)) {
          await S.db.doc(`careers/${S.careerId}/players/${p.id}`).update({ age: p.age + 1 });
        }
      }
      await S.db.collection(`careers/${S.careerId}/seasons`).add(clean({
        number, year, division: div, outcome, nextDivision: division,
        position: us?.pos, points: us?.pts, gf: us?.gf, ga: us?.ga, table: rep?.table, ourTeam: rep?.ourTeam,
        left: [...expired, ...loanEnds].map((p) => p.name), returned: returns.map((p) => p.name), notes: notes || undefined, by: S.uid, at: now,
      }));
      // The division in the season record is the one just played; the career moves on.
      await S.db.doc(`careers/${S.careerId}`).update({
        division,
        season: { number: number + 1, year: year + 1, marqueeUsed: 0 },
        window: { label: 'Mercato estivo', budgetStart: budget, budgetRemaining: budget, foreignersSigned: 0, openedAt: now },
      });
    }, `Stagione ${number} chiusa: si apre la ${number + 1} in ${divName(division)}.`);
    if (!ok) return;
    closeDialog();
    if (ask) {
      await new Promise((r) => setTimeout(r, 400));
      const names = (xs) => (xs.length ? xs.map((p) => p.name).join(', ') : 'nessuno');
      sendToDof(`Si è chiusa la stagione ${number} (${seasonLabel(year)}) in ${divName(div)}${us ? `: ${us.pos}° con ${us.pts} punti, GF ${us.gf ?? '?'} GS ${us.ga ?? '?'}` : ''}. Esito: ${OUTCOME_IT[outcome]}; la prossima stagione giochiamo in ${divName(division)}. Usciti a fine contratto: ${names(expired)}. Prestiti finiti: ${names(loanEnds)}. Rientrati dal prestito: ${names(returns)}. Budget del mercato estivo: ${money(budget)}.${notes ? ` Note: ${notes}.` : ''} Fai il bilancio della stagione e dammi le priorità per il mercato estivo: cosa cambia con le regole della categoria, le lacune per ruolo dopo le uscite, i contratti che scadono l'anno prossimo e i giovani da far crescere.`);
    }
  },
  () => {
    if ($('#n-table')) {
      const table = readStandings(splitCSV(val('n-table')));
      const names = table.map((r) => r.team);
      const box = $('#n-teambox');
      if (box.dataset.names !== names.join('|')) {
        box.dataset.names = names.join('|');
        const pick = findTeam(table, c.club)?.team ?? '';
        box.innerHTML = names.length ? select('n-team', 'La nostra squadra', [['', '– scegli –'], ...names.map((n) => [n, n])], pick) : (val('n-table') ? '<p class="note">Nessuna riga valida: servono almeno squadra e punti.</p>' : '');
      }
      const team = val('n-team');
      if (table.length && team) {
        rep = { season: number, year, phase: 'end', table, ourTeam: team };
        us = table.find((r) => r.team === team) ?? null;
      } else {
        rep = saved ?? null;
        us = rep?.table.find((r) => r.team === rep.ourTeam) ?? null;
      }
      $('#n-us').textContent = usLine();
      // The table suggests the outcome until someone picks one by hand.
      if (!outcomeTouched && us) {
        const sug = suggestedOutcome(R, div, us.pos);
        if (val('n-out') !== sug) setVal('n-out', sug);
      }
    }
    const out = val('n-out');
    if ($('#n-out').dataset.last !== out) { $('#n-out').dataset.last = out; setVal('n-div', nextDivision(R, div, out)); }
    const leave = $$('.n-exp:checked').length + $$('.n-lin:checked').length;
    const back = $$('.n-lout:checked').length;
    const size = active().length - leave + back;
    $('#n-sum').textContent = `Rosa dopo la chiusura: ${size} giocatori (${leave} escono, ${back} rientrano).`;
  });
  $('#n-out').dataset.last = outcome0;
  $('#n-out').addEventListener('change', () => { outcomeTouched = true; });
}

// ---------- the DoF's notebook: written by the DoF through its tool, read in every call ----------

const openNotes = () => S.notes.filter((n) => n.status === 'open').sort((a, b) => a.n - b.n);

function renderNotes() {
  const box = $('#dof-notes');
  if (!box) return;
  const open = openNotes();
  const closed = S.notes.filter((n) => n.status === 'closed').slice(0, 5);
  $('#dof-notes-count').textContent = open.length ? `${open.length} ${open.length === 1 ? 'nota aperta' : 'note aperte'}` : 'vuoto';
  box.innerHTML = `<p class="note" style="margin:12px 0 6px">Lo scrive il DS da solo: piani, promesse e giocatori da riprendere alla prossima finestra. Lo rilegge a ogni messaggio.</p>
    ${open.length ? `<ul class="log">${open.map((n) => `<li><time>#${n.n}</time><div><b>${esc(n.text)}</b><p>${esc(NOTE_KINDS[n.kind] ?? n.kind)} · da riprendere: ${esc(NOTE_WHEN[n.when] ?? n.when)} · ${fmtDate(n.at)}</p>
      <button type="button" class="quiet" data-act="note-close" data-id="${esc(n.id)}" style="padding:2px 10px;min-height:0"${dis()}>Chiudi</button></div></li>`).join('')}</ul>` : '<p class="note" style="margin:0">Nessuna nota aperta.</p>'}
    ${closed.length ? `<p class="note" style="margin:8px 0 2px">Chiuse di recente</p><ul class="log">${closed.map((n) => `<li style="opacity:.6"><time>#${n.n}</time><div><b style="text-decoration:line-through">${esc(n.text)}</b><p>${esc(n.outcome ?? '')}</p></div></li>`).join('')}</ul>` : ''}`;
}

// taccuino: the DoF adds and closes its notes in one call, without asking the group.
async function saveNotebook(input, noted) {
  const r = readNotebook(input, openNotes());
  if (r.error) return { esito: 'non aggiornato', problema: r.error };
  const base = `careers/${S.careerId}/notes`;
  const added = [];
  const closed = [];
  try {
    for (const { note, outcome } of r.close) {
      await S.db.doc(`${base}/${note.id}`).update({ status: 'closed', outcome, closedAt: Date.now() });
      note.status = 'closed';
      note.outcome = outcome;
      closed.push(note.n);
      noted.push({ op: 'close', n: note.n, outcome });
    }
    let next = Math.max(0, ...S.notes.map((x) => x.n ?? 0)) + 1;
    for (const a of r.add) {
      const doc = { n: next++, text: a.text, kind: a.kind, when: a.when, status: 'open', season: S.career.season?.number, window: S.career.window?.label, askedBy: S.uid, at: Date.now() };
      const ref = await S.db.collection(base).add(clean(doc));
      // Kept locally too, so that a second call in the same answer sees it.
      S.notes = [{ ...doc, id: ref.id }, ...S.notes.filter((x) => x.id !== ref.id)];
      added.push(doc.n);
      noted.push({ op: 'add', n: doc.n, text: a.text });
    }
  } catch (e) {
    return { esito: 'non aggiornato', problema: errText(e) };
  }
  return { esito: 'taccuino aggiornato', aggiunte: added.map((n) => `#${n}`), chiuse: closed.map((n) => `#${n}`), note_aperte: openNotes().length };
}

// ---------- paste a conversation: the DoF extracts the decisions as cards to confirm ----------

const CONVO_MAX = 60000;

function pasteConversationForm() {
  openDialog(`${head('Incolla una conversazione', 'Il DS ne estrae le decisioni prese e le prepara come schede da confermare: non registra niente da solo.')}
    <label for="cv-text">Conversazione<textarea id="cv-text" rows="12" placeholder="Incolla qui la chat: per esempio quella con il DS che usavate prima su ChatGPT o Claude, o i messaggi del gruppo."></textarea></label>
    <p class="note" id="cv-n" style="margin:0"></p>
    <p class="note" style="margin:0">Legge solo le decisioni prese davvero (acquisti chiusi, rinnovi, cessioni, svincoli, prestiti, rientri) con le cifre e le motivazioni dette lì. Salta quelle già registrate e quelle a cui mancano cifre, e ti dice cosa ha saltato. Se c'è una classifica di profili ancora aperta, la salva nel Mercato.</p>
    <div class="foot"><span></span><button type="submit" class="main" id="cv-go" disabled>Estrai le decisioni</button></div>`,
  () => {
    const t = val('cv-text');
    if (!t || t.length > CONVO_MAX) return;
    closeDialog();
    sendToDof(`Ti incollo qui sotto una conversazione avvenuta fuori da questa app (tra l'allenatore e un DS, o del gruppo). Leggila e trova le decisioni prese davvero, non le ipotesi o le idee scartate: acquisti chiusi, rinnovi, cessioni, svincoli, prestiti in uscita, rientri.
- Per ognuna chiama proponi_decisione con le cifre e le motivazioni come risultano dalla conversazione: ragioni con le prove citate lì, i "nonostante" detti, una forma breve.
- Salta quelle già registrate (ULTIME DECISIONI e la rosa: per esempio l'acquisto di un giocatore che è già in rosa) e quelle a cui mancano dati necessari (cifre, anni): non inventare niente.
- Se c'è una classifica di profili per un ruolo ancora aperta, salvala con classifica_candidati.
- Se lo strumento respinge una decisione, non forzarla: riportala nell'elenco finale con il motivo.
Alla fine scrivi un elenco breve: proposte create, decisioni saltate e perché, cose da chiarire.

CONVERSAZIONE INCOLLATA (${t.length} caratteri)
<<<
${t}
>>>`, { shown: `Ho incollato una conversazione (${t.length.toLocaleString('it-IT')} caratteri): estrai le decisioni da registrare.` });
  },
  () => {
    const n = val('cv-text').length;
    $('#cv-n').textContent = n ? `${n.toLocaleString('it-IT')} caratteri${n > CONVO_MAX ? ` · troppo lunga: massimo ${CONVO_MAX.toLocaleString('it-IT')}, incollane una parte alla volta` : ''}` : '';
    $('#cv-go').disabled = !n || n > CONVO_MAX || !S.sample || readOnly() || S.dof.busy;
  });
}

// ---------- backup: the whole career as a JSON file, restored as a new career ----------

const BACKUP_COLLECTIONS = ['players', 'events', 'chat', 'proposals', 'reports', 'candidates', 'searches', 'seasons', 'windows', 'notes'];
const BACKUP_KIND = 'dof-desk-backup';

async function careerBackup() {
  const base = `careers/${S.careerId}`;
  const career = (await S.db.doc(base).get()).data() ?? {};
  const collections = {};
  for (const name of BACKUP_COLLECTIONS) {
    const snap = await S.db.collection(`${base}/${name}`).get();
    collections[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return { kind: BACKUP_KIND, version: 1, exportedAt: Date.now(), career, collections };
}

async function exportBackup(b) {
  if (!S.careerId) return;
  b.disabled = true;
  try {
    const data = await careerBackup();
    const text = JSON.stringify(data);
    const name = `dof-${String(data.career.club || 'carriera').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-s${data.career.season?.number ?? ''}-${new Date().toISOString().slice(0, 10)}.json`;
    const count = Object.values(data.collections).reduce((n, l) => n + l.length, 0);
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch { /* downloads blocked: the copy below still works */ }
    try { await navigator.clipboard.writeText(text); } catch { /* clipboard unavailable */ }
    toast(`Backup pronto (${count} documenti): scaricato come ${name} e copiato negli appunti. Se il download non parte, incollalo in un file di testo.`);
  } catch (e) {
    toast(`Backup non riuscito: ${errText(e)}`);
  } finally {
    b.disabled = false;
  }
}

/** Reads a backup file's text: the parsed backup, or an error in Italian. */
function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { error: 'Non è un JSON valido: incolla il file intero.' }; }
  if (data?.kind !== BACKUP_KIND || !data.career || typeof data.collections !== 'object') return { error: 'Non è un backup di DoF Desk.' };
  if (data.version > 1) return { error: 'Backup di una versione più nuova dell\'app.' };
  return { data };
}

function importBackupForm() {
  let parsed = null;
  openDialog(`${head('Ripristina da un backup', 'Crea una carriera nuova con tutti i dati del backup: quella attuale resta com\'è.')}
    <label for="b-file">File di backup<input type="file" id="b-file" accept=".json,application/json,.txt,text/plain"></label>
    <label for="b-text">Oppure incolla il contenuto<textarea id="b-text" rows="5" placeholder='{"kind":"dof-desk-backup", …}'></textarea></label>
    <div id="b-prev"></div>
    <div class="foot"><span></span><button type="submit" class="main" id="b-go" disabled>Ripristina come nuova carriera</button></div>`,
  async () => {
    if (!parsed || readOnly()) return;
    const go = $('#b-go');
    go.disabled = true;
    let id = null;
    const { id: _old, ...career } = parsed.career;
    const ok = await run(async () => {
      id = (await S.db.collection('careers').add(clean({ ...career, restoredFrom: parsed.exportedAt, restoredBy: S.uid, restoredAt: Date.now() }))).id;
      const all = BACKUP_COLLECTIONS.flatMap((name) => (parsed.collections[name] ?? []).map((d) => [name, d]));
      for (const [i, [name, d]] of all.entries()) {
        if (i % 10 === 0) go.textContent = `Ripristino ${i + 1} di ${all.length}…`;
        const { id: docId, ...body } = d;
        await S.db.collection(`careers/${id}/${name}`).doc(docId).set(clean(body));
      }
    }, 'Carriera ripristinata.');
    if (ok) { closeDialog(); selectCareer(id); render(); }
  },
  () => {
    const t = val('b-text');
    const r = t ? readBackup(t) : null;
    parsed = r?.data ?? null;
    $('#b-go').disabled = !parsed || readOnly();
    $('#b-prev').innerHTML = !r ? '' : r.error ? `<p class="note">${esc(r.error)}</p>`
      : `<p style="margin:0"><b>${esc(parsed.career.club || 'Carriera')}</b> · ${esc(divName(parsed.career.division))} · stagione ${esc(parsed.career.season?.number ?? '–')} · backup del ${fmtDate(parsed.exportedAt)}</p>
        <p class="note" style="margin:0">${BACKUP_COLLECTIONS.map((n) => [n, parsed.collections[n]?.length ?? 0]).filter(([, k]) => k).map(([n, k]) => `${k} ${BACKUP_LABEL[n]}`).join(' · ')}</p>`;
  });
  $('#b-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20_000_000) { toast('File troppo grande per un backup.'); return; }
    $('#b-text').value = await file.text();
    onInput?.($('#f'));
  });
}

const BACKUP_LABEL = { players: 'giocatori', events: 'decisioni', chat: 'messaggi', proposals: 'proposte', reports: 'classifiche', candidates: 'profili', searches: 'ricerche', seasons: 'stagioni', windows: 'finestre', notes: 'note del taccuino' };

// ---------- the DoF: chat and proposals ----------

const QUICK = {
  mercato: "Metti in ordine di preferenza i profili da ordinare, una ricerca per ruolo con classifica_candidati (se c'è un identikit, con lo stesso nome della ricerca): confrontali con chi abbiamo e con l'identikit (fit, fisico, età, costo sul budget), dai un tetto dove serve e segna chi sconsigli.",
  analisi: "Inizia la sessione di mercato: rosa, statistiche e classifica sono quelle aggiornate che vedi. Individua i punti deboli della squadra con i numeri (fit nella formazione migliore, statistiche della stagione, gol fatti e subiti rispetto al campionato, età, contratti). Per ogni punto debole da coprire in questa finestra definisci un identikit con definisci_identikit, con la priorità; la somma dei tetti deve stare nel budget. In chat, breve: i punti deboli, gli identikit in ordine di priorità, chi cederesti o lasceresti scadere e perché, i contratti da rinnovare.",
  bilancio: "Fai il bilancio della stagione fin qui partendo dall'ultima classifica: risultato rispetto alle attese, attacco e difesa rispetto al campionato e chi ha inciso, e cosa cambia per mercato, rinnovi e cessioni.",
};

function dofSkeleton() {
  return `<div class="row" style="justify-content:space-between;margin-bottom:8px">
      <h2 id="dof-title" style="margin:0">Il DS</h2>
      <div class="row">
        <button type="button" data-act="dof-quick" data-q="analisi">Analisi e identikit</button>
        <button type="button" class="quiet" data-act="dof-quick" data-q="bilancio" id="dof-bilancio" hidden>Bilancio stagione</button>
        <button type="button" class="quiet" data-act="standings">Classifica</button>
        <button type="button" class="quiet" data-act="paste-convo">Incolla una conversazione</button>
      </div>
    </div>
    <p class="note" id="dof-note"></p>
    <div class="props" id="dof-props"></div>
    <details class="fold" id="dof-chat-box">
      <summary><span class="fold-title">Chat con il DS</span><span class="fold-live" id="dof-chat-live" hidden>sta scrivendo</span><span class="fold-count" id="dof-chat-count"></span></summary>
      <div class="fold-body">
        <div class="chat" id="dof-msgs" aria-live="polite"></div>
        <form id="dof-form" class="dof-form">
          <label for="dof-text" class="sr">Scrivi al DS</label>
          <div class="composer">
            <textarea id="dof-text" rows="2" placeholder="Scrivi al DS… es. rinnoviamo Griffiths per 3 anni a 3.500"></textarea>
            <button type="button" id="dof-stop" data-act="dof-stop" hidden>Interrompi</button>
            <button type="submit" class="main" id="dof-send">Invia</button>
          </div>
          <p class="note">Invio per mandare, Maiusc+Invio per andare a capo. Le decisioni prese col DS arrivano come proposte da confermare.</p>
        </form>
      </div>
    </details>
    <details class="fold" id="dof-notes-box">
      <summary><span class="fold-title">Taccuino del DS</span><span class="fold-count" id="dof-notes-count"></span></summary>
      <div class="fold-body" id="dof-notes"></div>
    </details>`;
}

const nameOf = (uid) => (uid === S.uid ? 'tu' : S.names[uid] || 'un membro');

async function loadNames(ids) {
  const missing = [...new Set(ids)].filter((id) => id && id !== S.uid && !(id in S.names));
  if (!missing.length || !S.user?.profiles) return;
  missing.forEach((id) => { S.names[id] = ''; });
  try {
    const ps = (await S.user.profiles(missing)) ?? {};
    for (const id of missing) S.names[id] = ps[id]?.name || '';
    renderDof();
  } catch { /* names are optional */ }
}

// The DoF writes plain text with short lists; only **bold** is turned into markup, after escaping.
const dofText = (t) => esc(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');

function msgsHTML() {
  const list = S.chat.map((m) => (m.role === 'assistant'
    ? `<div class="msg ds"><small>DS${m.at ? ` · ${fmtTime(m.at)}` : ''}</small>${dofText(m.text)}${m.identikits?.length ? `<p class="note" style="margin:6px 0 0"><span class="up">Identikit</span>: ${m.identikits.map(esc).join(', ')}. Lo trovate in Mercato: cercate i profili in FC e importateli.</p>` : ''}${m.registered?.length ? `<p class="note" style="margin:6px 0 0"><span class="up">Registrato</span>: ${m.registered.map((x) => `${esc(x.name)} (${esc(KIND[x.kind] ?? x.kind)})`).join(', ')}. Si annulla da Decisioni.</p>` : ''}${m.notes?.length ? `<p class="note" style="margin:6px 0 0">Taccuino: ${m.notes.map((x) => (x.op === 'add' ? `annotato #${x.n} ${esc(x.text)}` : `chiusa #${x.n} (${esc(x.outcome)})`)).join(' · ')}</p>` : ''}</div>`
    : `<div class="msg user"><small>${esc(nameOf(m.by))}${m.at ? ` · ${fmtTime(m.at)}` : ''}</small>${esc(m.text)}</div>`));
  if (S.dof.pendingText) list.push(`<div class="msg user"><small>tu</small>${esc(S.dof.pendingText)}</div>`);
  if (S.dof.busy) list.push(`<div class="msg ds"><small>DS</small>${S.dof.streaming ? dofText(S.dof.streaming) : '<span class="note">Sta pensando…</span>'}</div>`);
  return list.join('') || '<p class="note chat-empty">Chiedi al DS un\'analisi della rosa, proponigli un giocatore o digli cosa fare: le decisioni prese diventano proposte da confermare qui sopra.</p>';
}

function proposalVerdict(pr) {
  if (SIGNING_KINDS.includes(pr.kind)) {
    const [res, extra] = signingChecks(pr.player, pr.op);
    return verdict([...res.violations, ...extra], pr.rationale);
  }
  const p = player(pr.playerId);
  if (!p) return { ok: false, errors: [{ message: `${pr.playerName} non è più in rosa.` }], warnings: [], missing: [], noReasons: false };
  if (pr.d.kind === 'return' ? p.status !== 'loanedOut' : (p.status ?? 'active') !== 'active') {
    return { ok: false, errors: [{ message: `${p.name} ha già cambiato situazione: la proposta non vale più.` }], warnings: [], missing: [], noReasons: false };
  }
  return verdict(decisionChecks(p, pr.d).violations, pr.rationale);
}

function proposalCost(pr) {
  if (SIGNING_KINDS.includes(pr.kind)) return R.operationCost({ fee: pr.op.fee, wage: pr.player.wage ?? 0 });
  const p = player(pr.playerId);
  return p ? R.operationCost(decisionMoney(p, pr.d)) : 0;
}

function proposalSummary(pr) {
  if (SIGNING_KINDS.includes(pr.kind)) {
    const p = pr.player;
    return [p.position, `${p.age} anni`, p.ovr ? `OVR ${p.ovr}${p.potential ? `/${p.potential}` : ''}` : '', p.fromClub || p.loan?.parentClub || '', pr.op.fee ? `cartellino ${money(pr.op.fee)}` : '', `${money(p.wage)} a settimana`, pr.op.years ? `${pr.op.years} ${pr.op.years === 1 ? 'anno' : 'anni'}` : ''].filter(Boolean).join(' · ');
  }
  const d = pr.d;
  return {
    renewal: `${d.years} ${d.years === 1 ? 'anno' : 'anni'} a ${money(d.wage)} a settimana`,
    sale: [`incasso ${money(d.fee)}`, d.sellOn ? `${d.sellOn}% sulla rivendita` : '', d.club ? `al ${d.club}` : ''].filter(Boolean).join(' · '),
    release: d.releaseCost ? `costo dello svincolo ${money(d.releaseCost)}` : 'senza costi di svincolo',
    loanOut: d.club ? `in prestito al ${d.club}` : 'in prestito',
    return: 'torna in rosa',
  }[d.kind] ?? '';
}

function proposalCard(pr) {
  const v = proposalVerdict(pr);
  const r = pr.rationale ?? {};
  const issues = [...v.errors.map((e) => ['error', `Vincolo: ${e.message}`]), ...v.missing.map((m) => ['warning', `Manca il "nonostante" per: ${m.message}`])];
  return `<article class="card">
    <div class="row" style="justify-content:space-between"><h3>${esc(KIND[pr.kind] ?? pr.kind)}: ${esc(pr.playerName)}</h3><span class="note">proposta del DS, chiesta da ${pr.by === S.uid ? 'te' : esc(nameOf(pr.by))}</span></div>
    <p style="margin:0">${esc(proposalSummary(pr))}</p>
    <p class="note" style="margin:0">${esc(costLine(proposalCost(pr)))}.</p>
    <p style="margin:0"><b>${esc(r.short ?? '')}</b></p>
    ${r.reasons?.length ? `<p class="note" style="margin:0">Perché: ${r.reasons.map((x) => esc(x.text)).join('; ')}</p>` : ''}
    ${r.against?.length ? `<p class="note" style="margin:0">Nonostante: ${r.against.map((x) => esc(x.text)).join('; ')}</p>` : ''}
    ${issues.length ? `<ul class="checks">${issues.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('')}</ul>` : ''}
    <div class="row">
      <button type="button" class="main" data-act="prop-ok" data-id="${esc(pr.id)}"${v.ok && !readOnly() ? '' : ' disabled'}>Registra</button>
      <button type="button" data-act="prop-edit" data-id="${esc(pr.id)}"${dis()}>Modifica</button>
      <button type="button" class="quiet" data-act="prop-no" data-id="${esc(pr.id)}"${dis()}>Scarta</button>
    </div>
  </article>`;
}

function renderDof() {
  const box = $('#v-dof');
  if (!box) return;
  if (!box.firstChild) {
    box.innerHTML = dofSkeleton();
    const chat = $('#dof-chat-box');
    chat.open = localStorage.getItem('dof.chatOpen') === '1';
    chat.addEventListener('toggle', () => {
      localStorage.setItem('dof.chatOpen', chat.open ? '1' : '0');
      if (chat.open) { const list = $('#dof-msgs'); list.scrollTop = list.scrollHeight; }
    });
  }
  const note = S.sample === undefined ? 'Collegamento al DS…'
    : S.sample === null ? 'Il DS non è disponibile in questa vista: apri la pagina su claude.ai con il tuo account.'
    : S.dof.denied ? 'Il DS non è autorizzato: consenti a questa pagina di usare Claude quando te lo chiede, poi riprova.'
    : readOnly() ? 'Puoi solo leggere: per parlare col DS serve un invito da Collaboratore.' : '';
  $('#dof-note').textContent = note;
  $('#dof-note').hidden = !note;
  const pending = S.proposals.filter((p) => p.status === 'pending');
  $('#dof-props').innerHTML = pending.length ? `<h3 style="margin:0">Proposte da confermare (${pending.length})</h3>${pending.map(proposalCard).join('')}` : '';
  renderNotes();
  renderChat();
  const n = S.chat.length;
  $('#dof-chat-count').textContent = n ? `${n} ${n === 1 ? 'messaggio' : 'messaggi'}` : 'nessun messaggio';
  $('#dof-chat-live').hidden = !S.dof.busy;
  $('#dof-send').disabled = S.dof.busy || !S.sample || readOnly();
  $('#dof-stop').hidden = !S.dof.busy;
  for (const b of $$('[data-act=dof-quick]')) b.disabled = S.dof.busy || !S.sample || readOnly();
  $('#dof-bilancio').hidden = !seasonReports().length;
  $('[data-act=standings]', box).disabled = readOnly();
  $('[data-act=paste-convo]', box).disabled = S.dof.busy || !S.sample || readOnly();
  loadNames([...S.chat.map((m) => m.by), ...pending.map((p) => p.by)]);
}

function renderChat() {
  const list = $('#dof-msgs');
  if (!list) return;
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.innerHTML = msgsHTML();
  if (atBottom || S.dof.busy) list.scrollTop = list.scrollHeight;
}

let chatFrame = 0;
const scheduleChat = () => { if (!chatFrame) chatFrame = requestAnimationFrame(() => { chatFrame = 0; renderChat(); }); };

// The tool the DoF calls when a decision is taken: rules first, then a card to confirm.
async function proposeFromDof(input, created, done = []) {
  const r = readProposal(input, S.players, S.candidates);
  if (r.error) return { esito: 'respinta', problema: r.error };
  const pr = r.proposal;
  const v = proposalVerdict(pr);
  if (!v.ok) {
    return {
      esito: 'respinta',
      vincoli_violati: v.errors.map((e) => e.message),
      motivazioni_mancanti: v.missing.map((m) => ({ regola: m.rule, avviso: m.message })),
      ...(v.noReasons ? { problema: 'Serve almeno una ragione.' } : {}),
    };
  }
  const cost = proposalCost(pr);
  // A deal the group already closed in FC: registered at once, with the DoF's rationale (undo is under Decisioni).
  if (input.concluso === true) {
    const ok = SIGNING_KINDS.includes(pr.kind)
      ? await commitSigning(pr.player, pr.op, pr.rationale)
      : player(pr.playerId) ? await commitDecision(player(pr.playerId), pr.d, pr.rationale) : false;
    if (!ok) return { esito: 'non registrata', problema: 'Il salvataggio non è riuscito: riprova o fallo registrare a mano.' };
    done.push({ name: pr.playerName, kind: pr.kind });
    return { esito: 'registrata', effetto_sul_budget: costLine(cost), indicazioni_superate: v.warnings.map((w) => w.message) };
  }
  try {
    const ref = await S.db.collection(`careers/${S.careerId}/proposals`).add(clean({ ...pr, status: 'pending', cost, by: S.uid, at: Date.now() }));
    created.push(ref.id);
  } catch (e) {
    return { esito: 'non salvata', problema: errText(e) };
  }
  return { esito: 'proposta creata: in attesa che un utente la confermi', effetto_sul_budget: costLine(cost), indicazioni_superate: v.warnings.map((w) => w.message) };
}

// shown: what the chat keeps in place of the message, when the message itself is too long to store (a pasted
// conversation): the DoF reads text, the group sees shown.
async function sendToDof(text, { shown } = {}) {
  text = String(text ?? '').trim();
  const display = shown ?? text;
  if (!text || S.dof.busy || !S.sample || readOnly() || !S.career) return;
  const careerId = S.careerId;
  const history = S.chat.slice(-20).map((m) => ({ role: m.role, text: m.text, author: m.role === 'user' ? (m.by === S.uid ? S.myName : S.names[m.by]) || 'Allenatore' : 'DS' }));
  const prompt = buildPrompt({ R, career: S.career, players: S.players, events: S.events, reports: S.reports, candidates: S.candidates, seasons: S.seasons, notes: S.notes, searches: S.searches, history, message: { text, author: S.myName || 'Allenatore' } });
  S.dof.busy = true;
  S.dof.streaming = '';
  S.dof.pendingText = display;
  S.dof.abort = new AbortController();
  $('#dof-text').value = '';
  $('#dof-chat-box').open = true;
  renderDof();
  const created = [];
  const noted = [];
  const done = [];
  const kits = [];
  try {
    await S.db.collection(`careers/${careerId}/chat`).add({ role: 'user', text: display, by: S.uid, at: Date.now() });
    S.dof.pendingText = '';
    const out = await S.sample(prompt, {
      tools: [
        { ...PROPOSAL_TOOL, execute: (input) => proposeFromDof(input, created, done) },
        { ...IDENTIKIT_TOOL, execute: (input) => saveIdentikitFromDof(input, kits) },
        { ...RANKING_TOOL, execute: (input) => saveRankingFromDof(input) },
        { ...NOTEBOOK_TOOL, execute: (input) => saveNotebook(input, noted) },
      ],
      onText: ({ text: t }) => { S.dof.streaming = t; scheduleChat(); },
      signal: S.dof.abort.signal,
      modelTier: 'default',
      cache: false,
    });
    const answer = (out?.text ?? '').trim() || (done.length ? 'Ho registrato l\'operazione.' : created.length ? 'Ho preparato la proposta: confermala qui sopra.' : '');
    if (answer && S.careerId === careerId) {
      await S.db.collection(`careers/${careerId}/chat`).add(clean({ role: 'assistant', text: answer + (out?.truncated ? '\n\n(risposta interrotta: chiedimi di continuare)' : ''), askedBy: S.uid, proposals: created, notes: noted, registered: done, identikits: kits, at: Date.now() }));
    }
  } catch (e) {
    if (e?.name === 'AbortError' || S.dof.abort?.signal.aborted) toast('Risposta del DS interrotta.');
    else if (e?.code === 'not_granted') { S.dof.denied = true; toast('Il DS non è autorizzato su questa pagina.'); }
    else if (e?.code === 'rate_limited') toast('Troppe richieste al DS: riprova tra qualche minuto.');
    else if (e?.code === 'invalid_argument') { S.canWrite = false; toast(errText(e)); }
    else toast('Il DS non ha risposto: riprova.');
    if (S.dof.pendingText && !shown) $('#dof-text').value = text;
  } finally {
    S.dof.busy = false;
    S.dof.streaming = '';
    S.dof.pendingText = '';
    S.dof.abort = null;
    renderDof();
  }
}

async function closeProposal(id, status) {
  if (!id) return;
  try { await S.db.doc(`careers/${S.careerId}/proposals/${id}`).update({ status, closedBy: S.uid, closedAt: Date.now() }); } catch { /* the card stays until someone closes it */ }
}

async function confirmProposal(b) {
  const pr = S.proposals.find((x) => x.id === b.dataset.id);
  if (!pr || pr.status !== 'pending') return;
  const v = proposalVerdict(pr);
  if (!v.ok) { toast(verdictText(v, 'manca la motivazione.')); return; }
  b.disabled = true;
  const ok = SIGNING_KINDS.includes(pr.kind)
    ? await commitSigning(pr.player, pr.op, pr.rationale)
    : await commitDecision(player(pr.playerId), pr.d, pr.rationale);
  if (ok) await closeProposal(pr.id, 'registered');
  else b.disabled = false;
}

function editProposal(b) {
  const pr = S.proposals.find((x) => x.id === b.dataset.id);
  if (!pr) return;
  if (SIGNING_KINDS.includes(pr.kind)) { signingForm(pr, pr.id); return; }
  const p = player(pr.playerId);
  if (p) decisionForm(p, pr, pr.id);
  else toast(`${pr.playerName} non è più in rosa: scarta la proposta.`);
}

// ---------- league table ----------

const TABLE_GPT = `Dalla schermata della classifica di EA SPORTS FC 26 che ti mando, restituiscimi SOLO un CSV, senza altro testo, con separatore punto e virgola e questa intestazione esatta:
Pos;Squadra;G;V;N;P;GF;GS;Pt
Una riga per squadra, nell'ordine della classifica (G giocate, V vinte, N pareggiate, P perse, GF gol fatti, GS gol subiti, Pt punti). Solo numeri nelle colonne numeriche. Se un dato non si legge, lascia la cella vuota: non inventarlo.`;

function standingsForm() {
  const c = S.career;
  openDialog(`${head('Classifica', 'Il DS la riceve in ogni messaggio: mandatela aggiornata prima dell\'analisi di mercato. Quella finale va in "Chiudi la stagione".')}
    ${photoBlock('Foto o screenshot della classifica', 'Claude legge la classifica e la scrive qui sotto.')}
    <div class="grid">${select('s-phase', 'Momento', [['mid', 'Metà stagione'], ['end', 'Fine stagione'], ['other', 'Altro momento']], 'mid')}</div>
    <label for="s-file">File CSV<input type="file" id="s-file" accept=".csv,text/csv,.txt,text/plain"></label>
    <label for="s-text">Oppure incolla la classifica<textarea id="s-text" rows="8" placeholder="Pos;Squadra;G;V;N;P;GF;GS;Pt&#10;1;Club A;23;15;5;3;40;18;50"></textarea></label>
    <p class="note" style="margin:0">Colonne: posizione, squadra, giocate, vinte, pareggiate, perse, GF, GS, punti. Con l'intestazione l'ordine è libero; servono almeno squadra e punti.</p>
    <div class="row"><button type="button" class="quiet" data-act="copy-table-gpt">Copia le istruzioni per ChatGPT</button></div>
    <div id="s-us"></div>
    <div id="s-prev"></div>
    <label for="s-notes">Note per il DS (facoltative)<textarea id="s-notes" rows="2" placeholder="Es. capocannoniere Diarra con 14 gol, Griffiths fuori due mesi"></textarea></label>
    ${check('s-ask', 'Chiedi subito il bilancio al DS', !!S.sample)}
    <div class="foot"><span></span><button type="submit" class="main" id="s-go" disabled>Salva la classifica</button></div>`,
  async () => {
    const table = readStandings(splitCSV(val('s-text')));
    const ourTeam = val('s-team');
    if (!table.length || !ourTeam || readOnly()) return;
    const report = clean({ season: c.season?.number, year: c.season?.year, phase: val('s-phase'), table, ourTeam, notes: val('s-notes') || undefined, by: S.uid, at: Date.now() });
    const ask = $('#s-ask').checked && S.sample;
    let id = null;
    const ok = await run(async () => { id = (await S.db.collection(`careers/${S.careerId}/reports`).add(report)).id; }, 'Classifica salvata.');
    if (!ok) return;
    closeDialog();
    if (!S.reports.some((r) => r.id === id)) S.reports = [{ ...report, id }, ...S.reports];
    if (ask) sendToDof(QUICK.bilancio);
  },
  () => {
    const table = readStandings(splitCSV(val('s-text')));
    const names = table.map((r) => r.team);
    const box = $('#s-us');
    if (box.dataset.names !== names.join('|')) {
      const cur = $('#s-team')?.value;
      const pick = names.includes(cur) ? cur : findTeam(table, c.club)?.team ?? '';
      box.dataset.names = names.join('|');
      box.innerHTML = names.length ? select('s-team', 'La nostra squadra', [['', '– scegli –'], ...names.map((n) => [n, n])], pick) : '';
    }
    const us = val('s-team');
    $('#s-go').disabled = !table.length || !us || readOnly();
    $('#s-prev').innerHTML = table.length
      ? `<div class="scroll"><table><thead><tr><th>Pos</th><th>Squadra</th><th>G</th><th>V-N-P</th><th>GF</th><th>GS</th><th>Pt</th></tr></thead><tbody>${table.map((r) => `<tr${r.team === us ? ' class="us"' : ''}><td>${esc(r.pos)}</td><td>${esc(r.team)}${r.team === us ? '<span class="tag">noi</span>' : ''}</td><td>${esc(r.played ?? '')}</td><td>${[r.won, r.drawn, r.lost].every((x) => x != null) ? `${r.won}-${r.drawn}-${r.lost}` : ''}</td><td>${esc(r.gf ?? '')}</td><td>${esc(r.ga ?? '')}</td><td><b>${esc(r.pts)}</b></td></tr>`).join('')}</tbody></table></div>`
      : (val('s-text') ? '<p class="note">Nessuna riga valida: ogni riga deve avere almeno squadra e punti.</p>' : '');
  });
  $('#s-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) { toast('File troppo grande per una classifica.'); return; }
    $('#s-text').value = await file.text();
    onInput?.($('#f'));
  });
  wirePhotoReader(TABLE_GPT, 1, (csv) => {
    $('#s-text').value = csv;
    onInput?.($('#f'));
    const n = readStandings(splitCSV(csv)).length;
    return n ? `Lette ${plural(n, 'squadra', 'squadre')}: controlla punti e gol, poi scegli la tua squadra.` : 'Nella foto non ho trovato una classifica leggibile.';
  });
}

// ---------- import: CSV file or pasted table ----------

const norm = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const HEADERS = {
  name: ['nome', 'giocatore', 'name', 'player'], position: ['ruolo', 'pos', 'posizione', 'position'],
  altPositions: ['ruoli alternativi', 'altri ruoli', 'ruoli', 'alt', 'alternative positions'], age: ['eta', 'age'],
  ovr: ['ovr', 'overall', 'val'], potential: ['pot', 'potenziale', 'potential'],
  nationality: ['naz', 'nazionalita', 'nation', 'nationality'], wage: ['ingaggio', 'stipendio', 'stip.', 'stip', 'wage'],
  value: ['valore', 'valore di mercato', 'value', 'market value'], contractUntil: ['contratto', 'scadenza', 'contract'], contractLeft: ['durata', 'durata contratto', 'durata residua'],
  height: ['altezza', 'alt.', 'height'], foot: ['piede', 'foot'],
  playStyles: ['playstyles', 'playstyle', 'play styles', 'stili di gioco', 'stili'],
  apps: ['presenze', 'pres', 'partite', 'pg', 'apps', 'appearances'], goals: ['gol', 'reti', 'goals'], assists: ['assist', 'ass', 'assists'],
  rating: ['voto', 'voto medio', 'media voto', 'rating', 'avg rating'], cleanSheets: ['porta inviolata', 'porte inviolate', 'clean sheet', 'clean sheets', 'cs'],
  totPac: ['tot vel', 'tot velocita'], totSho: ['tot tir', 'tot tiro'], totPas: ['tot pas', 'tot passaggi'], totDri: ['tot dri', 'tot dribbling'], totDef: ['tot dif', 'tot difesa'], totPhy: ['tot fis', 'tot fisico'],
  askingFee: ['prezzo', 'prezzo richiesto', 'costo', 'cartellino', 'asking price', 'fee'], fromClub: ['club', 'squadra', 'team'], fromLeague: ['campionato', 'lega', 'league'],
};
const ATTR_BY_KEY = { ...Object.fromEntries(Object.entries(ATTR_ALIASES).map(([k, a]) => [norm(k), a])), ...Object.fromEntries(ATTRS.map((a) => [norm(a), a])) };
const DEFAULT_COLS = ['name', 'position', 'age', 'ovr', 'potential', 'nationality', 'wage', 'contractUntil', 'height', 'foot'];
const CSV_TEMPLATE = 'Nome;Ruolo;Ruoli alternativi;Età;OVR;Potenziale;Nazionalità;Ingaggio;Valore;Durata;Altezza;Piede;VSc;For;PasC;Fin\nMario Rossi;DC;CDC;27;67;70;ENG;6500;900000;2a 11m;188;Destro;68;74;71;40';
const GPT_PROMPT = `Dalle immagini che ti mando (foto o screenshot delle schermate della rosa in EA SPORTS FC 26) estrai i dati di ogni giocatore e restituiscimi SOLO un CSV, senza altro testo, con separatore punto e virgola e questa intestazione, seguita dalle colonne degli attributi:
Nome;Ruolo;Ruoli alternativi;Età;OVR;Potenziale;Nazionalità;Ingaggio;Valore;Durata;Altezza;Piede;PlayStyles;Presenze;Gol;Assist;Voto medio;Porta inviolata;Tot Vel;Tot Tir;Tot Pas;Tot Dri;Tot Dif;Tot Fis
Regole:
${PHOTO_COMMON}
${SQUAD_SCREENS}`;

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
// Remaining contract as the game shows it ("1a 11m"): contracts end in June, so from the season's start year
// the end year is start + years, plus one if there are months left (works for both windows).
function parseLeft(s) {
  const t = String(s ?? '').toLowerCase();
  const y = t.match(/(\d+)\s*a/);
  const m = t.match(/(\d+)\s*m/);
  if (!y && !m) return null;
  const start = S.career?.season?.year ?? new Date().getFullYear();
  return start + Number(y?.[1] ?? 0) + (Number(m?.[1] ?? 0) > 0 ? 1 : 0);
}
const parseYear = (s) => { const m = String(s ?? '').match(/(19|20)\d{2}/g); return m ? Number(m[m.length - 1]) : null; };
function parseHeight(s) {
  const h = parseFloat(String(s ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
  if (Number.isNaN(h)) return null;
  return Math.round(h < 3 ? h * 100 : h);
}
const parsePos = (s) => { const p = String(s ?? '').trim().toUpperCase(); return POSITIONS.includes(p) ? p : (EN_POS[p] ?? p); };

const dropEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ''));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The six summaries read on screen (only to check the attributes: never saved).
const FACE_COLS = { totPac: 'Velocità', totSho: 'Tiro', totPas: 'Passaggi', totDri: 'Dribbling', totDef: 'Difesa', totPhy: 'Fisico' };
// The season's numbers (presenze, gol, assist, voto medio, porte inviolate): saved with the season they belong to.
function statsOf(o) {
  const rating = o.rating != null && o.rating !== '' ? parseFloat(String(o.rating).replace(',', '.')) : null;
  const st = { apps: parseInt10(o.apps), goals: parseInt10(o.goals), assists: parseInt10(o.assists), cleanSheets: parseInt10(o.cleanSheets), rating: Number.isFinite(rating) ? rating : null };
  for (const k of Object.keys(st)) if (st[k] == null) delete st[k];
  return Object.keys(st).length ? st : undefined;
}

function facesOf(o) {
  const f = {};
  for (const [k, stat] of Object.entries(FACE_COLS)) { const v = parseInt10(o[k]); if (v != null) f[stat] = v; }
  return Object.keys(f).length ? f : undefined;
}

// How sure the import is of what was read: every attribute there, and the summaries adding up.
const OUTFIELD_ATTRS = Object.keys(ATTR_ABBR).filter((a) => !ROLE_ATTRS.POR.includes(a));
function readingCheck(p) {
  const known = Object.keys(p.attributes ?? {});
  if (!known.length) return { warn: false, html: '<span class="note">solo dati base</span>' };
  const gk = p.position === 'POR';
  const missing = (gk ? ROLE_ATTRS.POR : OUTFIELD_ATTRS).filter((a) => p.attributes[a] == null);
  const { bad } = gk ? { bad: [] } : faceCheck(p.attributes, p.faces ?? {});
  const parts = [
    ...bad.map((b) => `${b.stat} ${b.read}, dai dettagli ${b.computed}`),
    ...(missing.length ? [missing.length > 4 ? `mancano ${missing.length} attributi` : `manca ${missing.map((a) => ATTR_ABBR[a] ?? a).join(', ')}`] : []),
  ];
  return parts.length
    ? { warn: true, html: `<span class="down">${esc(parts.join(' · '))}</span>` }
    : { warn: false, html: `<span class="up">ok${p.faces && !gk ? ', medie tornano' : ''}</span>` };
}
const checkNote = (list) => {
  const n = list.filter((p) => readingCheck(p).warn).length;
  return n ? `<p class="note" style="margin:0 0 6px"><span class="down">${plural(n, 'giocatore da ricontrollare', 'giocatori da ricontrollare')}</span>: guarda la colonna Lettura, correggi i numeri nel testo e l'anteprima si aggiorna.</p>` : '';
};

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
      altPositions: o.altPositions ? String(o.altPositions).split(/[,/ ·]+/).map(parsePos).filter((x) => x && x !== parsePos(o.position)).join(', ') || undefined : undefined,
      age: parseInt10(o.age), ovr: parseInt10(o.ovr), potential: parseInt10(o.potential),
      nationality: o.nationality ? String(o.nationality).trim().toUpperCase() : undefined,
      wage: parseMoney(o.wage), value: parseMoney(o.value), contractUntil: parseYear(o.contractUntil) ?? parseLeft(o.contractLeft),
      height: parseHeight(o.height), foot: o.foot ? (/^(sin|left|s$|l$)/i.test(o.foot) ? 'Sinistro' : 'Destro') : undefined,
      askingFee: parseMoney(o.askingFee), fromClub: o.fromClub, fromLeague: o.fromLeague,
      playStyles: o.playStyles ? parsePlayStyles(o.playStyles) : undefined,
      attributes,
      faces: facesOf(o),
      stats: statsOf(o),
    });
  }).filter((p) => p.name && p.age != null);
}

async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); } catch { toast('Copia non riuscita: seleziona il testo e copialo a mano.'); }
}

// ---------- reading FC screenshots ----------
// The photos go to Claude (on the viewer's account) with the same instructions given for ChatGPT; the CSV it writes
// lands in the dialog's text box, so the usual preview is the check. More photos than one call takes are read in
// turns, and the rows of the same player are merged.

function photoBlock(title = 'Foto o screenshot delle schermate di FC', hint = 'Claude legge le schermate e scrive il CSV qui sotto.') {
  return `<div id="t-photo" hidden>
    <label for="t-photos">${esc(title)}<input type="file" id="t-photos" accept="image/jpeg,image/png,image/webp,image/gif" multiple></label>
    <div class="row" style="align-items:center"><button type="button" id="t-read" disabled>Leggi le foto</button><span class="note" id="t-photo-note" style="flex:1 1 16em">${esc(hint)}</span></div>
    <p class="note" style="margin:0">Inquadra solo il televisore, il più dritto possibile: i numeri piccoli sono quelli che si sbagliano. Gli screenshot della PS5 si leggono meglio delle foto. Ingaggio, valore e contratto non sono in queste schermate: aggiornando un giocatore restano quelli già salvati.</p>
  </div>`;
}

// `group`: photos per player (2 for the squad screens, 3 for the market ones), so a player's photos travel together.
// `into`: where the CSV goes; by default the dialog's text box, with its preview.
function wirePhotoReader(instructions, group = 1, into = null) {
  const box = $('#t-photo');
  if (!box || !S.sample?.limits) return;
  S.sample.limits().then((l) => {
    if (!l?.images || !document.contains(box)) return;
    S.photoMax = l.images.maxCount;
    if (l.images.mediaTypes?.length) $('#t-photos').accept = l.images.mediaTypes.join(',');
    box.hidden = false;
  }, () => {});
  const btn = $('#t-read');
  const note = $('#t-photo-note');
  const idle = () => {
    const n = $('#t-photos').files?.length ?? 0;
    btn.textContent = n ? `Leggi ${n} foto` : 'Leggi le foto';
    btn.disabled = !n || readOnly();
  };
  let ctl = null;
  $('#t-photos').addEventListener('change', idle);
  btn.addEventListener('click', async () => {
    if (ctl) { ctl.abort(); return; }
    const files = [...($('#t-photos').files ?? [])];
    if (!files.length) return;
    const cap = Math.max(1, S.photoMax || 6);
    const max = cap >= group ? cap - (cap % group) : cap;
    ctl = new AbortController();
    btn.textContent = 'Ferma';
    let csv = into ? '' : val('t-text').trim();
    try {
      for (let i = 0; i < files.length; i += max) {
        const chunk = files.slice(i, i + max);
        note.textContent = files.length > max ? `Leggo le foto ${i + 1}-${i + chunk.length} di ${files.length}…` : 'Leggo le foto…';
        const { text } = await S.sample(`${instructions}

Le immagini allegate sono ${chunk.length}. Rispondi solo con il CSV.`, { images: chunk, signal: ctl.signal, modelTier: 'default' });
        csv = mergeCSV(csv, csvFromReply(text));
        if (!into) { $('#t-text').value = csv; onInput?.($('#f')); }
      }
      const rows = Math.max(0, splitCSV(csv).length - 1);
      note.textContent = into ? into(csv) : `Fatto: ${plural(rows, 'riga', 'righe')} nel CSV. Controlla l'anteprima: un numero letto male da una foto falsa i calcoli.`;
    } catch (e) {
      note.textContent = {
        cancelled: 'Lettura fermata: quello che era già stato letto resta qui sotto.',
        image_rejected: 'Una foto non è stata accettata (formato o dimensioni): prova con un\'altra.',
        rate_limited: 'Troppe richieste, o limite di utilizzo raggiunto: riprova più tardi.',
        refused: 'Claude non ha letto queste foto: prova con altre schermate.',
        not_granted: 'Claude non è autorizzato su questa pagina.',
        images_unavailable: 'In questa vista non si possono mandare immagini.',
      }[e?.code] ?? 'Lettura non riuscita: riprova.';
    } finally {
      ctl = null;
      idle();
    }
  });
}

// Claude's answer may wrap the CSV in a code block or add a sentence: keep the CSV lines only.
function csvFromReply(text) {
  const fence = String(text ?? '').match(/```[a-z]*\s*\n([\s\S]*?)```/i);
  return (fence ? fence[1] : String(text ?? '')).split(/\r?\n/).filter((l) => l.includes(';')).join('\n');
}

// Two CSVs with a header into one: the union of the columns, one row per player (the first value read wins).
function mergeCSV(a, b) {
  const parts = [splitCSV(a), splitCSV(b)].filter((t) => t.length);
  if (!parts.length) return '';
  const cols = [...parts[0][0]];
  for (const t of parts.slice(1)) for (const h of t[0]) if (!cols.some((c) => norm(c) === norm(h))) cols.push(h);
  const nameCol = cols.findIndex((c) => HEADERS.name.includes(norm(c)));
  const rows = [];
  // Every row goes through the merge, those of one answer too: Claude may write one row per screen of a player.
  for (const [head, ...body] of parts) {
    const at = head.map((h) => cols.findIndex((c) => norm(c) === norm(h)));
    for (const r of body) {
      const row = cols.map(() => '');
      r.forEach((v, i) => { if (at[i] >= 0) row[at[i]] = v; });
      const name = nameCol >= 0 ? row[nameCol] : '';
      const old = name && rows.find((o) => namesMatch(o[nameCol], name));
      if (!old) { rows.push(row); continue; }
      row.forEach((v, i) => { if (v && !old[i]) old[i] = v; });
      if (name.length > old[nameCol].length) old[nameCol] = name; // the fuller spelling: L. Rossi over ROSSI
    }
  }
  const cell = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [cols, ...rows].map((r) => r.map(cell).join(';')).join('\n');
}

function importForm() {
  const squad = active();
  const existing = { has: (name) => !!matchByName(squad, name), get: (name) => matchByName(squad, name) };
  openDialog(`${head('Importa la rosa', 'Dalle foto delle schermate di FC, da un file CSV o incollando righe copiate da un foglio di calcolo.')}
    ${photoBlock()}
    <label for="t-file">File CSV<input type="file" id="t-file" accept=".csv,text/csv,.txt,text/plain"></label>
    <label for="t-text">Oppure incolla le righe<textarea id="t-text" rows="7" placeholder="${esc(CSV_TEMPLATE)}"></textarea></label>
    <p class="note" style="margin:0">Separatore: punto e virgola, virgola o tabulazione. Con l'intestazione l'ordine delle colonne è libero e le colonne con il nome di un attributo (es. Passaggio corto) finiscono nella scheda. Ruoli anche in inglese (CB, ST…).</p>
    <div class="row">
      <button type="button" class="quiet" data-act="copy-template">Copia il modello CSV</button>
      <button type="button" class="quiet" data-act="copy-gpt">Copia le istruzioni per ChatGPT</button>
    </div>
    <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="t-update" style="width:22px;min-height:22px" checked> Aggiorna i giocatori già in rosa con lo stesso nome (OVR, ingaggio, attributi…), invece di saltarli</label>
    <div id="t-prev"></div>
    <div class="foot"><span class="note">Controlla l'anteprima: un OVR letto male falsa tutti i calcoli.</span><button type="submit" class="main" id="t-go" disabled>Importa</button></div>`,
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
        go.textContent = `Importo ${i + 1} di ${list.length}…`;
        const old = existing.get(p.name);
        if (old && !update) { skipped++; continue; }
        delete p.faces;
        if (p.stats) p.stats = { ...p.stats, season: S.career.season?.number, at: Date.now() };
        if (old) {
          // The name stays as saved: the photos may spell it differently ("Leo Rossi" for "L. Rossi").
          await S.db.doc(`careers/${S.careerId}/players/${old.id}`).update(clean({ ...p, name: old.name, attributes: { ...(old.attributes ?? {}), ...p.attributes }, updatedAt: Date.now() }));
          updated++;
        } else {
          await S.db.collection(`careers/${S.careerId}/players`).add(clean({ ...p, status: 'active', addedAs: 'squad', createdAt: Date.now(), by: S.uid }));
          added++;
        }
      }
    });
    if (ok) {
      toast([added && plural(added, 'aggiunto', 'aggiunti'), updated && plural(updated, 'aggiornato', 'aggiornati'), skipped && `${plural(skipped, 'saltato', 'saltati')} perché già in rosa`].filter(Boolean).join(', ') + '.');
      closeDialog();
    }
  },
  () => {
    const list = parseTable(val('t-text'));
    const update = $('#t-update').checked;
    const go = $('#t-go');
    const isOld = (p) => existing.has(p.name);
    const nNew = list.filter((p) => !isOld(p)).length;
    const nOld = list.length - nNew;
    go.disabled = !list.length || readOnly() || (!update && !nNew);
    go.textContent = list.length ? `Importa ${update ? list.length : nNew} giocatori` : 'Importa';
    $('#t-prev').innerHTML = list.length
      ? `${checkNote(list)}${nNew && nOld ? `<p class="note" style="margin:0 0 6px"><span class="down">${plural(nNew, 'giocatore non è', 'giocatori non sono')} in rosa</span>: se ${nNew === 1 ? 'è un acquisto nuovo registralo' : 'sono acquisti nuovi registrali'} con "Nuovo acquisto" (c'è anche lì "Compila dalle foto"), così ${nNew === 1 ? 'passa' : 'passano'} da budget, controlli e motivazione. Qui ${nNew === 1 ? 'verrebbe aggiunto' : 'verrebbero aggiunti'} come già in rosa.</p>` : ''}<p class="note" style="margin:0 0 6px">${plural(nNew, 'nuovo', 'nuovi')}${nOld ? `, ${nOld} già in rosa (${update ? 'aggiorno solo i campi presenti nel file' : 'li salto'})` : ''}.</p>
        <div class="scroll"><table class="stack"><thead><tr><th>Nome</th><th>Ruolo</th><th>Età</th><th>OVR / POT</th><th>Naz</th><th>Ingaggio</th><th>Contratto</th><th>Lettura</th></tr></thead><tbody>${list.slice(0, 40).map((p) => `<tr><td>${esc(p.name)}${isOld(p) ? '<span class="tag">già in rosa</span>' : ''}</td><td>${esc(p.position)}</td><td>${esc(p.age)}</td><td>${esc(p.ovr ?? '–')}${p.potential ? ` / ${esc(p.potential)}` : ''}</td><td>${esc(p.nationality ?? '')}</td><td>${money(p.wage)}</td><td>${esc(p.contractUntil ?? '')}</td><td>${readingCheck(p).html}</td></tr>`).join('')}</tbody></table></div>${list.length > 40 ? `<p class="note">…e altri ${list.length - 40}.</p>` : ''}`
      : (val('t-text') ? '<p class="note">Nessuna riga valida: servono almeno nome ed età.</p>' : '');
  });
  $('#t-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) { toast('File troppo grande: un CSV della rosa pesa pochi KB.'); return; }
    $('#t-text').value = await file.text();
    onInput?.($('#f'));
  });
  wirePhotoReader(GPT_PROMPT, 2);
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
  'copy-template': () => copyText(CSV_TEMPLATE, 'Modello CSV copiato.'),
  'copy-gpt': () => copyText(GPT_PROMPT, 'Istruzioni copiate: incollale in ChatGPT insieme alle schermate.'),
  'copy-table-gpt': () => copyText(TABLE_GPT, 'Istruzioni copiate: incollale in ChatGPT insieme alla schermata della classifica.'),
  standings: () => standingsForm(),
  player: (b) => { const p = player(b.dataset.id); if (p) squadForm(p); },
  decide: (b) => { const p = player(b.dataset.id); if (p) decisionForm(p); },
  delete: async (b) => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Conferma: elimina la scheda'; return; }
    const p = player(b.dataset.id);
    if (p && await run(() => S.db.doc(`careers/${S.careerId}/players/${p.id}`).delete(), `${p.name} eliminato.`)) closeDialog();
  },
  'del-line': (b) => { b.closest('.line').remove(); onInput?.($('#f')); },
  'add-attr': () => $('#attrs').insertAdjacentHTML('beforeend', attrLine()),
  'suggest-attrs': () => {
    const have = new Set($$('#attrs [data-k=name]').map((i) => i.value.trim()));
    for (const a of ROLE_ATTRS[val('p-pos')] ?? []) if (!have.has(a)) $('#attrs').insertAdjacentHTML('beforeend', attrLine(a));
  },
  'add-reason': () => $('#reasons').insertAdjacentHTML('beforeend', reasonLine()),
  'add-against': () => $('#against').insertAdjacentHTML('beforeend', againstLine()),
  'dof-quick': (b) => sendToDof(QUICK[b.dataset.q]),
  'dof-stop': () => S.dof.abort?.abort(),
  'prop-ok': (b) => confirmProposal(b),
  'prop-edit': (b) => editProposal(b),
  'prop-no': async (b) => { b.disabled = true; await closeProposal(b.dataset.id, 'discarded'); },
  'cand-new': () => candidateForm(),
  'cand-import': () => candidateImportForm(),
  'cand-ask': () => sendToDof(QUICK.mercato),
  'identikit-ask': () => S.career && identikitAskForm(),
  'identikit-copy': (b) => { const s = S.searches.find((x) => x.id === b.dataset.id); if (s?.identikit) copyText(identikitText(s), 'Identikit copiato: incollalo nel gruppo.'); },
  cand: (b) => { const x = candidate(b.dataset.id); if (x) candidateCard(x); },
  'cand-edit': (b) => { const x = candidate(b.dataset.id); if (x) candidateForm(x); },
  'search-close': async (b) => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Conferma: chiudi e scarta i profili'; return; }
    b.disabled = true;
    if (await closeSearch(b.dataset.id)) toast('Ricerca chiusa senza acquisti.');
  },
  'cand-status': async (b) => { b.disabled = true; if (await setCandidateStatus(b.dataset.id, b.dataset.status)) closeDialog(); },
  'cand-delete': async (b) => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Conferma: elimina il candidato'; return; }
    const x = candidate(b.dataset.id);
    if (x && await run(() => S.db.doc(`careers/${S.careerId}/candidates/${x.id}`).delete(), `${x.name} eliminato dai candidati.`)) closeDialog();
  },
  'copy-cand-gpt': () => copyText(CAND_GPT, 'Istruzioni copiate: incollale in ChatGPT insieme alle schermate dei candidati.'),
  'window-close': () => windowCloseForm(),
  undo: async (b) => {
    const e = S.events.find((x) => x.id === b.dataset.id);
    if (!e) return;
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = `Conferma: annulla ${(KIND[e.kind] ?? e.kind).toLowerCase()}`; return; }
    b.disabled = true;
    await undoEvent(e);
  },
  'season-close': () => S.career && seasonCloseForm(),
  sort: (b) => setSquadSort(b.dataset.key),
  'note-close': async (b) => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Conferma: chiudi la nota'; return; }
    b.disabled = true;
    await run(() => S.db.doc(`careers/${S.careerId}/notes/${b.dataset.id}`).update({ status: 'closed', outcome: `chiusa a mano da ${S.myName || 'un membro'}`, closedAt: Date.now() }), 'Nota chiusa.');
  },
  'backup-export': (b) => exportBackup(b),
  'backup-import': () => importBackupForm(),
  'paste-convo': () => pasteConversationForm(),
  'compose-short': () => composeShort($('#p-name') ? val('p-name') : dlg.dataset.player),
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  if (b.tagName === 'TR' && e.target.closest('button,a')) return;
  ACTIONS[b.dataset.act]?.(b, e);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches?.('tr[data-act]')) ACTIONS[e.target.dataset.act]?.(e.target);
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'dof-form') return;
  e.preventDefault();
  sendToDof($('#dof-text').value);
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'dof-text' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    sendToDof(e.target.value);
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'career-select') { selectCareer(e.target.value); render(); }
  if (e.target.id === 'squad-sort') setSquadSort(e.target.value, SQUAD_SORT[e.target.value].dir);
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
dlg.addEventListener('close', () => { onSubmit = null; onInput = null; document.body.append($('#toast')); });
