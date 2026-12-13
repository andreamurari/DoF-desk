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

const POSITIONS = ['POR', 'DC', 'TS', 'TD', 'ES', 'ED', 'CDC', 'CC', 'COC', 'AS', 'AD', 'ATT'];
const REASON_TYPES = ['fit', 'price', 'wage', 'age', 'potential', 'resale', 'offer', 'contract', 'other'];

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

// ---------- PlayStyles ----------

/**
 * PlayStyles as the game shows them, kept as written (Italian or English): a list or a text separated by commas or
 * semicolons. A PlayStyle+ keeps its "+"; "PS+ X" and "X (+)" become "X+". Duplicates (ignoring case) are dropped.
 */
export function parsePlayStyles(v) {
  const list = Array.isArray(v) ? v : String(v ?? '').split(/[,;|\n]+/);
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    let t = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!t) continue;
    const plus = /^ps\s*\+\s*/i.test(t) || /\(\+\)$/.test(t) || /\+$/.test(t);
    t = t.replace(/^ps\s*\+?\s*/i, '').replace(/\s*\(\+\)$/, '').replace(/\s*\+$/, '').trim();
    if (!t) continue;
    const name = plus ? `${t}+` : t;
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}
const psText = (p) => (p.playStyles?.length ? `PlayStyles: ${p.playStyles.join(', ')}` : '');

// ---------- role fit (phase 4) ----------

// The eleven roles of the 5-3-2 "contenimento" (DEFAULT_IDENTITY): the FC roles that are that slot (ES/ED are the
// wing-backs of FC's 5-3-2, so they count as TS/TD), height range, key attributes
// with weights. The fit is computed here, in code, so candidates and squad players are compared on the same scale.
// weights: the key attributes and how much each counts. floors: what the role cannot do without; every point below
// the floor costs half a point more, so a weighted average cannot hide a hole (a "regista" with PasC 54). foot: the
// side's natural foot, a small bonus on the flanks.
export const ROLE_SLOTS = [
  { id: 'POR', label: 'POR · portiere classico', positions: ['POR'], height: [188, 195],
    weights: { Riflessi: 3, Tuffo: 3, Piazzamento: 2, Presa: 2, Rinvio: 1 }, floors: { Riflessi: 65, Piazzamento: 62 } },
  { id: 'DC-S', label: 'DC braccetto sinistro', positions: ['DC'], height: [183, 188], foot: 'Sinistro',
    weights: { 'Velocità scatto': 2, Accelerazione: 1, Agilità: 1, 'Lettura difensiva': 2, 'Contrasto in piedi': 2, 'Passaggio corto': 2, 'Controllo palla': 1 }, floors: { 'Velocità scatto': 62, 'Passaggio corto': 62 } },
  { id: 'DC-C', label: 'DC centrale · regista difensivo', positions: ['DC'], height: [188, 194],
    weights: { Forza: 2, Elevazione: 1, 'Precisione di testa': 2, 'Contrasto in piedi': 2, 'Lettura difensiva': 1, Freddezza: 2, 'Passaggio corto': 2, 'Passaggio lungo': 2 }, floors: { Forza: 70, 'Passaggio corto': 65, 'Passaggio lungo': 60 } },
  { id: 'DC-D', label: 'DC braccetto destro', positions: ['DC'], height: [183, 188], foot: 'Destro',
    weights: { 'Velocità scatto': 2, Accelerazione: 1, Agilità: 1, 'Lettura difensiva': 2, 'Contrasto in piedi': 2, 'Passaggio corto': 2, 'Controllo palla': 1 }, floors: { 'Velocità scatto': 62, 'Passaggio corto': 62 } },
  { id: 'TS', label: 'TS · tornante di supporto', positions: ['TS', 'ES'], height: [176, 183], foot: 'Sinistro',
    weights: { Resistenza: 2, 'Velocità scatto': 1, Accelerazione: 1, 'Contrasto in piedi': 2, 'Lettura difensiva': 1, Intercettazioni: 1, 'Passaggio corto': 2, Cross: 1 }, floors: { Resistenza: 68, 'Contrasto in piedi': 60 } },
  { id: 'TD', label: 'TD · tornante offensivo', positions: ['TD', 'ED'], height: [175, 182], foot: 'Destro',
    weights: { Accelerazione: 2, 'Velocità scatto': 2, Resistenza: 2, Dribbling: 2, Cross: 2, 'Passaggio corto': 1, Visione: 1 }, floors: { 'Velocità scatto': 70, Resistenza: 68, Cross: 62 } },
  { id: 'CDC', label: 'CDC · regista arretrato', positions: ['CDC'], height: [178, 185],
    weights: { Intercettazioni: 3, 'Lettura difensiva': 2, 'Passaggio corto': 2, 'Passaggio lungo': 2, Visione: 1, Freddezza: 1, Reattività: 1 }, floors: { Intercettazioni: 65, 'Passaggio corto': 66, 'Passaggio lungo': 62 } },
  { id: 'CC-S', label: 'CC sinistro · box to box strutturato', positions: ['CC'], height: [183, 189],
    weights: { Resistenza: 2, Forza: 2, 'Contrasto in piedi': 2, Intercettazioni: 1, 'Passaggio corto': 2, Aggressività: 1, 'Controllo palla': 1 }, floors: { Resistenza: 68, Forza: 66 } },
  { id: 'CC-D', label: 'CC destro · box to box incursore', positions: ['CC'], height: [176, 183],
    weights: { Resistenza: 2, Accelerazione: 1, Agilità: 1, 'Posizionamento in attacco': 2, Finalizzazione: 1, 'Passaggio corto': 2, Dribbling: 1, 'Tiri dalla distanza': 1 }, floors: { Resistenza: 68, 'Posizionamento in attacco': 60 } },
  { id: 'ATT-S', label: 'ATT sinistro · attaccante avanzato', positions: ['ATT'], height: [175, 182],
    weights: { Accelerazione: 2, 'Velocità scatto': 2, Finalizzazione: 3, 'Posizionamento in attacco': 2, Dribbling: 1, Freddezza: 1 }, floors: { 'Velocità scatto': 72, Finalizzazione: 65 } },
  { id: 'ATT-D', label: 'ATT destro · torre', positions: ['ATT'], height: [186, 192],
    weights: { Forza: 2, Elevazione: 2, 'Precisione di testa': 2, Finalizzazione: 2, 'Velocità scatto': 1, Resistenza: 1, 'Posizionamento in attacco': 1 }, floors: { Forza: 70, 'Precisione di testa': 65 } },
];
export const SLOT_BY_ID = Object.fromEntries(ROLE_SLOTS.map((s) => [s.id, s]));
const positionsOf = (p) => [p.position, ...String(p.altPositions ?? '').split(/[,·/ ]+/)].filter(Boolean);

/**
 * How well a player fits a role, 0-99: the weighted average of the role's key attributes, minus
 * - half a point for every point below a floor (at most 12): weak lists them, e.g. PasC 54 under 65;
 * - 0.8 a cm of height outside the range (at most 8);
 * - ALT_ROLE_PENALTY when the slot is one of his alternative roles, not his main one;
 * - 2 on a flank for the other foot.
 * A player has a fit only in his own roles, main or alternative: elsewhere score is null and inRole false, whatever
 * his attributes. score is also null when fewer than half of the key attributes are known.
 */
