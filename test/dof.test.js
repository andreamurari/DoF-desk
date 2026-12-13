import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRules } from '../src/rules/validators.js';
import * as dof from '../app/dof.js';
import { buildPrompt, clubContext, findPlayer, findTeam, readProposal, readStandings, standingsContext, systemPrompt, zoneOf } from '../app/dof.js';

const R = createRules(JSON.parse(readFileSync(new URL('../src/rules/rulebook.json', import.meta.url), 'utf8')));

// Invented players: no real career data in the repo.
const players = [
  { id: 'a', name: 'A. Rossi', position: 'POR', age: 25, ovr: 70, wage: 3000, contractUntil: 2029, status: 'active', attributes: { Riflessi: 70 } },
  { id: 'b', name: 'B. Bianchi', position: 'ATT', age: 30, ovr: 72, wage: 6000, contractUntil: 2028, status: 'active', rationales: [{ kind: 'transfer', short: 'Fin 76, preso a poco' }] },
  { id: 'c', name: 'C. Verdi', position: 'DC', age: 19, ovr: 60, wage: 500, status: 'loanedOut' },
  { id: 'd', name: 'D. Rossi', position: 'CC', age: 22, ovr: 64, wage: 1500, status: 'active' },
];
const career = { club: 'Club di prova', division: 'league-one', formation: '5-3-2', season: { number: 3, year: 2027, marqueeUsed: 0 }, window: { label: 'Mercato estivo', budgetStart: 1000000, budgetRemaining: 800000, foreignersSigned: 1 } };
const why = { ragioni: [{ tipo: 'fit', testo: 'Rif 70' }], forma_breve: 'Titolare tra i pali' };

describe('finding players', () => {
  test('by full name, ignoring case and accents', () => {
    assert.equal(findPlayer(players, 'b. bianchi').player.id, 'b');
  });
  test('by surname when it is unique', () => {
    assert.equal(findPlayer(players, 'Bianchi').player.id, 'b');
  });
  test('an ambiguous surname gives the candidates', () => {
    const r = findPlayer(players, 'Rossi');
    assert.equal(r.player, null);
    assert.deepEqual(r.candidates.map((p) => p.id).sort(), ['a', 'd']);
  });
});

describe('reading proposals', () => {
  test('a renewal of a squad player', () => {
    const { proposal } = readProposal({ tipo: 'rinnovo', giocatore: 'A. Rossi', anni: 3, ingaggio: 3500, ...why }, players);
    assert.equal(proposal.kind, 'renewal');
    assert.equal(proposal.playerId, 'a');
    assert.deepEqual([proposal.d.years, proposal.d.wage], [3, 3500]);
    assert.equal(proposal.rationale.short, 'Titolare tra i pali');
  });
  test('a signing keeps the new player data and the deal', () => {
    const { proposal } = readProposal({ tipo: 'acquisto', giocatore: 'E. Neri', nuovo_giocatore: { eta: 24, ruolo: 'DC', ovr: 68, nazionalita: 'sco' }, cartellino: 600000, anni: 3, ingaggio: 2000, ...why }, players);
    assert.equal(proposal.kind, 'transfer');
    assert.deepEqual([proposal.player.age, proposal.player.nationality, proposal.player.wage], [24, 'SCO', 2000]);
    assert.deepEqual(proposal.op, { kind: 'transfer', fee: 600000, years: 3, marquee: false });
  });
  test('a loan in carries the loan', () => {
    const { proposal } = readProposal({ tipo: 'prestito_entrata', giocatore: 'F. Gialli', nuovo_giocatore: { eta: 20, ruolo: 'AS', club_provenienza: 'Club X', prestito_da_campionato: 'championship' }, ingaggio: 800, ...why }, players);
    assert.deepEqual(proposal.player.loan, { parentClub: 'Club X', parentDivision: 'championship' });
  });
  test('errors the model can act on', () => {
    assert.match(readProposal({ tipo: 'rinnovo', giocatore: 'Rossi', anni: 2, ...why }, players).error, /ambiguo/);
    assert.match(readProposal({ tipo: 'cessione', giocatore: 'Z. Nessuno', ...why }, players).error, /non è in rosa/);
    assert.match(readProposal({ tipo: 'rientro', giocatore: 'A. Rossi', ...why }, players).error, /non è in prestito/);
    assert.match(readProposal({ tipo: 'cessione', giocatore: 'C. Verdi', ...why }, players).error, /non è più in rosa/);
    assert.match(readProposal({ tipo: 'acquisto', giocatore: 'B. Bianchi', nuovo_giocatore: { eta: 30, ruolo: 'ATT' }, anni: 1, ...why }, players).error, /già in rosa/);
    assert.match(readProposal({ tipo: 'rinnovo', giocatore: 'A. Rossi', ragioni: [], forma_breve: 'x' }, players).error, /ragione/);
  });
  test('a return from loan is allowed for a loaned-out player', () => {
    assert.equal(readProposal({ tipo: 'rientro', giocatore: 'Verdi', ...why }, players).proposal.playerId, 'c');
  });
});

