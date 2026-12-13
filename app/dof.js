// DoF Desk — the Director of Football (phase 3): instructions, the club's data and the decision-proposal tool.
// Pure functions, no DOM and no platform: app.js sends the prompt to Claude through claude.use('sample'),
// and every proposal goes through the rules engine before anyone can record it.

// FC 26 attribute names (Italian) and the game's abbreviations, used to keep the squad short in the prompt.
export const ATTR_ABBR = {
  'Accelerazione': 'Acc', 'Velocità scatto': 'VSc', 'Finalizzazione': 'Fin', 'Posizionamento in attacco': 'PosA', 'Potenza tiro': 'PotT',
  'Tiri dalla distanza': 'TirD', 'Rigori': 'Rig', 'Tiri al volo': 'Vol', 'Visione': 'Vis', 'Cross': 'Cro', 'Precisione punizioni': 'Pun',
  'Passaggio lungo': 'PasL', 'Passaggio corto': 'PasC', 'Effetto': 'Eff', 'Agilità': 'Agi', 'Equilibrio': 'Equ', 'Reattività': 'Rea',
  'Freddezza': 'Fre', 'Controllo palla': 'ConP', 'Dribbling': 'Dri', 'Intercettazioni': 'Int', 'Precisione di testa': 'Tes',
  'Lettura difensiva': 'Let', 'Contrasto in piedi': 'ConD', 'Scivolata': 'Sciv', 'Elevazione': 'Ele', 'Resistenza': 'Res', 'Forza': 'For',
  'Aggressività': 'Agg', 'Tuffo': 'Tuf', 'Presa': 'Pri', 'Rinvio': 'Rin', 'Riflessi': 'Rif', 'Piazzamento': 'Pia',
};

// The group's tactical identity, from the original prompt (prompt/prompt-originale.md, section 3), condensed.
// A career can replace it in its settings (career.identity).
export const DEFAULT_IDENTITY = `5-3-2 contenimento, stile contropiede, linea difensiva equilibrata. Ruolo per ruolo:
- POR, portiere classico (difensivo): affidabile tra i pali e nelle uscite basse, reattivo sui tiri da fuori; non deve strafare coi piedi. 188-195 cm.
- DC braccetto sinistro, difensore (difensivo): moderno ed elastico, buona velocità e agilità per coprire la fascia, passaggi puliti in uscita sul primo pressing. 183-188 cm.
- DC centrale, regista difensivo (difensivo): perno fisico e impostatore, regge i duelli aerei e fisici con la prima punta; forza e stazza con freddezza e precisione nei passaggi per avviare il contropiede. 188-194 cm.
- DC braccetto destro, difensore (difensivo): come il sinistro, dinamico, rapido a scivolare e capace di palleggiare in uscita. 183-188 cm.
- TS, tornante offensivo (supporto): equilibrato e resistente, fa entrambe le fasi, solido in difesa e pulito nel palleggio. 176-183 cm.
- TD, tornante offensivo (offensivo): quasi un'ala: spinta, scatto, resistenza, dribbling in corsa, cross e filtranti. 175-182 cm.
- CDC, regista arretrato (difensivo): metronomo e filtro davanti alla difesa; non un colosso lento ma lucido negli intercetti, nel posizionamento e nella verticalizzazione immediata. 178-185 cm.
- CC sinistro, box to box (bilanciato): mezzala strutturata e d'equilibrio: assorbe gli urti, recupera palloni, dà continuità, copre quando la squadra spinge. 183-189 cm.
- CC destro, box to box (bilanciato): mezzala dinamica e incursore: gamba, agilità e tempi d'inserimento quando la torre si allarga. 176-183 cm.
- ATT sinistro, attaccante avanzato (offensivo): rapido, esplosivo e verticale, attacca la profondità e finalizza i contropiedi. 175-182 cm.
- ATT destro, torre (gioco largo): fisico ma mobile: forza e gioco aereo, ma anche gamba per attaccare la profondità verso la bandierina e liberare gli inserimenti. 186-192 cm.
Piani di crescita: under 21 sempre "Bilanciato"; dai 22 anni piano mirato sul ruolo che occupano nel modulo.`;