export const ALT_ROLE_PENALTY = 3;
// Below this fit nobody plays the role in the best eleven: it stays empty.
export const FIT_MIN = 60;
export function fitFor(p, slot) {
  const a = p.attributes ?? {};
  const all = Object.entries(slot.weights);
  const known = all.filter(([k]) => a[k] != null);
  const coverage = known.length / all.length;
  const attr = known.length ? known.reduce((s, [k, w]) => s + a[k] * w, 0) / known.reduce((s, [, w]) => s + w, 0) : null;
  const weak = Object.entries(slot.floors ?? {}).filter(([k, min]) => a[k] != null && a[k] < min).map(([k, min]) => ({ attr: k, value: a[k], min }));
  const floorOff = Math.min(12, weak.reduce((s, w) => s + (w.min - w.value) * 0.5, 0));
  const [lo, hi] = slot.height;
  const heightOff = p.height == null ? null : p.height < lo ? p.height - lo : p.height > hi ? p.height - hi : 0;
  const plays = positionsOf(p);
  const natural = slot.positions.includes(p.position);
  const inRole = natural || plays.some((x) => slot.positions.includes(x));
  const wrongFoot = !!(slot.foot && p.foot && p.foot !== slot.foot);
  const penalty = floorOff + Math.min(8, Math.abs(heightOff ?? 0) * 0.8) + (natural ? 0 : ALT_ROLE_PENALTY) + (wrongFoot ? 2 : 0);
  return { slot: slot.id, score: !inRole || attr == null || coverage < 0.5 ? null : Math.round(attr - penalty), attr: attr == null ? null : Math.round(attr), coverage, heightOff, inRole, natural, weak, wrongFoot };
}

/** The role a player fits best among his own roles; slot null when none of his roles is in the 5-3-2. */
export function bestSlot(p) {
  const pool = ROLE_SLOTS.map((s) => fitFor(p, s)).filter((f) => f.inRole);
  if (!pool.length) return { slot: null, score: null, inRole: false, natural: false, weak: [] };
  return pool.reduce((b, f) => ((f.score ?? -1) > (b.score ?? -1) ? f : b), pool[0]);
}

// A player's value in a role for the line-up: the fit, or, without enough attributes, the OVR lowered by 10;
// null where he cannot play (not one of his roles).
const lineupValue = (p, f) => (!f.inRole ? null : f.score ?? (p.ovr ?? 40) - 10 - (f.natural ? 0 : ALT_ROLE_PENALTY));

/**
 * The best eleven for the 5-3-2: every player in one role only, chosen to maximise the total fit (Hungarian
 * algorithm on players x roles). A player goes only in his own roles, and only with a fit of at least FIT_MIN:
 * a role nobody fits stays empty. Returns one row per role: { slot, p, fit }, p null for an empty role.
 */