describe('the prompt', () => {
  test('carries the rules from the rulebook', () => {
    const s = systemPrompt({ R, career });
    assert.match(s, /fino a 23 anni max 5 anni; 24-29 anni max 3 anni; 30-32 anni max 2 anni; dai 33 anni max 1 anno/);
    assert.match(s, /max 2 per finestra/);
    assert.match(s, /cap 72/);
    assert.match(s, /× 52/);
  });
  test('carries the club, the squad with rationales and the conversation', () => {
    const c = clubContext({ R, career, players, events: [] });
    assert.match(c, /Budget residuo €800\.000 su €1\.000\.000/);
    assert.match(c, /A\. Rossi · POR .*Rif 70/);
    assert.match(c, /ultima motivazione \(acquisto\): Fin 76, preso a poco/);
    assert.match(c, /IN PRESTITO AD ALTRI CLUB\n- C\. Verdi/);
    const p = buildPrompt({ R, career, players, events: [], history: [{ role: 'user', text: 'ciao', author: 'Ale' }, { role: 'assistant', text: 'eccomi' }], message: { text: 'rinnoviamo Rossi', author: 'Ale' } });
    assert.match(p, /Ale: ciao\n\nDS: eccomi/);
    assert.match(p, /NUOVO MESSAGGIO\nAle: rinnoviamo Rossi/);
  });
});

describe('league table', () => {
  // Invented teams.
  const rows = [
    ['Pos', 'Squadra', 'G', 'V', 'N', 'P', 'GF', 'GS', 'Pt'],
    ['2', 'Club B', '23', '14', '5', '4', '38', '20', '47'],
    ['1', 'Club A', '23', '15', '5', '3', '40', '18', '50'],
    ['3', 'Club di prova FC', '23', '13', '4', '6', '35', '25', '43'],
    ['6', 'Club F', '23', '10', '6', '7', '30', '28', '36'],
    ['21', 'Club U', '23', '5', '6', '12', '20', '35', '21'],
  ];
  const table = readStandings(rows);
  test('reads a pasted table with a header, sorted by position', () => {
    assert.deepEqual(table.map((r) => r.pos), [1, 2, 3, 6, 21]);
    assert.deepEqual(table[2], { pos: 3, team: 'Club di prova FC', played: 23, won: 13, drawn: 4, lost: 6, gf: 35, ga: 25, pts: 43 });
  });
  test('reads it without a header in the default order', () => {
    assert.equal(readStandings(rows.slice(1))[0].team, 'Club A');
  });
  test('finds our team by name', () => {
    assert.equal(findTeam(table, 'Club di prova').team, 'Club di prova FC');
  });
  test('zones by division', () => {
    assert.equal(zoneOf(R, 'league-one', 2), 'promozione diretta');
    assert.equal(zoneOf(R, 'league-one', 6), 'playoff');
    assert.equal(zoneOf(R, 'league-one', 21), 'retrocessione');
    assert.equal(zoneOf(R, 'league-one', 12), 'metà classifica');
    assert.equal(zoneOf(R, 'league-two', 3), 'promozione diretta');
  });
  test('the DoF reads our row, the gaps, attack and defence, and the trend', () => {
    const earlier = { season: 3, phase: 'other', at: 1, ourTeam: 'Club di prova FC', table: [{ pos: 8, team: 'Club di prova FC', played: 10, pts: 14, gf: 12, ga: 12 }] };
    const now = { season: 3, phase: 'mid', at: 2, ourTeam: 'Club di prova FC', table, notes: 'capocannoniere con 14 gol' };
    const c = standingsContext({ R, career, reports: [now, earlier] });
    assert.match(c, /Noi: 3° \(playoff\), 43 pt in 23 partite \(13V 4N 6P\), GF 35 GS 25/);
    assert.match(c, /Attacco: 3° del campionato/);
    assert.match(c, /Difesa: 3ª meno battuta/);
    assert.match(c, /ultimo posto promozione diretta \(2° Club B, 47 pt\): -4/);
    assert.match(c, /ultimo posto playoff \(6° Club F, 36 pt\): \+7/);
    assert.match(c, /1,40 punti a partita fino alla giornata 10, 2,23 da allora \(prima eravamo 8°\)/);
    assert.match(c, /Note degli utenti: capocannoniere/);
    assert.match(standingsContext({ R, career, reports: [] }), /Nessuna classifica/);
  });
});