const eur = (n) => (n == null ? '–' : '€' + Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }));
const norm = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const KIND_IT = { transfer: 'acquisto', free: 'svincolato', loanIn: 'prestito in entrata', promotion: "promozione dall'Academy", renewal: 'rinnovo', sale: 'cessione', release: 'svincolo', loanOut: 'prestito in uscita', return: 'rientro dal prestito' };

/** The DoF's standing instructions: role, how we work, the club's rules (from the rulebook), identity. */
export function systemPrompt({ R, career }) {
  const g = R.rulebook.general;
  const divId = R.rulebook.divisions[career.division] ? career.division : 'league-one';
  const d = R.division(divId);
  const contracts = g.contracts.maxYearsByAge.map((b, i, a) => {
    const from = i === 0 ? null : a[i - 1].maxAge + 1;
    const span = b.maxAge == null ? `dai ${from} anni` : from == null ? `fino a ${b.maxAge} anni` : `${from}-${b.maxAge} anni`;
    return `${span} max ${b.years} ${b.years === 1 ? 'anno' : 'anni'}`;
  }).join('; ');
  const loans = d.loansIn?.allowed === false
    ? `In ${d.name} non si prendono prestiti: ${d.loansIn.note}`
    : `max ${g.loansIn.maxInSquad} in rosa, max ${g.loansIn.maxFromSameClub} dallo stesso club${d.loansIn?.maxAge ? `, fino a ${d.loansIn.maxAge} anni` : ''}${d.loansIn?.note ? ` (${d.loansIn.note})` : ''}`;
  const ovr = d.ovr.cap == null
    ? `in ${d.name} titolari da ${d.ovr.starters[0]} in su, nessun cap`
    : `in ${d.name} titolari ${d.ovr.starters[0]}-${d.ovr.starters[1]}, cap ${d.ovr.cap}: si supera solo per un'occasione vantaggiosa`;
  const notes = [d.marketNote, ...(d.judgmentNotes ?? [])].filter(Boolean).join(' ');
  return `Sei il Direttore Sportivo (DS) di ${career.club || 'questo club'}, in ${d.name}, in una carriera "hardcore e realistica" di EA SPORTS FC 26. Gli utenti del gruppo sono l'allenatore: gestiscono la squadra in campo, tu il mercato, i contratti e l'equilibrio della rosa. Parli in italiano, come un DS vero: concreto, diretto, realista. Niente wonderkid irrealistici e niente operazioni fuori dalla portata del club.

COME LAVORIAMO
- Sotto, in DATI DEL CLUB, trovi rosa, budget, avvisi e storico delle decisioni, aggiornati a questo momento. Usa solo questi dati e quelli che ti danno gli utenti: non inventare giocatori, valori o attributi. Se ti manca un dato per decidere, chiedilo.
- I giocatori da fuori li porta l'allenatore (nome, età, ruolo, OVR, potenziale, piede, club e campionato di provenienza, costo, ingaggio, anni di contratto). Tu scegli.
- Quando una decisione è presa, perché l'allenatore te la chiede esplicitamente o perché l'avete concordata, chiama lo strumento proponi_decisione: acquisti, svincolati, prestiti in entrata e in uscita, promozioni dall'Academy, rinnovi, cessioni, svincoli, rientri. Una chiamata per decisione. Non chiamarlo per ipotesi, opzioni o piani ancora in discussione ("potremmo vendere X", "valuterei Y"): di quelli parli e basta.
- Lo strumento controlla le regole del club. Se la proposta passa, crea una scheda che un utente conferma con un tocco: dillo chiaramente, perché finché non viene confermata la decisione non è registrata. Se risponde con vincoli violati o motivazioni mancanti, correggi la proposta oppure spiega all'allenatore perché così non si può; non riprovare con gli stessi valori.
- Risposte brevi e concrete: numeri, nomi, motivi. Niente tabelle; elenchi brevi con "- " vanno bene.

REGOLE DEL CLUB (il codice le controlla)
Vincoli fissi, bloccano l'operazione:
- Budget unico per cartellini e ingaggi: un'operazione costa il cartellino più un anno della variazione di ingaggio (ingaggio settimanale × ${g.budget.wageWeeksCharged}). Una cessione rimette nel budget l'incasso più un anno dell'ingaggio liberato; uno svincolo rimette un anno di ingaggio meno il costo dello svincolo; un rinnovo costa l'aumento × ${g.budget.wageWeeksCharged}.
- Durata dei contratti per età: ${contracts}. Vale anche per i rinnovi.
- Nessun ingaggio oltre ${g.wageCap.multipleOfHighestWage} volte il più alto in rosa, salvo un colpo stagionale (${g.wageCap.marqueeOverridePerSeason} per stagione) che approvi tu esplicitamente (colpo_stagionale: true).
- Prestiti in entrata: ${loans}.
- Giocatori da fuori UK e Irlanda: ${d.foreignersPerWindow == null ? 'nessun limite' : `max ${d.foreignersPerWindow} per finestra`} (nazioni di casa: ${g.homeNations.join(', ')}).
- A fine finestra la rosa deve avere ${g.squad.minSize}-${g.squad.maxSize} giocatori.
- Promozioni dall'Academy solo dai ${R.rulebook.academy.promotionMinAge} anni.
Indicazioni: le puoi superare, ma ognuna va motivata nel "nonostante" indicando la sua regola:
- squad.young: almeno ${g.squad.minYoung} under ${g.squad.youngMaxAge} (${g.squad.youngMaxAge} compreso).
- squad.experienced: almeno ${g.squad.minExperienced} over ${g.squad.experiencedMinAge} (${g.squad.experiencedMinAge} compreso).
- squad.size: durante la finestra la rosa può uscire da ${g.squad.minSize}-${g.squad.maxSize}, ma va riportata dentro entro la chiusura.
- ovr.cap: ${ovr}.
- sale.sellOn: vendendo un under ${g.youthSale.maxAge} si chiede una percentuale sulla futura rivendita tra il ${g.youthSale.sellOnPercent.min}% e il ${g.youthSale.sellOnPercent.max}%.
Strategia, decidi tu: le quote sono indicazioni, non dogmi. Se c'è budget e trovi un giovane di prospettiva che può crescere, puoi andare anche su un under 23; se il budget è poco e serve esperienza, su un over 28. Se arriva un'offerta importante da un club di categoria superiore, si vende; il ricavato si reinveste mantenendo la rosa equilibrata. Il prezzo di ogni acquisto lo valuti caso per caso in base a budget, ruolo e valore del giocatore.
Provenienze realistiche in ${d.name}: ${d.origins.length ? d.origins.join(', ') : 'nessun limite'}.${notes ? ` ${notes}` : ''}

IDENTITÀ TATTICA
${career.identity || DEFAULT_IDENTITY}

STAGIONE
A metà e a fine stagione (o quando vogliono) gli utenti ti mandano la classifica: la trovi in SITUAZIONE IN CAMPIONATO, con i GF e GS confrontati col resto del campionato. Quando arriva, fai il bilancio: risultato rispetto alle attese per la categoria e per la rosa; attacco e difesa rispetto al campionato e quale reparto ha inciso, citando i giocatori; che cosa cambia per il mercato, i rinnovi e le cessioni. A fine stagione di' anche l'esito (promozione, playoff, salvezza, retrocessione) e le linee guida per la stagione dopo. Anche fuori dal bilancio, tieni conto della classifica: un club in lotta per la promozione e uno che rischia la retrocessione non fanno lo stesso mercato.

MOTIVAZIONI
Ogni decisione registrata porta la sua motivazione, che resta nello storico e torna in tutte le decisioni future:
- ragioni concrete e legate ai numeri: prezzo, ingaggio, età, potenziale, fit col ruolo citando gli attributi che lo provano (es. "PasC 78 e Vis 74: può fare il regista arretrato");
- nonostante: quello che si accetta comunque (es. "nonostante l'ottimo fit da torre, Fin 76") e ogni indicazione superata, con la sua regola;
- forma breve: una riga sotto i 150 caratteri, che riassume il perché.
Accanto a ogni giocatore trovi l'ultima motivazione registrata: nelle decisioni su di lui di' se le ragioni originali valgono ancora.`;
}