export function bestEleven(players) {
  const act = players.filter((p) => (p.status ?? 'active') === 'active');
  const m = ROLE_SLOTS.length;
  const n = act.length + m;
  const fits = act.map((p) => ROLE_SLOTS.map((s) => fitFor(p, s)));
  const ok = (j, i) => { const v = lineupValue(act[j], fits[j][i]); return v != null && v >= FIT_MIN; };
  // cost[i][j], i = role (rows), j = player (columns), then one "empty" column per role: an empty role costs as
  // much as a player at FIT_MIN, a role he cannot play far more, so it is never chosen over leaving it empty.
  const BIG = 1000;
  const cost = ROLE_SLOTS.map((_, i) => Array.from({ length: n }, (__, j) => (j >= act.length ? BIG - FIT_MIN + 0.5 : ok(j, i) ? BIG - lineupValue(act[j], fits[j][i]) : BIG * 10)));
  const u = new Array(m + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const pRow = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    pRow[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = pRow[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[pRow[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (pRow[j0] !== 0);
    do { const j1 = way[j0]; pRow[j0] = pRow[j1]; j0 = j1; } while (j0);
  }
  const byRole = new Array(m).fill(-1);
  for (let j = 1; j <= n; j++) if (pRow[j]) byRole[pRow[j] - 1] = j - 1;
  return ROLE_SLOTS.map((slot, i) => {
    const j = byRole[i];
    return j >= 0 && j < act.length && ok(j, i) ? { slot, p: act[j], fit: fits[j][i] } : { slot, p: null, fit: null };
  });
}

/** For each role, the squad players who can play it, best fit first. */
export function squadByRole(players) {
  const act = players.filter((p) => (p.status ?? 'active') === 'active');
  return ROLE_SLOTS.map((slot) => ({
    slot,
    players: act.map((p) => ({ p, fit: fitFor(p, slot) })).filter((x) => x.fit.inRole).sort((x, y) => (y.fit.score ?? -1) - (x.fit.score ?? -1) || (y.p.ovr ?? 0) - (x.p.ovr ?? 0)),
  }));
}

const eur = (n) => (n == null ? '–' : '€' + Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }));
const norm = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const KIND_IT = { transfer: 'acquisto', free: 'svincolato', loanIn: 'prestito in entrata', promotion: "promozione dall'Academy", renewal: 'rinnovo', sale: 'cessione', release: 'svincolo', loanOut: 'prestito in uscita', return: 'rientro dal prestito', expired: 'fine contratto', loanEnd: 'fine prestito' };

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
- Promozioni dall'Academy solo dai ${R.rulebook.academy.promotionMinAge} anni.
Indicazioni: le puoi superare, ma ognuna va motivata nel "nonostante" indicando la sua regola:
- squad.young: almeno ${g.squad.minYoung} under ${g.squad.youngMaxAge} (${g.squad.youngMaxAge} compreso).
- squad.experienced: almeno ${g.squad.minExperienced} over ${g.squad.experiencedMinAge} (${g.squad.experiencedMinAge} compreso).
- ovr.cap: ${ovr}.
- sale.sellOn: vendendo un under ${g.youthSale.maxAge} si chiede una percentuale sulla futura rivendita tra il ${g.youthSale.sellOnPercent.min}% e il ${g.youthSale.sellOnPercent.max}%.
Strategia, decidi tu: le quote sono indicazioni, non dogmi. Se c'è budget e trovi un giovane di prospettiva che può crescere, puoi andare anche su un under 23; se il budget è poco e serve esperienza, su un over 28. Se arriva un'offerta importante da un club di categoria superiore, si vende; il ricavato si reinveste mantenendo la rosa equilibrata. Il prezzo di ogni acquisto lo valuti caso per caso in base a budget, ruolo e valore del giocatore.
Provenienze realistiche in ${d.name}: ${d.origins.length ? d.origins.join(', ') : 'nessun limite'}.${notes ? ` ${notes}` : ''}

IDENTITÀ TATTICA
${career.identity || DEFAULT_IDENTITY}

MERCATO
- Come funziona, in quattro passi.
  1. Analisi e identikit. La sessione parte così: gli utenti aggiornano la rosa intera (con le statistiche della stagione) e la classifica, e ti chiedono l'analisi. Individui i punti deboli con i numeri (fit nella formazione migliore, statistiche, gol fatti e subiti rispetto al campionato, età, contratti) e per ognuno da coprire in questa finestra definisci un identikit con definisci_identikit, prima che cerchino: un ruolo per chiamata, con la priorità (di solito 1-3 identikit; la somma dei tetti deve stare nel budget). Anche fuori dall'analisi, se ti chiedono un giocatore per un ruolo, parti dall'identikit. Requisiti che si filtrano in FC (ruoli, età, OVR, altezza, piede), gli attributi indispensabili (parti dalle soglie e dai pesi del ruolo e da quello che manca ai titolari, con i numeri), i PlayStyles graditi, un tetto di spesa che il budget regge, dove cercare (campionati, svincolati, prestiti, quota stranieri). Realistici per la categoria e il budget: un identikit troppo stretto non trova nessuno. In chat spiegalo in poche righe: lo cercano loro in FC.
  2. Profili. Per ogni identikit cercano in FC e ti portano 4-5 alternative, di solito importate tra i candidati: le trovi sotto la ricerca, con quello che esce dall'identikit.
  3. Classifica. Li metti in ordine con classifica_candidati, con lo stesso nome della ricerca: una sola chiamata, tutti i profili dal preferito all'ultimo, ognuno con il perché (cita fit, attributi, altezza, età, costo e, se esce dall'identikit, dove e quanto conta). Se un profilo è già tra i candidati basta il nome; se arriva dalla chat passa tutti i dati che hai, attributi compresi. Se nessuno va bene, dillo e correggi l'identikit.
  4. Esito: vedi sotto.
- Il fit (0-99) lo calcola il codice: media pesata degli attributi chiave del ruolo nel nostro modulo, meno penalità per gli attributi indispensabili sotto soglia, per l'altezza fuori range, per il ruolo secondario e, sulle fasce, per il piede opposto. Esiste solo nei ruoli del giocatore (principale e secondari, quelli scritti in rosa): non spostarlo in ruoli che non ha, anche se gli attributi sembrerebbero adatti. Un ruolo che nessuno copre con fit almeno ${FIT_MIN} resta VUOTO nella formazione: è un punto debole da coprire sul mercato. Lo trovi accanto a ogni candidato e, per la rosa, in FORMAZIONE MIGLIORE PER FIT e ALTERNATIVE PER RUOLO. Quando citi un fit scrivi sempre "fit 69", mai il numero da solo, e per la rosa parti dalla formazione: lì ogni giocatore occupa un solo ruolo. Il fit è un punto di partenza: se un dato che il codice non pesa (PlayStyles, piede, potenziale, età) cambia il giudizio, dillo. Un candidato serve se migliora il ruolo o la profondità. Priorità di scelta: fit tattico, poi fisico e altezza, poi OVR, poi età e potenziale, poi costo.
- PlayStyles: li trovi accanto ai giocatori e ai profili (un PlayStyle+ finisce con +). Il fit del codice non li conta: valutali tu rispetto al ruolo e all'identità tattica (per esempio, per la torre contano quelli aerei e di forza, per i braccetti quelli di velocità e anticipo) e citali nel perché quando spostano la classifica. Un PlayStyle+ utile al ruolo vale qualche punto di fit; uno che non serve al ruolo non vale nulla.
- Se ha senso, dai a un profilo un tetto (cartellino e ingaggio oltre i quali si passa al successivo). Segna "sconsigliato" chi non prenderesti comunque: resta in fondo. Il codice controlla ogni profilo non sconsigliato sulle regole fisse e sul budget, al prezzo richiesto o al tetto: se uno non si può comprare, la classifica torna indietro con il motivo.
- La trattativa la fanno in FC senza di te: scendono nella lista e prendono il primo che riescono. In chat ti portano solo l'esito (chi hanno preso, cartellino, ingaggio, anni). Non chiedere i passaggi della trattativa. Con l'esito registra subito l'acquisto: proponi_decisione con concluso: true e le cifre reali, senza cambiarle. La motivazione la scrivi tu: ragioni concrete legate ai numeri (fit con il numero, attributi chiave, PlayStyles utili, prezzo e ingaggio rispetto al tetto, posto nella classifica della ricerca), un nonostante per ogni indicazione che l'operazione supera, la forma breve. Se hanno preso il 2° o il 3°, di' cosa cambia rispetto al preferito. Se lo strumento risponde con motivazioni mancanti, aggiungile e richiamalo; se ci sono vincoli violati, non si registra: spiega agli utenti che cosa blocca. Registrato l'acquisto, la ricerca si chiude e gli altri profili vengono scartati; in chat riassumi in due righe che cosa hai registrato e perché.
- Se non riescono a prendere nessuno, consiglia se aprire una nuova ricerca e con quale profilo.

STAGIONE
A metà e a fine stagione (o quando vogliono) gli utenti ti mandano la classifica: la trovi in SITUAZIONE IN CAMPIONATO, con i GF e GS confrontati col resto del campionato. Quando arriva, fai il bilancio: risultato rispetto alle attese per la categoria e per la rosa; attacco e difesa rispetto al campionato e quale reparto ha inciso, citando i giocatori; che cosa cambia per il mercato, i rinnovi e le cessioni. A fine stagione di' anche l'esito (promozione, playoff, salvezza, retrocessione) e le linee guida per la stagione dopo. Anche fuori dal bilancio, tieni conto della classifica: un club in lotta per la promozione e uno che rischia la retrocessione non fanno lo stesso mercato.

TACCUINO
- Il taccuino è la tua memoria tra una finestra e l'altra: lo leggi in TACCUINO DEL DS e lo scrivi con lo strumento taccuino, da solo, senza chiedere conferme. Il gruppo ti consulta quasi solo durante il mercato, quindi annota ciò che ti servirà alla prossima finestra.
- Annota solo ciò che non è già nei dati: piani condizionati ("a gennaio vendi X se arriva un'offerta ≥ 1,5× il valore"), promesse fatte ("Y titolare questa stagione"), giocatori da seguire, il perché di una strategia. Non annotare decisioni registrate, contratti o cifre che l'app già conosce.
- Una nota è una riga breve, con quando va ripresa. Quando una nota è fatta, superata o non vale più, chiudila con l'esito. All'inizio di una finestra riprendi le note di quella finestra.

MOTIVAZIONI
Ogni decisione registrata porta la sua motivazione, che resta nello storico e torna in tutte le decisioni future:
- ragioni concrete e legate ai numeri: prezzo, ingaggio, età, potenziale, fit col ruolo citando gli attributi che lo provano (es. "PasC 78 e Vis 74: può fare il regista arretrato");
- nonostante: quello che si accetta comunque (es. "nonostante l'ottimo fit da torre, Fin 76") e ogni indicazione superata, con la sua regola;
- forma breve: una riga sotto i 150 caratteri, che riassume il perché.
Accanto a ogni giocatore trovi l'ultima motivazione registrata: nelle decisioni su di lui di' se le ragioni originali valgono ancora.`;
}

// The season's numbers as the group last sent them.
export function statsText(p) {
  const st = p.stats;
  if (!st) return '';
  const parts = [
    st.apps != null ? `${st.apps} presenze` : '', st.goals != null ? `${st.goals} gol` : '', st.assists != null ? `${st.assists} assist` : '',
    st.cleanSheets != null ? `${st.cleanSheets} porte inviolate` : '', st.rating != null ? `voto medio ${String(st.rating).replace('.', ',')}` : '',
  ].filter(Boolean);
  return parts.length ? `statistiche${st.season != null ? ` stagione ${st.season}` : ''}: ${parts.join(', ')}` : '';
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
    statsText(p),
    psText(p),
    attrs,
    last ? `ultima motivazione (${KIND_IT[last.kind] ?? last.kind}): ${last.short}` : '',
  ].filter(Boolean).join(' · ');
}

/** The club as it is now: budget, squad with attributes and rationales, warnings, recent decisions. */
export function clubContext({ R, career, players, events = [], reports = [], candidates = [], seasons = [], notes = [], searches = [] }) {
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
${rolesContext(players)}

${candidatesContext({ R, career, players, candidates, searches })}

${standingsContext({ R, career, reports })}

${seasonsContext({ R, seasons })}

${notesContext(notes)}

ULTIME DECISIONI
${events.filter((e) => !e.undone).slice(0, 15).map((e) => `- ${new Date(e.at).toLocaleDateString('it-IT')} · ${KIND_IT[e.kind] ?? e.kind}: ${e.playerName ?? ''} — ${e.short ?? ''}`).join('\n') || '- nessuna'}`;
}