describe('market: role fit, candidates, offer plans', () => {
  const { fitFor, bestSlot, squadByRole, SLOT_BY_ID, readCandidate, readRanking, readProposal, buildPrompt } = dof;
  const striker = { name: 'Tom Invented', position: 'ATT', age: 24, height: 189, attributes: { Forza: 80, Elevazione: 78, 'Precisione di testa': 76, Finalizzazione: 70, 'Velocità scatto': 60, Resistenza: 70, 'Posizionamento in attacco': 72 } };

  test('fit: weighted key attributes, height and role penalties', () => {
    const f = fitFor(striker, SLOT_BY_ID['ATT-D']);
    assert.equal(f.natural, true);
    assert.equal(f.heightOff, 0);
    assert.equal(f.score, Math.round((80 * 2 + 78 * 2 + 76 * 2 + 70 * 2 + 60 + 70 + 72) / 11));
    const short = fitFor({ ...striker, height: 176 }, SLOT_BY_ID['ATT-D']);
    assert.equal(short.heightOff, -10);
    assert.equal(short.score, f.score - 8);
    // only in his own roles: a CC has no fit as a striker; as alternative role it costs ALT_ROLE_PENALTY
    assert.equal(fitFor({ ...striker, position: 'CC' }, SLOT_BY_ID['ATT-D']).score, null);
    assert.equal(fitFor({ ...striker, position: 'CC' }, SLOT_BY_ID['ATT-D']).inRole, false);
    assert.equal(fitFor({ ...striker, position: 'CC', altPositions: 'ATT' }, SLOT_BY_ID['ATT-D']).score, f.score - dof.ALT_ROLE_PENALTY);
    assert.equal(bestSlot({ ...striker, position: 'COC' }).slot, null);
    assert.equal(fitFor({ ...striker, attributes: { Forza: 80 } }, SLOT_BY_ID['ATT-D']).score, null);
    assert.equal(bestSlot(striker).slot, 'ATT-D');
  });

  test('squad by role: only players who can play it, best first', () => {
    const rows = squadByRole([striker, { ...striker, name: 'B', height: 178, attributes: { ...striker.attributes } }, { name: 'C', position: 'POR', age: 30, status: 'out' }]);
    const att = rows.find((r) => r.slot.id === 'ATT-D').players.map((x) => x.p.name);
    assert.deepEqual(att, ['Tom Invented', 'B']);
    assert.deepEqual(rows.find((r) => r.slot.id === 'POR').players, []);
  });

  test('candidates: attribute abbreviations, loans', () => {
    const r = readCandidate({ nome: 'Tom Invented', eta: 24, ruolo: 'ATT', altezza: 189, attributi: { For: 80, Ele: 78, 'precisione di testa': 76, xyz: 3 }, prezzo_richiesto: 400000, ingaggio_richiesto: 3000 });
    assert.deepEqual(r.candidate.attributes, { Forza: 80, Elevazione: 78, 'Precisione di testa': 76 });
    assert.equal(r.candidate.askingFee, 400000);
    assert.equal(readCandidate({ nome: 'X', eta: 20, ruolo: 'DC', prestito: true, club: 'Big FC', prezzo_richiesto: 100 }).candidate.askingFee, 0);
    assert.match(readCandidate({ nome: 'X' }).error, /età e ruolo/);
  });

  test('ranking: saved candidates by name, new ones with their data, in order', () => {
    const cands = [{ id: 'c1', name: 'Tom Invented', status: 'watch', age: 24, position: 'ATT' }, { id: 'c2', name: 'Old Gone', status: 'dropped', age: 30, position: 'ATT' }];
    const r = readRanking({ ricerca: 'Torre', ruolo_obiettivo: 'ATT-D', candidati: [
      { nome: 'Invented', perche: 'Tes 76', tetto_cartellino: 450000 },
      { nome: 'New Guy', eta: 21, ruolo: 'ST', altezza: 188, attributi: { For: 70 }, perche: 'giovane', sconsigliato: true },
    ] }, cands);
    assert.equal(r.error, undefined);
    assert.deepEqual(r.entries.map((e) => [e.rank, e.existing?.id ?? null, e.avoid]), [[1, 'c1', false], [2, null, true]]);
    assert.equal(r.entries[0].cap.fee, 450000);
    assert.deepEqual(r.entries[1].data.attributes, { Forza: 70 });
    assert.match(readRanking({ ricerca: 'T', ruolo_obiettivo: 'ATT-D', candidati: [{ nome: 'Old Gone', perche: 'x' }] }, cands).error, /non è tra i candidati/);
    assert.match(readRanking({ ricerca: 'T', ruolo_obiettivo: 'ATT-D', candidati: [{ nome: 'Tom Invented' }] }, cands).error, /perché/);
    assert.match(readRanking({ ricerca: 'T', ruolo_obiettivo: 'LIBERO', candidati: [{ nome: 'Tom Invented', perche: 'x' }] }, cands).error, /Ruolo obiettivo/);
    assert.match(readRanking({ ricerca: 'T', ruolo_obiettivo: 'ATT-D', candidati: [{ nome: 'Tom Invented', perche: 'x' }, { nome: 'Invented', perche: 'y' }] }, cands).error, /due volte/);
  });

  test('a signing proposal takes the saved candidate data', () => {
    const cands = [{ id: 'c1', name: 'Tom Invented', status: 'watch', age: 24, position: 'ATT', nationality: 'NED', height: 189, ovr: 66, attributes: { Forza: 80 } }];
    const r = readProposal({ tipo: 'acquisto', giocatore: 'Tom Invented', cartellino: 420000, ingaggio: 3400, anni: 3, ragioni: [{ tipo: 'fit', testo: 'Torre' }], forma_breve: 'Torre' }, [], cands);
    assert.equal(r.error, undefined);
    assert.equal(r.proposal.candidateId, 'c1');
    assert.equal(r.proposal.player.nationality, 'NED');
    assert.deepEqual(r.proposal.player.attributes, { Forza: 80 });
  });

  test('the prompt lists squad by role and open candidates with fit and cost', () => {
    const career = { club: 'Invented Town', division: 'league-one', season: { number: 1, year: 2026 }, window: { label: 'Mercato estivo', budgetRemaining: 1000000 } };
    const prompt = buildPrompt({ R, career, players: [{ ...striker, name: 'Our Nine', status: 'active', height: 186, wage: 2000 }], candidates: [{ ...striker, status: 'watch', askingFee: 400000, askingWage: 3000, nationality: 'ENG', search: { id: 's1', label: 'Torre', rank: 1, why: 'Tes 76' } }, { name: 'Dropped Guy', age: 20, position: 'DC', status: 'dropped' }], events: [], reports: [], history: [], message: { text: 'ciao', author: 'A' } });
    assert.match(prompt, /FORMAZIONE MIGLIORE PER FIT/);
    assert.match(prompt, /- ATT-D, ATT destro · torre: Our Nine, fit \d+/);
    assert.match(prompt, /Ricerca "Torre" \(in ordine di preferenza\):\n- 1° Tom Invented · ATT · 24 anni/);
    assert.match(prompt, /perché: Tes 76/);
    assert.match(prompt, /costo sul budget €556\.000/);
    assert.match(prompt, /migliore in rosa Nine/);
    assert.doesNotMatch(prompt, /Dropped Guy/);
  });
});