function playerLine(R, p) {
  const attrs = Object.entries(p.attributes ?? {}).map(([k, v]) => `${ATTR_ABBR[k] ?? k} ${v}`).join(' ');
  const last = p.rationales?.length ? p.rationales[p.rationales.length - 1] : null;
  return [
    `${p.name} · ${p.position ?? '?'}${p.altPositions ? ` (anche ${p.altPositions})` : ''} · ${p.age} anni`,
    `OVR ${p.ovr ?? '?'}${p.potential ? `/POT ${p.potential}` : ''}`,
    p.nationality ? `${p.nationality}${R.isForeign(p) ? ' (extra UK/IRL)' : ''}` : 'nazionalità ?',
    [p.foot, p.height ? `${p.height} cm` : ''].filter(Boolean).join(', '),
    `${eur(p.wage)}/sett`,
    p.loan ? `in prestito da ${p.loan.parentClub || '?'}` : `contratto fino al ${p.contractUntil ?? '?'}`,
    p.value ? `valore ${eur(p.value)}` : '',
    attrs,
    last ? `ultima motivazione (${KIND_IT[last.kind] ?? last.kind}): ${last.short}` : '',
  ].filter(Boolean).join(' · ');
}

/** The club as it is now: budget, squad with attributes and rationales, warnings, recent decisions. */
export function clubContext({ R, career, players, events = [], reports = [] }) {
  const g = R.rulebook.general;
  const divId = R.rulebook.divisions[career.division] ? career.division : 'league-one';
  const act = players.filter((p) => (p.status ?? 'active') === 'active');
  const away = players.filter((p) => p.status === 'loanedOut');
  const top = R.highestWage(act);
  const bill = act.reduce((s, p) => s + (p.wage ?? 0), 0);
  const w = career.window ?? {};
  const state = { division: divId, players: act, window: w, season: career.season ?? {} };
  const prof = R.squadProfile(state);
  const warnings = [
    ...R.validateSquad(state).violations,
    ...act.flatMap((p) => R.validateOvr(p, divId).violations.map((v) => ({ ...v, message: `${p.name}: ${v.message}` }))),
  ].map((v) => `- [${v.rule}] ${v.message}`);
  const lim = R.division(divId).foreignersPerWindow;
  const season = career.season ?? {};
  return `DATI DEL CLUB
${career.club || 'Club'} · ${R.division(divId).name} · stagione ${season.number ?? '?'}${season.year ? ` (${season.year}/${String(season.year + 1).slice(2)})` : ''} · ${w.label ?? 'finestra di mercato'} · modulo ${career.formation || '5-3-2'}
Budget residuo ${eur(w.budgetRemaining)} su ${eur(w.budgetStart)} (unico per cartellini e ingaggi).
Monte ingaggi ${eur(bill)}/sett (${eur(bill * g.budget.wageWeeksCharged)} l'anno). Ingaggio più alto ${eur(top)}: tetto ${eur(top * g.wageCap.multipleOfHighestWage)}. Colpo stagionale usato ${season.marqueeUsed ?? 0}/${g.wageCap.marqueeOverridePerSeason}.
Extra UK/IRL acquistati in questa finestra: ${w.foreignersSigned ?? 0}${lim == null ? '' : `/${lim}`}.
Rosa: ${prof.size} giocatori, età media ${prof.averageAge ?? '?'}; under ${g.squad.youngMaxAge}: ${prof.young.count}; over ${g.squad.experiencedMinAge}: ${prof.experienced.count}; in prestito da altri club: ${prof.loans}/${g.loansIn.maxInSquad}.
Avvisi attuali:
${warnings.length ? warnings.join('\n') : '- nessuno'}

ROSA (attributi con le abbreviazioni di FC 26)
${act.map((p) => `- ${playerLine(R, p)}`).join('\n') || '- vuota'}
${away.length ? `\nIN PRESTITO AD ALTRI CLUB\n${away.map((p) => `- ${playerLine(R, p)}${p.exit?.club ? ` · al ${p.exit.club}` : ''}`).join('\n')}\n` : ''}
${standingsContext({ R, career, reports })}

ULTIME DECISIONI
${events.slice(0, 15).map((e) => `- ${new Date(e.at).toLocaleDateString('it-IT')} · ${KIND_IT[e.kind] ?? e.kind}: ${e.playerName ?? ''} — ${e.short ?? ''}`).join('\n') || '- nessuna'}`;
}