/** The whole request for one turn: instructions, the club now, the conversation so far, the new message. */
export function buildPrompt({ R, career, players, events, reports, candidates, seasons, notes, searches, history, message }) {
  const convo = history.map((m) => `${m.role === 'assistant' ? 'DS' : m.author || 'Allenatore'}: ${m.text}`).join('\n\n');
  return `${systemPrompt({ R, career })}

${clubContext({ R, career, players, events, reports, candidates, seasons, notes, searches })}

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

// ---------- season close (phase 6) ----------

export const OUTCOME_IT = { promoted: 'promossi', relegated: 'retrocessi', stayed: 'salvi, stessa categoria' };

/** The outcome the final table suggests: promoted from the direct places, relegated from the bottom ones. */
export function suggestedOutcome(R, divisionId, pos) {
  const z = zoneOf(R, divisionId, pos);
  return z === 'promozione diretta' ? 'promoted' : z === 'retrocessione' ? 'relegated' : 'stayed';
}

/** The division after the outcome, within the rulebook's divisions (no promotion above the top one). */
export function nextDivision(R, divisionId, outcome) {
  const order = R.rulebook.divisionOrder;
  const i = order.indexOf(divisionId);
  if (i < 0) return divisionId;
  const j = outcome === 'promoted' ? i + 1 : outcome === 'relegated' ? i - 1 : i;
  return order[Math.max(0, Math.min(order.length - 1, j))];
}

/**
 * Who the season close touches: contracts ending this season (contractUntil up to year + 1, as a contract "until
 * 2027" ends in June 2027, at the end of 2026/27), loans in that end, players out on loan who come back.
 */
export function seasonEnd(players, year) {
  const act = players.filter((p) => (p.status ?? 'active') === 'active');
  return {
    expiring: act.filter((p) => !p.loan && p.contractUntil != null && p.contractUntil <= year + 1),
    loansIn: act.filter((p) => p.loan),
    loansOut: players.filter((p) => p.status === 'loanedOut'),
  };
}

function seasonsContext({ R, seasons }) {
  if (!seasons?.length) return 'STAGIONI CONCLUSE\nNessuna in questa carriera.';
  const div = (id) => { try { return R.division(id).name; } catch { return id; } };
  return `STAGIONI CONCLUSE
${seasons.map((s) => `- Stagione ${s.number} (${s.year}/${String(s.year + 1).slice(2)}), ${div(s.division)}: ${s.position ? `${s.position}°, ` : ''}${OUTCOME_IT[s.outcome] ?? s.outcome}${s.points != null ? ` · ${s.points} pt` : ''}${s.gf != null ? ` · GF ${s.gf} GS ${s.ga}` : ''}${s.left?.length ? ` · usciti a fine contratto o prestito: ${s.left.join(', ')}` : ''}${s.notes ? ` · note: ${s.notes}` : ''}`).join('\n')}`;
}

// ---------- the DoF's notebook ----------

export const NOTE_KINDS = { piano: 'piano', promessa: 'promessa', osservazione: 'da seguire', strategia: 'strategia' };
export const NOTE_WHEN = { prossima: 'prossima finestra', invernale: 'mercato invernale', estivo: 'mercato estivo', fine: 'fine stagione', sempre: 'finché vale' };
export const NOTES_MAX = 12;
export const NOTE_MAX_LEN = 220;
const WINDOW_SHORT = { 'Mercato estivo': 'estivo', 'Mercato invernale': 'invernale', 'Summer window': 'estivo', 'January window': 'invernale' };

export const NOTEBOOK_TOOL = {
  name: 'taccuino',
  description: "Il tuo taccuino tra una finestra e l'altra: aggiungi note brevi e chiudi quelle fatte o superate, in una sola chiamata. Non serve conferma del gruppo.",
  inputSchema: {
    type: 'object',
    properties: {
      aggiungi: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            testo: { type: 'string', maxLength: NOTE_MAX_LEN, description: 'Una riga: cosa, a quale condizione, perché' },
            tipo: { type: 'string', enum: Object.keys(NOTE_KINDS) },
            quando: { type: 'string', enum: Object.keys(NOTE_WHEN), description: 'Quando riprenderla' },
          },
          required: ['testo', 'tipo', 'quando'],
        },
      },
      chiudi: {
        type: 'array',
        items: {
          type: 'object',
          properties: { nota: { type: 'integer', description: 'Il numero della nota (#n)' }, esito: { type: 'string', description: 'Fatta, superata, non più valida: in poche parole' } },
          required: ['nota', 'esito'],
        },
      },
    },
  },
};

/**
 * taccuino input -> { add: [{ text, kind, when }], close: [{ note, outcome }] }, or an error for the model.
 * open: the open notes; the limit counts the notes left open after closing and adding.
 */
export function readNotebook(input, open) {
  const add = (input?.aggiungi ?? []).map((n) => ({ text: String(n?.testo ?? '').trim().replace(/\s+/g, ' '), kind: NOTE_KINDS[n?.tipo] ? n.tipo : 'piano', when: NOTE_WHEN[n?.quando] ? n.quando : 'prossima' }));
  const close = (input?.chiudi ?? []).map((c) => ({ n: Number(c?.nota), outcome: String(c?.esito ?? '').trim() }));
  if (!add.length && !close.length) return { error: 'Niente da fare: aggiungi o chiudi almeno una nota.' };
  if (add.some((a) => !a.text)) return { error: 'Una nota da aggiungere è vuota.' };
  const long = add.find((a) => a.text.length > NOTE_MAX_LEN);
  if (long) return { error: `Nota troppo lunga (${long.text.length} caratteri, massimo ${NOTE_MAX_LEN}): accorciala.` };
  const closing = [];
  for (const c of close) {
    const note = open.find((o) => o.n === c.n);
    if (!note) return { error: `La nota #${c.n} non è tra quelle aperte (${open.map((o) => `#${o.n}`).join(', ') || 'nessuna'}).` };
    if (!c.outcome) return { error: `Serve l'esito per chiudere la nota #${c.n}.` };
    closing.push({ note, outcome: c.outcome });
  }
  const dupe = add.find((a) => open.some((o) => o.text.toLowerCase() === a.text.toLowerCase()));
  if (dupe) return { error: `C'è già una nota uguale: "${dupe.text}".` };
  const left = open.length - closing.length + add.length;
  if (left > NOTES_MAX) return { error: `Il taccuino terrebbe ${left} note aperte, massimo ${NOTES_MAX}: chiudi quelle superate prima di aggiungerne.` };
  return { add, close: closing };
}

function notesContext(notes) {
  const open = notes.filter((n) => n.status === 'open').sort((a, b) => a.n - b.n);
  if (!open.length) return 'TACCUINO DEL DS\nVuoto.';
  return `TACCUINO DEL DS (note aperte)
${open.map((n) => `- #${n.n} [${NOTE_KINDS[n.kind] ?? n.kind}, da riprendere: ${NOTE_WHEN[n.when] ?? n.when}] ${n.text} (scritta in stagione ${n.season ?? '?'}, ${WINDOW_SHORT[n.window] ? `mercato ${WINDOW_SHORT[n.window]}` : n.window ?? '?'})`).join('\n')}`;
}

// ---------- candidates (phase 4) ----------

export const CANDIDATE_STATUS = { watch: 'in osservazione', signed: 'preso', dropped: 'scartato' };
const surnameOf = (name) => String(name ?? '').trim().split(/\s+/).pop();
const fitText = (f) => (!f.inRole ? 'nessun fit: non è tra i suoi ruoli' : f.score == null ? 'fit ? (attributi insufficienti)' : `fit ${f.score}${f.heightOff ? `, altezza ${f.heightOff > 0 ? '+' : ''}${f.heightOff} cm dal range` : ''}${f.natural ? '' : ' (ruolo secondario)'}`);

const weakText = (f) => (f?.weak?.length ? ` (${f.weak.map((w) => `${ATTR_ABBR[w.attr] ?? w.attr} ${w.value} sotto ${w.min}`).join(', ')})` : '');