describe('PlayStyles', () => {
  test('parsed as written, PlayStyle+ marked with +, no duplicates', () => {
    assert.deepEqual(dof.parsePlayStyles('Rapido+, Contrasto; PS+ Anticipo, Tiro di potenza (+), rapido+, '), ['Rapido+', 'Contrasto', 'Anticipo+', 'Tiro di potenza+']);
    assert.deepEqual(dof.parsePlayStyles(['Bruiser', ' Quick Step+ ']), ['Bruiser', 'Quick Step+']);
    assert.deepEqual(dof.parsePlayStyles(''), []);
  });
  test('profiles carry them to the prompt and to a signing proposal', () => {
    const r = dof.readCandidate({ nome: 'P S', eta: 22, ruolo: 'DC', playstyles: ['Anticipo+', 'Contrasto'] });
    assert.deepEqual(r.candidate.playStyles, ['Anticipo+', 'Contrasto']);
    const cands = [{ id: 'c1', name: 'P S', status: 'watch', age: 22, position: 'DC', playStyles: ['Anticipo+'] }];
    const pr = readProposal({ tipo: 'acquisto', giocatore: 'P S', cartellino: 1000, ingaggio: 500, anni: 2, ragioni: [{ tipo: 'fit', testo: 'x' }], forma_breve: 'x' }, [], cands);
    assert.deepEqual(pr.proposal.player.playStyles, ['Anticipo+']);
    const career = { club: 'Invented Town', division: 'league-one', season: { number: 1, year: 2026 }, window: { label: 'Mercato estivo', budgetRemaining: 1000000 } };
    const prompt = buildPrompt({ R, career, players: [{ name: 'Our Guy', position: 'DC', age: 25, status: 'active', playStyles: ['Contrasto+'] }], candidates: cands, events: [], reports: [], history: [], message: { text: 'x', author: 'A' } });
    assert.match(prompt, /Our Guy[^\n]*PlayStyles: Contrasto\+/);
    assert.match(prompt, /P S[^\n]*PlayStyles: Anticipo\+/);
  });
});