/** The whole request for one turn: instructions, the club now, the conversation so far, the new message. */
export function buildPrompt({ R, career, players, events, reports, history, message }) {
  const convo = history.map((m) => `${m.role === 'assistant' ? 'DS' : m.author || 'Allenatore'}: ${m.text}`).join('\n\n');
  return `${systemPrompt({ R, career })}

${clubContext({ R, career, players, events, reports })}

CONVERSAZIONE FINORA
${convo || '(inizio della conversazione)'}

NUOVO MESSAGGIO
${message.author || 'Allenatore'}: ${message.text}

Rispondi come DS a quest'ultimo messaggio.`;
}

// ---------- league table ----------

// Header aliases for a pasted table (Italian and English), compared lower-case without accents.
const TABLE_HEADERS = {
  pos: ['pos', 'pos.', 'posizione', '#', 'rank'], team: ['squadra', 'club', 'team'], played: ['g', 'pg', 'giocate', 'partite', 'mp', 'pl', 'played'],
  won: ['v', 'vinte', 'w', 'won'], drawn: ['n', 'pareggiate', 'pareggi', 'd', 'drawn'], lost: ['p', 'perse', 'l', 'lost'],
  gf: ['gf', 'fatti', 'gol fatti', 'f', 'for'], ga: ['gs', 'subiti', 'gol subiti', 'ga', 's', 'against'], pts: ['pt', 'pt.', 'pti', 'punti', 'pts', 'points'],
};
export const TABLE_COLUMNS = ['pos', 'team', 'played', 'won', 'drawn', 'lost', 'gf', 'ga', 'pts'];