function rolesContext(players) {
  const xi = bestEleven(players);
  const inXI = new Set(xi.filter((r) => r.p).map((r) => r.p.id));
  return `FORMAZIONE MIGLIORE PER FIT (calcolata dal codice: ogni giocatore in un solo ruolo)
${xi.map(({ slot, p, fit }) => `- ${slot.id}, ${slot.label}: ${p ? `${p.name}, fit ${fit.score ?? `? (OVR ${p.ovr ?? '?'})`}${fit.natural ? '' : ' (ruolo secondario)'}${fit.wrongFoot ? ' (piede opposto)' : ''}${weakText(fit)}` : `VUOTO: nessuno della rosa lo ha tra i suoi ruoli con fit almeno ${FIT_MIN}`}`).join('\n')}

ALTERNATIVE PER RUOLO (fit 0-99 per quel ruolo; lo stesso giocatore può comparire in più ruoli)
${squadByRole(players).map(({ slot, players: ps }) => `- ${slot.id} (${slot.height[0]}-${slot.height[1]} cm${slot.foot ? `, piede ${slot.foot.toLowerCase()}` : ''}): ${ps.filter((x) => !inXI.has(x.p.id) || xi.find((r) => r.slot.id === slot.id)?.p?.id === x.p.id).slice(0, 4).map(({ p, fit }) => `${surnameOf(p.name)} fit ${fit.score ?? `? (OVR ${p.ovr ?? '?'})`}${fit.natural ? '' : '*'}${weakText(fit)}`).join(', ') || 'nessuno'}`).join('\n')}
(Il fit si calcola solo nei ruoli del giocatore, principale e secondari: * = ruolo secondario, ${ALT_ROLE_PENALTY} punti in meno. Soglie: sotto un minimo indispensabile per il ruolo il fit cala.)`;
}

/** The candidate's role: the one chosen for him, or the one he fits best. */
export const candidateSlot = (c) => SLOT_BY_ID[c.slot] ?? SLOT_BY_ID[bestSlot(c).slot] ?? ROLE_SLOTS.find((s) => positionsOf(c).some((x) => s.positions.includes(x))) ?? ROLE_SLOTS[0];

/** Fit for the candidate's role and the best squad player in it, for the comparison. */
export function candidateFit(c, players) {
  const slot = candidateSlot(c);
  const fit = fitFor(c, slot);
  const best = squadByRole(players).find((r) => r.slot.id === slot.id)?.players[0] ?? null;
  return { slot, fit, best, diff: fit.score != null && best?.fit.score != null ? fit.score - best.fit.score : null };
}

export const candidateCost = (R, c) => R.operationCost({ fee: c.askingFee ?? 0, wage: c.askingWage ?? 0 });

function candidateLine(R, c, players) {
  const { slot, fit, best, diff } = candidateFit(c, players);
  const attrs = Object.entries(c.attributes ?? {}).map(([k, v]) => `${ATTR_ABBR[k] ?? k} ${v}`).join(' ');
  const sr = c.search;
  return [
    `${sr ? `${sr.rank}° ` : ''}${c.name} · ${c.position ?? '?'}${c.altPositions ? ` (anche ${c.altPositions})` : ''} · ${c.age ?? '?'} anni`,
    `OVR ${c.ovr ?? '?'}${c.potential ? `/POT ${c.potential}` : ''}`,
    c.nationality ? `${c.nationality}${R.isForeign(c) ? ' (extra UK/IRL)' : ''}` : 'nazionalità ?',
    [c.foot, c.height ? `${c.height} cm` : ''].filter(Boolean).join(', '),
    c.loan ? `in prestito da ${c.loan.parentClub || c.fromClub || '?'}` : `da ${c.fromClub || '?'}${c.fromLeague ? ` (${c.fromLeague})` : ''}`,
    `chiede ${c.loan ? '' : `cartellino ${eur(c.askingFee)} e `}${eur(c.askingWage)}/sett (costo sul budget ${eur(candidateCost(R, c))})`,
    `per ${slot.id}: ${fitText(fit)}${best ? `, migliore in rosa ${surnameOf(best.p.name)} ${best.fit.score ?? '?'}${diff != null ? ` (${diff > 0 ? '+' : ''}${diff})` : ''}` : ', nessuno in rosa per il ruolo'}`,
    sr?.avoid ? 'SCONSIGLIATO' : '',
    sr?.cap && (sr.cap.fee != null || sr.cap.wage != null) ? `tetto: ${sr.cap.fee != null ? `cartellino ${eur(sr.cap.fee)}` : ''}${sr.cap.wage != null ? ` ingaggio ${eur(sr.cap.wage)}/sett` : ''}${sr.cap.years ? `, ${sr.cap.years} anni` : ''}` : '',
    sr?.why ? `perché: ${sr.why}` : '',
    c.notes ? `note: ${c.notes}` : '',
    psText(c),
    attrs,
  ].filter(Boolean).join(' · ');
}

/** The open identikit search a loose profile belongs to: the one for its role, if there is exactly one. */
export function identikitFor(c, searches = []) {
  const slot = c.slot ?? candidateSlotId(c);
  const open = searches.filter((s) => s.status === 'open' && s.identikit && s.slot === slot);
  return open.length === 1 ? open[0] : null;
}
const candidateSlotId = (c) => candidateSlot(c).id;

function candidatesContext({ R, players, candidates, searches = [] }) {
  const open = candidates.filter((c) => c.status === 'watch');
  const kits = searches.filter((s) => s.status === 'open' && s.identikit).sort((a, b) => (a.identikit.priority ?? 99) - (b.identikit.priority ?? 99));
  if (!open.length && !kits.length) return 'RICERCHE E CANDIDATI DI MERCATO\nNessuna ricerca aperta e nessun candidato.';
  const bySearch = new Map();
  for (const c of open.filter((x) => x.search?.id)) {
    if (!bySearch.has(c.search.id)) bySearch.set(c.search.id, { label: c.search.label, list: [] });
    bySearch.get(c.search.id).list.push(c);
  }
  const loose = open.filter((c) => !c.search?.id);
  const kitOf = (c) => searches.find((s) => s.id === c.search?.id)?.identikit ?? identikitFor(c, searches)?.identikit;
  const line = (c) => { const k = kitOf(c); const miss = k ? identikitMisses(c, k) : []; return `- ${candidateLine(R, c, players)}${k ? ` · identikit: ${miss.length ? `fuori per ${miss.join(', ')}` : 'rispettato'}` : ''}`; };
  const blocks = [];
  for (const s of kits) {
    const ranked = bySearch.get(s.id)?.list ?? [];
    const arrived = loose.filter((c) => identikitFor(c, searches)?.id === s.id);
    blocks.push(`Ricerca "${s.label}" per ${s.slot}${s.identikit.priority ? `, priorità ${s.identikit.priority}` : ''}: identikit (${s.identikit.why})\n  ${identikitLines(s.identikit).join('\n  ')}\n${ranked.length
      ? `In ordine di preferenza:\n${ranked.sort((a, b) => a.search.rank - b.search.rank).map(line).join('\n')}`
      : arrived.length ? `Profili arrivati, da ordinare:\n${arrived.map(line).join('\n')}` : 'Profili: non ancora arrivati (gli utenti li cercano in FC con questo identikit).'}`);
    bySearch.delete(s.id);
  }
  for (const g of bySearch.values()) blocks.push(`Ricerca "${g.label}" (in ordine di preferenza):\n${g.list.sort((a, b) => a.search.rank - b.search.rank).map(line).join('\n')}`);
  const rest = loose.filter((c) => !identikitFor(c, searches));
  if (rest.length) blocks.push(`Da ordinare:\n${rest.map(line).join('\n')}`);
  return `RICERCHE E CANDIDATI DI MERCATO\n${blocks.join('\n')}`;
}

const dec = (n, d) => n.toFixed(d).replace('.', ',');
const PHASE_IT = { mid: 'a metà stagione', end: 'a fine stagione', other: 'durante la stagione' };