describe('season close', () => {
  test('outcome from the final table, next division within the rulebook', () => {
    assert.equal(dof.suggestedOutcome(R, 'league-one', 2), 'promoted');
    assert.equal(dof.suggestedOutcome(R, 'league-one', 4), 'stayed');
    assert.equal(dof.suggestedOutcome(R, 'league-one', 22), 'relegated');
    assert.equal(dof.nextDivision(R, 'league-one', 'promoted'), 'championship');
    assert.equal(dof.nextDivision(R, 'league-one', 'relegated'), 'league-two');
    assert.equal(dof.nextDivision(R, 'premier-league', 'promoted'), 'premier-league');
    assert.equal(dof.nextDivision(R, 'league-two', 'stayed'), 'league-two');
  });
  test('contracts ending this season, loans in and out', () => {
    const ps = [
      { id: 'a', name: 'Ends', contractUntil: 2027, status: 'active' }, { id: 'b', name: 'Stays', contractUntil: 2028, status: 'active' },
      { id: 'c', name: 'Loan', contractUntil: null, loan: { parentClub: 'Big' }, status: 'active' }, { id: 'd', name: 'Away', contractUntil: 2027, status: 'loanedOut' },
      { id: 'e', name: 'Gone', contractUntil: 2026, status: 'out' },
    ];
    const end = dof.seasonEnd(ps, 2026);
    assert.deepEqual(end.expiring.map((p) => p.id), ['a']);
    assert.deepEqual(end.loansIn.map((p) => p.id), ['c']);
    assert.deepEqual(end.loansOut.map((p) => p.id), ['d']);
  });
  test('past seasons reach the prompt', () => {
    const career = { club: 'Invented Town', division: 'championship', season: { number: 2, year: 2027 }, window: { label: 'Mercato estivo', budgetRemaining: 1000000 } };
    const prompt = buildPrompt({ R, career, players: [], seasons: [{ number: 1, year: 2026, division: 'league-one', outcome: 'promoted', position: 2, points: 88, gf: 70, ga: 35, left: ['Old Man'] }], events: [], reports: [], history: [], message: { text: 'x', author: 'A' } });
    assert.match(prompt, /Stagione 1 \(2026\/27\), League One: 2°, promossi · 88 pt · GF 70 GS 35 · usciti a fine contratto o prestito: Old Man/);
  });
});