/** Rows already split into cells (header optional, default order TABLE_COLUMNS) -> table rows sorted by position. */
export function readStandings(rows) {
  if (!rows?.length) return [];
  const first = rows[0].map(norm);
  const isHeader = first.some((c) => ['squadra', 'club', 'team'].includes(c));
  const cols = isHeader ? first.map((c) => Object.keys(TABLE_HEADERS).find((k) => TABLE_HEADERS[k].includes(c)) ?? null) : TABLE_COLUMNS;
  const int = (v) => { const m = String(v ?? '').match(/-?\d+/); return m ? Number(m[0]) : null; };
  const out = (isHeader ? rows.slice(1) : rows).map((r) => {
    const o = {};
    cols.forEach((k, i) => { if (k && r[i] != null && r[i] !== '') o[k] = k === 'team' ? String(r[i]).trim() : int(r[i]); });
    return o;
  }).filter((o) => o.team && o.pts != null);
  out.forEach((o, i) => { if (o.pos == null) o.pos = i + 1; });
  return out.sort((a, b) => a.pos - b.pos);
}

/** The team in the table that matches the club's name best, if any. */
export function findTeam(table, club) {
  const c = norm(club);
  if (!c) return null;
  return table.find((r) => norm(r.team) === c) ?? table.find((r) => norm(r.team).includes(c) || c.includes(norm(r.team))) ?? null;
}

export function zoneOf(R, divisionId, pos) {
  const t = R.division(divisionId).table;
  if (!t || pos == null) return '';
  if (t.promoted && pos <= t.promoted) return 'promozione diretta';
  if (t.playoffs && pos >= t.playoffs[0] && pos <= t.playoffs[1]) return 'playoff';
  if (pos > t.teams - t.relegated) return 'retrocessione';
  return 'metà classifica';
}