/** The latest league table as the DoF reads it: our row, the zones around us, attack and defence against the league. */
export function standingsContext({ R, career, reports = [] }) {
  const divId = R.rulebook.divisions[career.division] ? career.division : 'league-one';
  // Only this season's tables: last season's final one is in STAGIONI CONCLUSE.
  reports = reports.filter((r) => r.season == null || r.season === career.season?.number);
  const rep = reports[0];
  if (!rep?.table?.length) return 'SITUAZIONE IN CAMPIONATO\nNessuna classifica ricevuta in questa stagione.';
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

export const PROPOSAL_TOOL = {
  name: 'proponi_decisione',
  description: "Propone una decisione di mercato, o registra un'operazione che gli utenti hanno già concluso in FC (concluso: true). Il codice controlla le regole del club: se passa, la registra (concluso) o crea una scheda che un utente conferma; altrimenti risponde con i vincoli violati o le motivazioni mancanti da correggere. Le cifre sono in euro, senza simboli; gli ingaggi sono settimanali.",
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
      concluso: { type: 'boolean', description: "true solo se gli utenti ti hanno detto che l'operazione è già fatta in FC, con queste cifre: viene registrata subito, senza conferma (si può annullare). Altrimenti false: diventa una proposta da confermare." },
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

const ATTR_BY_NAME = Object.fromEntries(Object.entries(ATTR_ABBR).flatMap(([name, abbr]) => [[norm(name), name], [norm(abbr), name]]));

// A candidate's profile, as the DoF passes it from the chat.
const PROFILE_PROPS = {
  nome: { type: 'string' }, eta: { type: 'integer' }, ruolo: { type: 'string', enum: POSITIONS }, ruoli_alternativi: { type: 'string', description: 'Sigle separate da virgole' },
  ovr: { type: 'integer' }, potenziale: { type: 'integer' }, nazionalita: { type: 'string', description: 'Codice a tre lettere' }, altezza: { type: 'integer', description: 'cm' },
  piede: { type: 'string', enum: ['Destro', 'Sinistro'] }, valore: { type: 'number' }, club: { type: 'string' }, campionato: { type: 'string' },
  prestito: { type: 'boolean', description: 'true se arriva in prestito' }, prestito_da_campionato: { type: 'string', enum: ['league-two', 'league-one', 'championship', 'premier-league', 'other'] },
  prezzo_richiesto: { type: 'number', description: 'Cartellino richiesto (0 per uno svincolato)' }, ingaggio_richiesto: { type: 'number', description: 'Ingaggio settimanale richiesto' },
  attributi: { type: 'object', description: 'Attributi con le abbreviazioni di FC 26 (VSc, Acc, PasC, Let, Tuf…) o i nomi completi', additionalProperties: { type: 'integer' } },
  playstyles: { type: 'array', items: { type: 'string' }, description: 'PlayStyles come li mostra il gioco; un PlayStyle+ con il + finale (es. "Rapido+")' },
  note: { type: 'string' },
};

export const RANKING_TOOL = {
  name: 'classifica_candidati',
  description: "Salva una ricerca di mercato: i profili per un ruolo in ordine di preferenza, dal preferito all'ultimo, ognuno con il perché. Un profilo già tra i candidati si indica con il solo nome; uno nuovo con i suoi dati (almeno età e ruolo). Il codice calcola il fit e controlla regole e budget; se un profilo non sconsigliato non si può comprare, risponde con i problemi. Cifre in euro senza simboli, ingaggi settimanali.",
  inputSchema: {
    type: 'object',
    properties: {
      ricerca: { type: 'string', description: 'Nome breve della ricerca, es. "Torre per l\'attacco"' },
      ruolo_obiettivo: { type: 'string', enum: ROLE_SLOTS.map((x) => x.id), description: 'Il ruolo del nostro modulo per cui li valutiamo' },
      candidati: {
        type: 'array', minItems: 1, description: "In ordine di preferenza: il primo è il preferito",
        items: {
          type: 'object',
          properties: {
            ...PROFILE_PROPS,
            perche: { type: 'string', description: 'Perché in questa posizione: fit, attributi, altezza, età, costo' },
            sconsigliato: { type: 'boolean', description: 'true se non lo prenderesti comunque' },
            tetto_cartellino: { type: 'number', description: 'Oltre questo cartellino si passa al successivo' },
            tetto_ingaggio: { type: 'number', description: 'Oltre questo ingaggio settimanale si passa al successivo' },
            anni: { type: 'integer', description: 'Anni di contratto da offrire' },
          },
          required: ['nome', 'perche'],
        },
      },
    },
    required: ['ricerca', 'ruolo_obiettivo', 'candidati'],
  },
};

const numOrNull = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

function readRationaleInput(input) {
  return {
    reasons: (input.ragioni ?? []).map((r) => ({ type: REASON_TYPES.includes(r.tipo) ? r.tipo : 'other', text: String(r.testo ?? '').trim() })).filter((r) => r.text),
    against: (input.nonostante ?? []).map((a) => ({ rule: a.regola || undefined, text: String(a.testo ?? '').trim() })).filter((a) => a.text),
    short: String(input.forma_breve ?? '').trim().slice(0, 150),
  };
}

/** A profile from the DoF -> candidate fields (without status and bookkeeping), or an error for the model. */
export function readCandidate(input) {
  const name = String(input?.nome ?? '').trim();
  if (!name) return { error: 'Manca il nome.' };
  if (numOrNull(input.eta) == null || !input.ruolo) return { error: 'Servono almeno età e ruolo.' };
  const attributes = {};
  for (const [k, v] of Object.entries(input.attributi ?? {})) {
    const nm = ATTR_BY_NAME[norm(k)];
    if (nm && numOrNull(v) != null) attributes[nm] = Number(v);
  }
  const loan = input.prestito ? { parentClub: input.club || '', parentDivision: input.prestito_da_campionato || undefined } : null;
  return {
    candidate: {
      name, position: input.ruolo, altPositions: input.ruoli_alternativi || undefined, age: numOrNull(input.eta), ovr: numOrNull(input.ovr), potential: numOrNull(input.potenziale),
      nationality: input.nazionalita ? String(input.nazionalita).toUpperCase() : undefined, height: numOrNull(input.altezza), foot: input.piede || undefined, value: numOrNull(input.valore),
      fromClub: input.club || undefined, fromLeague: input.campionato || undefined, loan, askingFee: loan ? 0 : numOrNull(input.prezzo_richiesto), askingWage: numOrNull(input.ingaggio_richiesto),
      attributes, playStyles: input.playstyles ? parsePlayStyles(input.playstyles) : undefined, notes: input.note || undefined,
    },
  };
}

/**
 * classifica_candidati input -> { label, slot, entries: [{ existing, data, rank, why, avoid, cap }] }, or an error for
 * the model. existing: the open candidate with that name, if any; data: the profile fields from the input, merged over
 * it. Checking the rules is up to the caller, who knows the club.
 */
// ---------- identikit: the profile the group searches for in FC before bringing 4-5 names ----------

export const IDENTIKIT_TOOL = {
  name: 'definisci_identikit',
  description: "Apre una ricerca di mercato con l'identikit del giocatore che serve: i requisiti con cui gli utenti cercano in FC i 4-5 profili da mandarti. Il codice controlla che il tetto di spesa rispetti budget e regole; se no risponde con i problemi. Cifre in euro senza simboli, ingaggi settimanali.",
  inputSchema: {
    type: 'object',
    properties: {
      ricerca: { type: 'string', description: 'Nome breve della ricerca, es. "Torre per l\'attacco". Lo stesso nome va poi in classifica_candidati.' },
      ruolo_obiettivo: { type: 'string', enum: ROLE_SLOTS.map((x) => x.id), description: 'Il ruolo del nostro modulo da coprire' },
      priorita: { type: 'integer', description: '1 = il punto debole più urgente; gli identikit si mostrano in questo ordine' },
      perche: { type: 'string', description: 'Che cosa manca alla rosa per questo ruolo, con i numeri (fit dei titolari, età, contratti)' },
      ruoli_fc: { type: 'string', description: 'Ruoli da filtrare nella ricerca di FC, es. "DC" o "CDC, CC"' },
      eta_min: { type: 'integer' }, eta_max: { type: 'integer' },
      ovr_min: { type: 'integer' }, potenziale_min: { type: 'integer' },
      altezza_min: { type: 'integer', description: 'cm' }, altezza_max: { type: 'integer', description: 'cm' },
      piede: { type: 'string', enum: ['Destro', 'Sinistro', 'Indifferente'] },
      attributi_minimi: {
        type: 'array', maxItems: 6, description: 'Gli attributi indispensabili, dal più importante: abbreviazione (es. PasC) o nome',
        items: { type: 'object', properties: { attributo: { type: 'string' }, minimo: { type: 'integer' } }, required: ['attributo', 'minimo'] },
      },
      playstyles: { type: 'array', items: { type: 'string' }, description: 'PlayStyles che aiutano nel ruolo (graditi, non obbligatori)' },
      cartellino_max: { type: 'number' }, ingaggio_max: { type: 'number', description: 'settimanale' }, anni: { type: 'integer', description: 'Anni di contratto da offrire' },
      note: { type: 'string', description: 'Dove cercare (campionati, svincolati, prestiti), quota stranieri, altro' },
    },
    required: ['ricerca', 'ruolo_obiettivo', 'perche'],
  },
};

const ATTR_BY_ANY = Object.fromEntries(Object.entries(ATTR_ABBR).flatMap(([name, abbr]) => [[norm(name), name], [norm(abbr), name]]));
const intOrNull = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));