describe("the DoF's notebook", () => {
  const open = [{ id: 'x1', n: 1, text: 'Vendere Rossi a gennaio se arriva 1,5x', status: 'open' }, { id: 'x2', n: 2, text: 'Bianchi titolare', status: 'open' }];
  test('adds and closes in one call, with kinds and timing', () => {
    const r = dof.readNotebook({ aggiungi: [{ testo: '  Seguire  Verdi  ', tipo: 'osservazione', quando: 'invernale' }], chiudi: [{ nota: 2, esito: 'promessa mantenuta' }] }, open);
    assert.deepEqual(r.add, [{ text: 'Seguire Verdi', kind: 'osservazione', when: 'invernale' }]);
    assert.equal(r.close[0].note.id, 'x2');
  });
  test('refuses unknown notes, missing outcomes, duplicates, long notes, a full notebook', () => {
    assert.match(dof.readNotebook({ chiudi: [{ nota: 9, esito: 'x' }] }, open).error, /#9 non è tra quelle aperte/);
    assert.match(dof.readNotebook({ chiudi: [{ nota: 1, esito: '' }] }, open).error, /esito/);
    assert.match(dof.readNotebook({ aggiungi: [{ testo: 'bianchi titolare', tipo: 'promessa', quando: 'fine' }] }, open).error, /già una nota/);
    assert.match(dof.readNotebook({ aggiungi: [{ testo: 'x'.repeat(dof.NOTE_MAX_LEN + 1), tipo: 'piano', quando: 'fine' }] }, open).error, /troppo lunga/);
    const full = Array.from({ length: dof.NOTES_MAX }, (_, i) => ({ id: `f${i}`, n: i + 1, text: `nota ${i}`, status: 'open' }));
    assert.match(dof.readNotebook({ aggiungi: [{ testo: 'una in più', tipo: 'piano', quando: 'fine' }] }, full).error, /massimo/);
    assert.equal(dof.readNotebook({ aggiungi: [{ testo: 'una in più', tipo: 'piano', quando: 'fine' }], chiudi: [{ nota: 1, esito: 'fatta' }] }, full).error, undefined);
    assert.match(dof.readNotebook({}, open).error, /Niente da fare/);
  });
  test('open notes reach the prompt, closed ones do not', () => {
    const career = { club: 'Invented Town', division: 'league-one', season: { number: 3, year: 2028 }, window: { label: 'Mercato invernale', budgetRemaining: 1000000 } };
    const notes = [{ n: 4, text: 'Vendere Rossi se arriva 1,5x', kind: 'piano', when: 'invernale', status: 'open', season: 3, window: 'Mercato estivo' }, { n: 2, text: 'Vecchia nota', kind: 'piano', when: 'fine', status: 'closed' }];
    const prompt = buildPrompt({ R, career, players: [], notes, events: [], reports: [], history: [], message: { text: 'x', author: 'A' } });
    assert.match(prompt, /#4 \[piano, da riprendere: mercato invernale\] Vendere Rossi se arriva 1,5x \(scritta in stagione 3, mercato estivo\)/);
    assert.doesNotMatch(prompt, /Vecchia nota/);
    assert.match(prompt, /TACCUINO\n- Il taccuino è la tua memoria/);
  });
});

describe('fit floors, foot and the best eleven', () => {
  const { fitFor, SLOT_BY_ID, bestEleven, ROLE_SLOTS } = dof;
  test('a hole in an indispensable attribute costs, and is named', () => {
    const base = { position: 'DC', height: 190, attributes: { Forza: 81, Elevazione: 75, 'Precisione di testa': 74, 'Contrasto in piedi': 72, 'Lettura difensiva': 70, Freddezza: 65, 'Passaggio corto': 68, 'Passaggio lungo': 62 } };
    const good = fitFor(base, SLOT_BY_ID['DC-C']);
    const holed = fitFor({ ...base, attributes: { ...base.attributes, 'Passaggio corto': 54 } }, SLOT_BY_ID['DC-C']);
    assert.deepEqual(good.weak, []);
    assert.deepEqual(holed.weak, [{ attr: 'Passaggio corto', value: 54, min: 65 }]);
    // 14 points less on a weight of 2 out of 14 = -2 on the average, plus 11 x 0.5 = -5.5 for the floor
    assert.ok(good.score - holed.score >= 7, `${good.score} vs ${holed.score}`);
  });
  test('the other foot costs 2 on the flanks only', () => {
    const p = { position: 'DC', height: 185, foot: 'Destro', attributes: { 'Velocità scatto': 70, 'Lettura difensiva': 70, 'Contrasto in piedi': 70, 'Passaggio corto': 70 } };
    assert.equal(fitFor(p, SLOT_BY_ID['DC-S']).score, fitFor({ ...p, foot: 'Sinistro' }, SLOT_BY_ID['DC-S']).score - 2);
    assert.equal(fitFor(p, SLOT_BY_ID['DC-S']).wrongFoot, true);
    assert.equal(fitFor(p, SLOT_BY_ID['DC-D']).wrongFoot, false);
  });
  test('every player in one role only, maximising the total fit', () => {
    const dc = (name, extra) => ({ id: name, name, position: 'DC', height: 186, status: 'active', attributes: { 'Velocità scatto': 70, 'Lettura difensiva': 70, 'Contrasto in piedi': 70, 'Passaggio corto': 70, Forza: 70, 'Precisione di testa': 70, 'Passaggio lungo': 65, Freddezza: 65, Elevazione: 70 }, ...extra });
    const squad = [
      dc('Tall', { height: 192, attributes: { Forza: 85, Elevazione: 80, 'Precisione di testa': 80, 'Contrasto in piedi': 75, 'Lettura difensiva': 72, Freddezza: 72, 'Passaggio corto': 72, 'Passaggio lungo': 70, 'Velocità scatto': 55 } }),
      dc('Lefty', { foot: 'Sinistro' }), dc('Righty', { foot: 'Destro' }),
    ];
    const xi = bestEleven(squad);
    assert.equal(xi.length, ROLE_SLOTS.length);
    const at = (id) => xi.find((r) => r.slot.id === id).p?.name;
    assert.equal(at('DC-C'), 'Tall');
    assert.equal(at('DC-S'), 'Lefty');
    assert.equal(at('DC-D'), 'Righty');
    const names = xi.filter((r) => r.p).map((r) => r.p.name);
    assert.equal(new Set(names).size, names.length);
    assert.equal(xi.filter((r) => !r.p).length, ROLE_SLOTS.length - 3);
  });
  test('nobody out of his roles, nobody under the minimum fit: the role stays empty', () => {
    const attrs = { 'Velocità scatto': 75, 'Lettura difensiva': 75, 'Contrasto in piedi': 75, 'Passaggio corto': 75, Forza: 75, 'Precisione di testa': 75, 'Passaggio lungo': 72, Freddezza: 72, Elevazione: 75, Intercettazioni: 75, Resistenza: 75 };
    const squad = [
      { id: 'a', name: 'Great Mid', position: 'CC', height: 185, attributes: attrs },
      { id: 'b', name: 'Weak Keeper', position: 'POR', height: 190, attributes: { Riflessi: 50, Tuffo: 50, Piazzamento: 50, Presa: 50, Rinvio: 50 } },
    ];
    const xi = bestEleven(squad);
    const at = (id) => xi.find((r) => r.slot.id === id).p?.name ?? null;
    assert.equal(at('CDC'), null); // a CC with every defensive attribute is still not a CDC
    assert.equal(at('DC-C'), null);
    assert.equal(at('POR'), null); // his role, but fit under FIT_MIN
    assert.ok(['CC-S', 'CC-D'].some((id) => at(id) === 'Great Mid'));
  });
});

describe('reading photos of FC screens', () => {
  const { faceCheck, namesMatch, matchByName } = dof;
  const attrs = {
    Accelerazione: 70, 'Velocità scatto': 80, Finalizzazione: 60, 'Tiri dalla distanza': 50, 'Potenza tiro': 70, 'Posizionamento in attacco': 60, Rigori: 50, 'Tiri al volo': 40,
    'Passaggio corto': 70, Visione: 60, Cross: 50, 'Passaggio lungo': 60, 'Precisione punizioni': 40, Effetto: 50, Dribbling: 60, 'Controllo palla': 70, Agilità: 80, Equilibrio: 60,
    'Lettura difensiva': 50, 'Contrasto in piedi': 50, Intercettazioni: 50, 'Precisione di testa': 70, Scivolata: 40, Forza: 70, Resistenza: 80, Aggressività: 60, Elevazione: 60,
  };
  // 0.45*70+0.55*80 = 75.5; 0.45*60+0.2*50+0.2*70+0.05*(60+50+40) = 58.5; 0.35*70+0.2*60+0.2*50+0.15*60+0.05*(40+50) = 60;
  // 0.5*60+0.35*70+0.1*80+0.05*60 = 65.5; 0.3*50+0.3*50+0.2*50+0.1*70+0.1*40 = 51; 0.5*70+0.25*80+0.2*60+0.05*60 = 70
  const faces = { Velocità: 76, Tiro: 59, Passaggi: 60, Dribbling: 66, Difesa: 51, Fisico: 70 };
  test('the six summaries add up when the attributes are read right', () => {
    assert.deepEqual(faceCheck(attrs, faces), { checked: 6, bad: [] });
  });
  test('a misread attribute shows up in its summary', () => {
    const r = faceCheck({ ...attrs, 'Passaggio corto': 76 }, faces);
    assert.deepEqual(r.bad, [{ stat: 'Passaggi', read: 60, computed: 62 }]);
    // Three points on an attribute weighing 35% is about one point on the summary: caught.
    assert.equal(faceCheck({ ...attrs, 'Passaggio corto': 73 }, faces).bad.length, 1);
  });
  test('a summary is not checked when one of its attributes is missing', () => {
    const { Forza, ...rest } = attrs;
    assert.equal(faceCheck(rest, faces).checked, 5);
    assert.equal(faceCheck(attrs, {}).checked, 0);
  });
  test('names: initial, full first name or surname only are the same player', () => {
    assert.ok(namesMatch('L. Rossi', 'Luca Rossi'));
    assert.ok(namesMatch('ROSSI', 'L. Rossi'));
    assert.ok(namesMatch('M. de Vries', 'Mark DE VRIES'));
    assert.ok(!namesMatch('L. Rossi', 'T. Rossi'));
    assert.ok(!namesMatch('L. Rossi', 'L. Bianchi'));
  });
  test('matching a name to the squad needs one answer', () => {
    const squad = [{ name: 'L. Rossi' }, { name: 'A. Verdi' }, { name: 'T. Verdi' }];
    assert.equal(matchByName(squad, 'Luca Rossi')?.name, 'L. Rossi');
    assert.equal(matchByName(squad, 'VERDI'), null);
    assert.equal(matchByName(squad, 'Tom Verdi')?.name, 'T. Verdi');
  });
});

describe('identikit', () => {
  const { readIdentikit, identikitMisses, identikitLines, identikitFor } = dof;
  const input = {
    ricerca: 'Regista alto', ruolo_obiettivo: 'DC-C', perche: 'il centrale titolare ha PasC 54',
    ruoli_fc: 'DC', eta_min: 21, eta_max: 28, ovr_min: 66, altezza_min: 188, piede: 'Indifferente',
    attributi_minimi: [{ attributo: 'PasC', minimo: 68 }, { attributo: 'Forza', minimo: 72 }],
    playstyles: ['Anticipo'], cartellino_max: 400000, ingaggio_max: 3500, anni: 3,
  };
  test('the tool input becomes an identikit, attributes by abbreviation or name', () => {
    const r = readIdentikit(input);
    assert.equal(r.slot, 'DC-C');
    assert.deepEqual(r.identikit.attrs, [{ attr: 'Passaggio corto', min: 68 }, { attr: 'Forza', min: 72 }]);
    assert.deepEqual(r.identikit.age, [21, 28]);
    assert.equal(r.identikit.foot, undefined);
    assert.deepEqual(r.identikit.cap, { fee: 400000, wage: 3500, years: 3 });
  });
  test('unknown attributes and roles are sent back', () => {
    assert.match(readIdentikit({ ...input, attributi_minimi: [{ attributo: 'Carisma', minimo: 70 }] }).error, /Carisma/);
    assert.match(readIdentikit({ ...input, ruolo_obiettivo: 'TQ' }).error, /sconosciuto/);
    assert.match(readIdentikit({ ...input, perche: '' }).error, /perché/);
  });
  test('a profile is measured against it; unknown data does not count', () => {
    const k = readIdentikit(input).identikit;
    const fits = { age: 25, ovr: 68, height: 190, attributes: { 'Passaggio corto': 70, Forza: 75 }, askingFee: 300000, askingWage: 3000 };
    assert.deepEqual(identikitMisses(fits, k), []);
    assert.deepEqual(identikitMisses({ age: 30, ovr: 64, height: 185, attributes: { 'Passaggio corto': 60 }, askingFee: 500000 }, k),
      ['età 30 sopra 28', 'OVR 64 sotto 66', '185 cm sotto 188', 'PasC 60 sotto 68', 'prezzo €500.000 oltre €400.000']);
    assert.deepEqual(identikitMisses({ name: 'Only a name' }, k), []);
  });
  test('it reads as text, and loose profiles of its role join it', () => {
    const k = readIdentikit(input).identikit;
    const lines = identikitLines(k);
    assert.match(lines[0], /ruolo in FC DC · età 21-28 · OVR almeno 66 · altezza almeno 188 cm/);
    assert.match(lines.join('\n'), /PasC 68\+, For 72\+/);
    const searches = [{ id: 's1', status: 'open', slot: 'DC-C', identikit: k }];
    assert.equal(identikitFor({ slot: 'DC-C' }, searches)?.id, 's1');
    assert.equal(identikitFor({ slot: 'ATT-D' }, searches), null);
  });
});

describe('season statistics in the prompt', () => {
  test('a player line carries the numbers of the season they belong to', () => {
    assert.equal(dof.statsText({ stats: { apps: 23, goals: 5, assists: 3, rating: 6.9, season: 3 } }), 'statistiche stagione 3: 23 presenze, 5 gol, 3 assist, voto medio 6,9');
    assert.equal(dof.statsText({}), '');
  });
  test('the identikit keeps its priority', () => {
    const r = dof.readIdentikit({ ricerca: 'Torre', ruolo_obiettivo: 'ATT-D', perche: 'nessuno sopra 186 cm', priorita: 1 });
    assert.equal(r.identikit.priority, 1);
  });
});