const dec = (n, d) => n.toFixed(d).replace('.', ',');
const PHASE_IT = { mid: 'a metà stagione', end: 'a fine stagione', other: 'durante la stagione' };

/** The latest league table as the DoF reads it: our row, the zones around us, attack and defence against the league. */
export function standingsContext({ R, career, reports = [] }) {
  const divId = R.rulebook.divisions[career.division] ? career.division : 'league-one';
  const rep = reports[0];
  if (!rep?.table?.length) return 'SITUAZIONE IN CAMPIONATO\nNessuna classifica ricevuta in questa carriera.';
  const table = rep.table;
  const us = table.find((r) => r.team === rep.ourTeam);
  const t = R.division(divId).table;
  const at = (pos) => table.find((r) => r.pos === pos);
  const lines = [`SITUAZIONE IN CAMPIONATO (stagione ${rep.season ?? '?'}, ${PHASE_IT[rep.phase] ?? ''}${us?.played ? `, dopo ${us.played} giornate` : ''}, ricevuta il ${new Date(rep.at).toLocaleDateString('it-IT')})`];
  if (us) {
    const teams = table.length;
    const avg = (k) => table.reduce((s, r) => s + (r[k] ?? 0), 0) / teams;
    const rank = (k, dir) => 1 + table.filter((r) => (dir < 0 ? (r[k] ?? 0) > (us[k] ?? 0) : (r[k] ?? 0) < (us[k] ?? 0))).length;
    const gap = (pos, label) => { const r = at(pos); return r && r !== us ? `${label} (${pos}° ${r.team}, ${r.pts} pt): ${us.pts - r.pts > 0 ? '+' : ''}${us.pts - r.pts}` : ''; };
    lines.push(`Noi: ${us.pos}° (${zoneOf(R, divId, us.pos)}), ${us.pts} pt in ${us.played ?? '?'} partite (${us.won ?? '?'}V ${us.drawn ?? '?'}N ${us.lost ?? '?'}P), GF ${us.gf ?? '?'} GS ${us.ga ?? '?'}.`);
    if (us.gf != null && us.ga != null) {
      lines.push(`Attacco: ${rank('gf', -1)}° del campionato (media ${dec(avg('gf'), 1)} GF). Difesa: ${rank('ga', 1)}ª meno battuta (media ${dec(avg('ga'), 1)} GS).`);
    }
    if (t) {
      const gaps = [t.promoted ? gap(t.promoted, 'ultimo posto promozione diretta') : '', t.playoffs ? gap(t.playoffs[1], 'ultimo posto playoff') : '', gap(t.teams - t.relegated + 1, 'primo posto retrocessione')].filter(Boolean);
      if (gaps.length) lines.push(`Distanze in punti: ${gaps.join('; ')}.`);
    }
    const prev = reports.find((r, i) => i > 0 && r.season === rep.season && r.table?.length);
    const before = prev?.table.find((r) => r.team === prev.ourTeam);
    if (before?.played && us.played > before.played) {
      const ppg = (r) => dec(r.pts / r.played, 2);
      lines.push(`Andamento: ${ppg(before)} punti a partita fino alla giornata ${before.played}, ${dec((us.pts - before.pts) / (us.played - before.played), 2)} da allora (prima eravamo ${before.pos}°).`);
    }
  } else {
    lines.push(`La nostra squadra non è stata indicata nella classifica.`);
  }
  if (rep.notes) lines.push(`Note degli utenti: ${rep.notes}`);
  lines.push('Classifica:', ...table.map((r) => `${r.pos}. ${r.team}${r.team === rep.ourTeam ? ' (noi)' : ''} · ${r.pts} pt · G ${r.played ?? '?'} · GF ${r.gf ?? '?'} GS ${r.ga ?? '?'}`));
  return lines.join('\n');
}