/** The tool input as an identikit, or { error } for the model. */
export function readIdentikit(input) {
  const label = String(input?.ricerca ?? '').trim();
  const slot = input?.ruolo_obiettivo;
  if (!label) return { error: 'Manca il nome della ricerca.' };
  if (!SLOT_BY_ID[slot]) return { error: `Ruolo obiettivo sconosciuto: ${slot}. Usa uno di: ${ROLE_SLOTS.map((x) => x.id).join(', ')}.` };
  const why = String(input.perche ?? '').trim();
  if (!why) return { error: 'Scrivi il perché: che cosa manca alla rosa per questo ruolo.' };
  const attrs = [];
  const unknown = [];
  for (const a of input.attributi_minimi ?? []) {
    const name = ATTR_BY_ANY[norm(a?.attributo)];
    const min = intOrNull(a?.minimo);
    if (!name) unknown.push(String(a?.attributo ?? ''));
    else if (min != null) attrs.push({ attr: name, min });
  }
  if (unknown.length) return { error: `Attributi sconosciuti: ${unknown.join(', ')}. Usa le abbreviazioni (${Object.values(ATTR_ABBR).join(', ')}) o i nomi.` };
  const range = (a, b) => (intOrNull(a) == null && intOrNull(b) == null ? undefined : [intOrNull(a), intOrNull(b)]);
  const foot = ['Destro', 'Sinistro'].includes(input.piede) ? input.piede : undefined;
  const cap = { fee: intOrNull(input.cartellino_max), wage: intOrNull(input.ingaggio_max), years: intOrNull(input.anni) };
  return {
    label, slot,
    identikit: dropUndef({
      why, priority: intOrNull(input.priorita) ?? undefined, fcRoles: String(input.ruoli_fc ?? '').trim() || undefined,
      age: range(input.eta_min, input.eta_max), ovrMin: intOrNull(input.ovr_min) ?? undefined, potMin: intOrNull(input.potenziale_min) ?? undefined,
      height: range(input.altezza_min, input.altezza_max), foot,
      attrs: attrs.length ? attrs : undefined,
      playStyles: (input.playstyles ?? []).map((x) => String(x).trim()).filter(Boolean),
      cap: Object.values(cap).some((v) => v != null) ? dropUndef(cap) : undefined,
      notes: String(input.note ?? '').trim() || undefined,
    }),
  };
}

function dropUndef(o) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
}

/** Where a profile falls outside the identikit, in words: [] when it fits (unknown data does not count against it). */
export function identikitMisses(c, k = {}) {
  const m = [];
  const a = c.attributes ?? {};
  const [aMin, aMax] = k.age ?? [];
  if (aMin != null && c.age != null && c.age < aMin) m.push(`età ${c.age} sotto ${aMin}`);
  if (aMax != null && c.age != null && c.age > aMax) m.push(`età ${c.age} sopra ${aMax}`);
  if (k.ovrMin != null && c.ovr != null && c.ovr < k.ovrMin) m.push(`OVR ${c.ovr} sotto ${k.ovrMin}`);
  if (k.potMin != null && c.potential != null && c.potential < k.potMin) m.push(`potenziale ${c.potential} sotto ${k.potMin}`);
  const [hMin, hMax] = k.height ?? [];
  if (hMin != null && c.height != null && c.height < hMin) m.push(`${c.height} cm sotto ${hMin}`);
  if (hMax != null && c.height != null && c.height > hMax) m.push(`${c.height} cm sopra ${hMax}`);
  if (k.foot && c.foot && c.foot !== k.foot) m.push(`piede ${c.foot.toLowerCase()}`);
  for (const { attr, min } of k.attrs ?? []) if (a[attr] != null && a[attr] < min) m.push(`${ATTR_ABBR[attr] ?? attr} ${a[attr]} sotto ${min}`);
  if (k.cap?.fee != null && !c.loan && c.askingFee != null && c.askingFee > k.cap.fee) m.push(`prezzo ${eur(c.askingFee)} oltre ${eur(k.cap.fee)}`);
  if (k.cap?.wage != null && c.askingWage != null && c.askingWage > k.cap.wage) m.push(`ingaggio ${eur(c.askingWage)} oltre ${eur(k.cap.wage)}`);
  return m;
}

/** The identikit as lines of text: for the page, the copy to share and the prompt. */
export function identikitLines(k = {}) {
  const r = (x, unit = '') => (x?.[0] != null && x?.[1] != null ? `${x[0]}-${x[1]}${unit}` : x?.[0] != null ? `almeno ${x[0]}${unit}` : x?.[1] != null ? `fino a ${x[1]}${unit}` : '');
  const base = [
    k.fcRoles ? `ruolo in FC ${k.fcRoles}` : '', k.age ? `età ${r(k.age)}` : '', k.ovrMin != null ? `OVR almeno ${k.ovrMin}` : '',
    k.potMin != null ? `potenziale almeno ${k.potMin}` : '', k.height ? `altezza ${r(k.height, ' cm')}` : '', k.foot ? `piede ${k.foot.toLowerCase()}` : '',
  ].filter(Boolean);
  const cap = k.cap ? [k.cap.fee != null ? `cartellino fino a ${eur(k.cap.fee)}` : '', k.cap.wage != null ? `ingaggio fino a ${eur(k.cap.wage)}/sett` : '', k.cap.years ? `${k.cap.years} anni` : ''].filter(Boolean) : [];
  return [
    base.length ? base.join(' · ') : '',
    k.attrs?.length ? `Attributi indispensabili: ${k.attrs.map((x) => `${ATTR_ABBR[x.attr] ?? x.attr} ${x.min}+`).join(', ')}` : '',
    k.playStyles?.length ? `PlayStyles graditi: ${k.playStyles.join(', ')}` : '',
    cap.length ? `Tetto: ${cap.join(', ')}` : '',
    k.notes ? `Note: ${k.notes}` : '',
  ].filter(Boolean);
}

