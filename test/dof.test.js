import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRules } from '../src/rules/validators.js';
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