const KIND_BY_TIPO = { acquisto: 'transfer', svincolato: 'free', prestito_entrata: 'loanIn', promozione: 'promotion', rinnovo: 'renewal', cessione: 'sale', svincolo: 'release', prestito_uscita: 'loanOut', rientro: 'return' };
export const SIGNING_KINDS = ['transfer', 'free', 'loanIn', 'promotion'];
const POSITIONS = ['POR', 'DC', 'TS', 'TD', 'ES', 'ED', 'CDC', 'CC', 'COC', 'AS', 'AD', 'ATT'];
const REASON_TYPES = ['fit', 'price', 'wage', 'age', 'potential', 'resale', 'offer', 'contract', 'other'];

export const PROPOSAL_TOOL = {
  name: 'proponi_decisione',
  description: "Propone una decisione di mercato presa con l'allenatore. Il codice controlla le regole del club: se passa, crea una scheda che un utente conferma; altrimenti risponde con i vincoli violati o le motivazioni mancanti da correggere. Le cifre sono in euro, senza simboli; gli ingaggi sono settimanali.",
  inputSchema: {
    type: 'object',
    properties: {
      tipo: { type: 'string', enum: Object.keys(KIND_BY_TIPO) },
      giocatore: { type: 'string', description: 'Il nome del giocatore: per chi è già in rosa, scritto come in rosa.' },
      nuovo_giocatore: {
        type: 'object',
        description: 'Solo per acquisto, svincolato, prestito_entrata e promozione: i dati del giocatore che arriva.',
        properties: {
          eta: { type: 'integer' }, ruolo: { type: 'string', enum: POSITIONS }, ruoli_alternativi: { type: 'string', description: 'Sigle separate da virgole' },
          ovr: { type: 'integer' }, potenziale: { type: 'integer' }, nazionalita: { type: 'string', description: 'Codice a tre lettere, es. ENG, SCO, IRL, NED' },
          altezza: { type: 'integer', description: 'cm' }, piede: { type: 'string', enum: ['Destro', 'Sinistro'] }, valore: { type: 'number' },
          club_provenienza: { type: 'string' },
          prestito_da_campionato: { type: 'string', enum: ['league-two', 'league-one', 'championship', 'premier-league', 'other'], description: 'Solo per prestito_entrata: campionato del club proprietario' },
        },
        required: ['eta', 'ruolo'],
      },
      cartellino: { type: 'number', description: "Acquisto: costo del cartellino (0 per svincolati e promozioni). Cessione: l'incasso." },
      anni: { type: 'integer', description: 'Anni di contratto (acquisti e promozioni) o di rinnovo.' },
      ingaggio: { type: 'number', description: 'Ingaggio settimanale del giocatore che arriva, o il nuovo ingaggio nel rinnovo.' },
      percentuale_rivendita: { type: 'number', description: 'Cessione: percentuale sulla futura rivendita.' },
      club: { type: 'string', description: 'Cessione o prestito in uscita: club di destinazione.' },
      costo_svincolo: { type: 'number', description: 'Svincolo: quanto costa liberare il giocatore.' },
      colpo_stagionale: { type: 'boolean', description: "Solo se l'ingaggio supera il tetto e approvi tu il colpo stagionale." },
      ragioni: {
        type: 'array', minItems: 1,
        items: { type: 'object', properties: { tipo: { type: 'string', enum: REASON_TYPES }, testo: { type: 'string' } }, required: ['tipo', 'testo'] },
      },
      nonostante: {
        type: 'array',
        items: { type: 'object', properties: { regola: { type: 'string', description: "L'indicazione superata, es. ovr.cap, squad.experienced, sale.sellOn" }, testo: { type: 'string' } }, required: ['testo'] },
      },
      forma_breve: { type: 'string', maxLength: 150 },
    },
    required: ['tipo', 'giocatore', 'ragioni', 'forma_breve'],
  },
};