export function readRanking(input, candidates) {
  const label = String(input?.ricerca ?? '').trim();
  const slot = input?.ruolo_obiettivo;
  if (!label) return { error: 'Manca il nome della ricerca.' };
  if (!SLOT_BY_ID[slot]) return { error: `Ruolo obiettivo sconosciuto: ${slot}. Usa uno di: ${ROLE_SLOTS.map((x) => x.id).join(', ')}.` };
  const list = input.candidati ?? [];
  if (!list.length) return { error: 'Serve almeno un candidato.' };
  const open = candidates.filter((c) => c.status === 'watch');
  const entries = [];
  const seen = new Set();
  for (const [i, e] of list.entries()) {
    const name = String(e?.nome ?? '').trim();
    const why = String(e?.perche ?? '').trim();
    if (!name) return { error: `Il candidato in posizione ${i + 1} non ha il nome.` };
    if (!why) return { error: `Manca il perché per ${name}.` };
    const { player: existing, candidates: found } = findPlayer(open, name);
    if (!existing && found.length > 1) return { error: `Nome ambiguo: ${found.map((c) => c.name).join(', ')}.` };
    let data = {};
    if (e.eta != null || e.ruolo) {
      const r = readCandidate({ ...(existing ? { eta: existing.age, ruolo: existing.position } : {}), ...e, nome: existing?.name ?? name });
      if (r.error) return { error: `${name}: ${r.error}` };
      data = Object.fromEntries(Object.entries(r.candidate).filter(([, v]) => v != null && !(typeof v === 'object' && !Object.keys(v).length)));
    } else if (!existing) {
      return { error: `${name} non è tra i candidati: passa almeno età e ruolo (e tutti i dati che hai). Candidati da ordinare: ${open.map((c) => c.name).join(', ') || 'nessuno'}.` };
    }
    const key = norm(existing?.name ?? name);
    if (seen.has(key)) return { error: `${name} compare due volte.` };
    seen.add(key);
    entries.push({
      existing: existing ?? null, data, rank: i + 1, why, avoid: !!e.sconsigliato,
      cap: { fee: numOrNull(e.tetto_cartellino), wage: numOrNull(e.tetto_ingaggio), years: numOrNull(e.anni) },
    });
  }
  return { label, slot, entries };
}

/** Finds a player by name: exact (ignoring case and accents), then by surname. */
// FC's six summary ratings of an outfield player, from his detailed attributes, as the game computes them. Photos of
// the screens show both, so a misread number shows up as a summary that does not add up.
export const FACE_STATS = {
  Velocità: { Accelerazione: 0.45, 'Velocità scatto': 0.55 },
  Tiro: { Finalizzazione: 0.45, 'Tiri dalla distanza': 0.2, 'Potenza tiro': 0.2, 'Posizionamento in attacco': 0.05, Rigori: 0.05, 'Tiri al volo': 0.05 },
  Passaggi: { 'Passaggio corto': 0.35, Visione: 0.2, Cross: 0.2, 'Passaggio lungo': 0.15, 'Precisione punizioni': 0.05, Effetto: 0.05 },
  Dribbling: { Dribbling: 0.5, 'Controllo palla': 0.35, Agilità: 0.1, Equilibrio: 0.05 },
  Difesa: { 'Lettura difensiva': 0.3, 'Contrasto in piedi': 0.3, Intercettazioni: 0.2, 'Precisione di testa': 0.1, Scivolata: 0.1 },
  Fisico: { Forza: 0.5, Resistenza: 0.25, Aggressività: 0.2, Elevazione: 0.05 },
};

/** The summaries read on screen against those computed from the attributes read: { checked, bad: [{stat, read, computed}] }. */
export function faceCheck(attributes = {}, faces = {}) {
  const bad = [];
  let checked = 0;
  for (const [stat, w] of Object.entries(FACE_STATS)) {
    const read = faces[stat];
    if (read == null || Object.keys(w).some((a) => attributes[a] == null)) continue;
    checked++;
    const computed = Object.entries(w).reduce((sum, [a, k]) => sum + attributes[a] * k, 0);
    // The game rounds to the nearest point: read right, the two are within half a point.
    if (Math.abs(computed - read) > 0.6) bad.push({ stat, read, computed: Math.round(computed) });
  }
  return { checked, bad };
}

/** Same player under two spellings: "L. Rossi", "Luca Rossi" and "ROSSI" match; "L. Rossi" and "T. Rossi" do not. */
export function namesMatch(a, b) {
  const split = (s) => norm(s).replace(/\./g, '. ').split(/\s+/).filter(Boolean);
  const x = split(a);
  const y = split(b);
  if (!x.length || !y.length) return false;
  if (x.join(' ') === y.join(' ')) return true;
  if (x[x.length - 1] !== y[y.length - 1]) return false;
  // Same surname: the first names, where both are there, must start with the same letter.
  return x.length === 1 || y.length === 1 || x[0][0] === y[0][0];
}

/** The one item of `list` whose name is the same player as `name`, or null when none or more than one is. */
export function matchByName(list, name) {
  const exact = list.filter((p) => norm(p.name) === norm(name));
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const like = list.filter((p) => namesMatch(p.name, name));
  return like.length === 1 ? like[0] : null;
}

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
export function readProposal(input, players, candidates = []) {
  const kind = KIND_BY_TIPO[input?.tipo];
  if (!kind) return { error: `Tipo di decisione sconosciuto: ${input?.tipo}.` };
  const rationale = readRationaleInput(input);
  if (!rationale.reasons.length) return { error: 'Serve almeno una ragione.' };
  if (!rationale.short) return { error: 'Serve la forma breve.' };
  const name = String(input.giocatore ?? '').trim();
  if (!name) return { error: 'Manca il nome del giocatore.' };
  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

  if (SIGNING_KINDS.includes(kind)) {
    // A saved candidate supplies the player's data the model leaves out.
    const cand = findPlayer(candidates.filter((c) => c.status === 'watch'), name).player;
    const n = {
      ...(cand ? { eta: cand.age, ruolo: cand.position, ruoli_alternativi: cand.altPositions, ovr: cand.ovr, potenziale: cand.potential, nazionalita: cand.nationality, altezza: cand.height, piede: cand.foot, valore: cand.value, club_provenienza: cand.loan?.parentClub || cand.fromClub, prestito_da_campionato: cand.loan?.parentDivision } : {}),
      ...Object.fromEntries(Object.entries(input.nuovo_giocatore ?? {}).filter(([, v]) => v != null && v !== '')),
    };
    if (num(n.eta) == null || !n.ruolo) return { error: "Per un giocatore che arriva servono almeno età e ruolo (nuovo_giocatore.eta, nuovo_giocatore.ruolo), oppure salvalo prima come candidato." };
    if (players.some((p) => (p.status ?? 'active') === 'active' && norm(p.name) === norm(name))) return { error: `${name} è già in rosa.` };
    const loan = kind === 'loanIn' ? { parentClub: n.club_provenienza || '', parentDivision: n.prestito_da_campionato || undefined } : null;
    const player = {
      name, position: n.ruolo, altPositions: n.ruoli_alternativi || undefined, age: num(n.eta), nationality: n.nazionalita ? String(n.nazionalita).toUpperCase() : undefined,
      ovr: num(n.ovr), potential: num(n.potenziale), height: num(n.altezza), foot: n.piede || undefined, wage: num(input.ingaggio) ?? 0, value: num(n.valore),
      fromClub: n.club_provenienza || undefined, loan, attributes: cand?.attributes ?? {}, playStyles: cand?.playStyles,
    };
    if (!loan && num(input.anni) == null) return { error: 'Servono gli anni di contratto.' };
    return { proposal: { kind, playerName: cand?.name ?? name, candidateId: cand?.id, player: cand ? { ...player, name: cand.name } : player, op: { kind, fee: num(input.cartellino) ?? 0, years: num(input.anni), marquee: !!input.colpo_stagionale }, rationale } };
  }

  const { player, candidates: matches } = findPlayer(players, name);
  if (!player) {
    return { error: matches.length ? `Nome ambiguo: ${matches.map((p) => p.name).join(', ')}. Usa il nome esatto.` : `${name} non è in rosa. Giocatori: ${players.map((p) => p.name).join(', ')}.` };
  }
  const status = player.status ?? 'active';
  if (kind === 'return' && status !== 'loanedOut') return { error: `${player.name} non è in prestito ad altri club.` };
  if (kind !== 'return' && status !== 'active') return { error: `${player.name} non è più in rosa.` };
  const d = { kind, years: num(input.anni), wage: num(input.ingaggio) ?? player.wage ?? 0, fee: num(input.cartellino) ?? 0, sellOn: num(input.percentuale_rivendita), club: input.club || undefined, releaseCost: num(input.costo_svincolo) ?? 0 };
  if (kind === 'renewal' && d.years == null) return { error: 'Servono gli anni di rinnovo.' };
  return { proposal: { kind, playerName: player.name, playerId: player.id, d, rationale } };
}