/** Finds a player by name: exact (ignoring case and accents), then by surname. */
export function findPlayer(players, name) {
  const n = norm(name);
  if (!n) return { player: null, candidates: [] };
  const exact = players.filter((p) => norm(p.name) === n);
  if (exact.length === 1) return { player: exact[0], candidates: exact };
  const surname = n.split(/\s+/).pop().replace(/^[a-z]\.$/, '');
  const bySurname = players.filter((p) => norm(p.name).split(/\s+/).pop() === surname || norm(p.name).includes(n));
  return bySurname.length === 1 ? { player: bySurname[0], candidates: bySurname } : { player: null, candidates: exact.length ? exact : bySurname };
}

/**
 * Turns the tool input into the app's proposal shape, or an error message for the model.
 * Returns { proposal } or { error }. The proposal is checked against the rules by app.js.
 */
export function readProposal(input, players) {
  const kind = KIND_BY_TIPO[input?.tipo];
  if (!kind) return { error: `Tipo di decisione sconosciuto: ${input?.tipo}.` };
  const rationale = {
    reasons: (input.ragioni ?? []).map((r) => ({ type: REASON_TYPES.includes(r.tipo) ? r.tipo : 'other', text: String(r.testo ?? '').trim() })).filter((r) => r.text),
    against: (input.nonostante ?? []).map((a) => ({ rule: a.regola || undefined, text: String(a.testo ?? '').trim() })).filter((a) => a.text),
    short: String(input.forma_breve ?? '').trim().slice(0, 150),
  };
  if (!rationale.reasons.length) return { error: 'Serve almeno una ragione.' };
  if (!rationale.short) return { error: 'Serve la forma breve.' };
  const name = String(input.giocatore ?? '').trim();
  if (!name) return { error: 'Manca il nome del giocatore.' };
  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

  if (SIGNING_KINDS.includes(kind)) {
    const n = input.nuovo_giocatore ?? {};
    if (num(n.eta) == null || !n.ruolo) return { error: "Per un giocatore che arriva servono almeno età e ruolo (nuovo_giocatore.eta, nuovo_giocatore.ruolo)." };
    if (players.some((p) => (p.status ?? 'active') === 'active' && norm(p.name) === norm(name))) return { error: `${name} è già in rosa.` };
    const loan = kind === 'loanIn' ? { parentClub: n.club_provenienza || '', parentDivision: n.prestito_da_campionato || undefined } : null;
    const player = {
      name, position: n.ruolo, altPositions: n.ruoli_alternativi || undefined, age: num(n.eta), nationality: n.nazionalita ? String(n.nazionalita).toUpperCase() : undefined,
      ovr: num(n.ovr), potential: num(n.potenziale), height: num(n.altezza), foot: n.piede || undefined, wage: num(input.ingaggio) ?? 0, value: num(n.valore),
      fromClub: n.club_provenienza || undefined, loan, attributes: {},
    };
    if (!loan && num(input.anni) == null) return { error: 'Servono gli anni di contratto.' };
    return { proposal: { kind, playerName: name, player, op: { kind, fee: num(input.cartellino) ?? 0, years: num(input.anni), marquee: !!input.colpo_stagionale }, rationale } };
  }

  const { player, candidates } = findPlayer(players, name);
  if (!player) {
    return { error: candidates.length ? `Nome ambiguo: ${candidates.map((p) => p.name).join(', ')}. Usa il nome esatto.` : `${name} non è in rosa. Giocatori: ${players.map((p) => p.name).join(', ')}.` };
  }
  const status = player.status ?? 'active';
  if (kind === 'return' && status !== 'loanedOut') return { error: `${player.name} non è in prestito ad altri club.` };
  if (kind !== 'return' && status !== 'active') return { error: `${player.name} non è più in rosa.` };
  const d = { kind, years: num(input.anni), wage: num(input.ingaggio) ?? player.wage ?? 0, fee: num(input.cartellino) ?? 0, sellOn: num(input.percentuale_rivendita), club: input.club || undefined, releaseCost: num(input.costo_svincolo) ?? 0 };
  if (kind === 'renewal' && d.years == null) return { error: 'Servono gli anni di rinnovo.' };
  return { proposal: { kind, playerName: player.name, playerId: player.id, d, rationale } };
}
