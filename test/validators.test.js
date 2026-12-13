import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRules } from '../src/rules/validators.js';

const rulebook = JSON.parse(readFileSync(new URL('../src/rules/rulebook.json', import.meta.url), 'utf8'));
const R = createRules(rulebook);

const rules = (res) => res.violations.map((v) => v.rule);
const player = (age, extra = {}) => ({ age, nationality: 'ENG', ovr: 65, wage: 5000, ...extra });
const squadOf = (ages, extra = {}) => ages.map((a, i) => player(a, { id: `p${i}`, ...extra }));
// 25 players: 5 under 21, 6 over 28
const balancedAges = [18, 19, 20, 21, 21, 22, 23, 23, 24, 24, 25, 25, 26, 26, 27, 27, 27, 28, 29, 30, 31, 32, 33, 34, 26];

describe('contracts', () => {
  test('max years by age band, no gaps at 23 and 30', () => {
    assert.equal(R.maxContractYears(17), 5);
    assert.equal(R.maxContractYears(23), 5);
    assert.equal(R.maxContractYears(24), 3);
    assert.equal(R.maxContractYears(29), 3);
    assert.equal(R.maxContractYears(30), 2);
    assert.equal(R.maxContractYears(32), 2);
    assert.equal(R.maxContractYears(33), 1);
    assert.equal(R.maxContractYears(38), 1);
  });
  test('too long is an error', () => {
    assert.equal(R.validateContract({ age: 27, years: 3 }).ok, true);
    const r = R.validateContract({ age: 27, years: 4 });
    assert.equal(r.ok, false);
    assert.deepEqual(rules(r), ['contract.length']);
  });
});

describe('wages', () => {
  const state = { division: 'league-one', players: [player(25, { wage: 4000 }), player(30, { wage: 10000 })] };
  test('up to twice the highest wage', () => {
    assert.equal(R.validateWage({ wage: 20000 }, state).ok, true);
    assert.deepEqual(rules(R.validateWage({ wage: 20001 }, state)), ['wage.cap']);
  });
  test('marquee override, once per season', () => {
    assert.equal(R.validateWage({ wage: 30000 }, state, { marquee: true }).ok, true);
    const used = { ...state, season: { marqueeUsed: 1 } };
    assert.deepEqual(rules(R.validateWage({ wage: 30000 }, used, { marquee: true })), ['wage.marqueeUsed']);
  });
  test('wage budget', () => {
    const s = { ...state, wageBudget: 20000 };
    assert.equal(R.validateWage({ wage: 6000 }, s).ok, true);
    assert.deepEqual(rules(R.validateWage({ wage: 6001 }, s)), ['wage.budget']);
  });
  test('empty squad has no cap', () => {
    assert.equal(R.validateWage({ wage: 99999 }, { division: 'league-one', players: [] }).ok, true);
  });
});

describe('transfer budget', () => {
  test('fee within remaining budget', () => {
    const s = { division: 'league-one', players: [], window: { budgetRemaining: 500000 } };
    assert.equal(R.validateFee({ fee: 500000 }, s).ok, true);
    assert.deepEqual(rules(R.validateFee({ fee: 500001 }, s)), ['budget.fee']);
  });
});

describe('loans in', () => {
  const loan = (club, division = 'premier-league') => ({ parentClub: club, parentDivision: division });
  test('max 5 in squad', () => {
    const s = { division: 'league-one', players: ['A', 'B', 'C', 'D', 'E'].map((c) => player(20, { loan: loan(c) })) };
    assert.ok(rules(R.validateLoanIn(player(20, { loan: loan('F') }), s)).includes('loan.max'));
  });
  test('max 2 from the same club', () => {
    const s = { division: 'league-one', players: [player(20, { loan: loan('A') }), player(21, { loan: loan('A') })] };
    assert.deepEqual(rules(R.validateLoanIn(player(20, { loan: loan('A') }), s)), ['loan.sameClub']);
    assert.equal(R.validateLoanIn(player(20, { loan: loan('B') }), s).ok, true);
  });
  test('age and origin depend on the division', () => {
    const l2 = { division: 'league-two', players: [] };
    assert.deepEqual(rules(R.validateLoanIn(player(17, { loan: loan('A') }), l2)), ['loan.age']);
    assert.deepEqual(rules(R.validateLoanIn(player(22, { loan: loan('A') }), l2)), ['loan.age']);
    const champ = { division: 'championship', players: [] };
    assert.deepEqual(rules(R.validateLoanIn(player(21, { loan: loan('A', 'championship') }), champ)), ['loan.origin']);
  });
  test('no incoming loans in the Premier League', () => {
    const s = { division: 'premier-league', players: [] };
    assert.deepEqual(rules(R.validateLoanIn(player(20, { loan: loan('A') }), s)), ['loan.notAllowed']);
  });
});

describe('foreign players', () => {
  test('UK and Ireland never count', () => {
    const s = { division: 'league-two', players: [], window: { foreignersSigned: 5 } };
    for (const n of ['ENG', 'sco', 'WAL', 'NIR', 'IRL']) {
      assert.equal(R.validateForeigner(player(25, { nationality: n }), s).ok, true, n);
    }
  });
  test('limit per window by division', () => {
    const l1 = (signed) => ({ division: 'league-one', players: [], window: { foreignersSigned: signed } });
    const nld = player(25, { nationality: 'NED' });
    assert.equal(R.validateForeigner(nld, l1(1)).ok, true);
    assert.deepEqual(rules(R.validateForeigner(nld, l1(2))), ['foreigners.window']);
    const pl = { division: 'premier-league', players: [], window: { foreignersSigned: 20 } };
    assert.equal(R.validateForeigner(nld, pl).ok, true);
  });
});

describe('OVR cap', () => {
  test('over the cap is only a warning (indicative scale)', () => {
    assert.equal(R.validateOvr({ ovr: 72 }, 'league-one').violations.length, 0);
    const r = R.validateOvr({ ovr: 73 }, 'league-one');
    assert.equal(r.ok, true);
    assert.equal(r.violations[0].severity, 'warning');
    assert.equal(R.validateOvr({ ovr: 90 }, 'premier-league').violations.length, 0);
  });
});

describe('squad composition', () => {
  test('a balanced squad passes', () => {
    const r = R.validateSquad({ division: 'league-one', players: squadOf(balancedAges) });
    assert.deepEqual(r.violations, []);
  });
  test('size: warning during the window, error at close', () => {
    const small = { division: 'league-one', players: squadOf(balancedAges.slice(0, 23)) };
    const during = R.validateSquad(small);
    assert.equal(during.ok, true);
    assert.equal(during.violations.find((v) => v.rule === 'squad.size').severity, 'warning');
    const close = R.validateSquad(small, { phase: 'close' });
    assert.equal(close.ok, false);
    assert.equal(close.violations.find((v) => v.rule === 'squad.size').severity, 'error');
  });
  test('quotas are indicative, never blocking', () => {
    const noYoung = { division: 'league-one', players: squadOf(balancedAges.map((a) => (a <= 21 ? 24 : a))) };
    const noOld = { division: 'league-one', players: squadOf(balancedAges.map((a) => (a >= 28 ? 25 : a))) };
    for (const phase of ['window', 'close']) {
      const y = R.validateSquad(noYoung, { phase });
      assert.equal(y.ok, true);
      assert.equal(y.violations.find((v) => v.rule === 'squad.young').severity, 'warning');
      const o = R.validateSquad(noOld, { phase });
      assert.equal(o.ok, true);
      assert.equal(o.violations.find((v) => v.rule === 'squad.experienced').severity, 'warning');
    }
  });
  test('strong warning at close only when a quota is far below its minimum', () => {
    const ages = (young) => [...Array(young).fill(19), ...balancedAges.filter((a) => a > 21)].slice(0, 25);
    const find = (young, phase) =>
      R.validateSquad({ division: 'league-one', players: squadOf(ages(young)) }, { phase }).violations.find((v) => v.rule === 'squad.young');
    assert.equal(find(3, 'close').strong, undefined); // 3 of 4: just below
    assert.equal(find(1, 'close').strong, true); // 1 of 4: under half
    assert.equal(find(1, 'window').strong, undefined); // only at close
  });
  test('21 counts as under 21, 28 as over 28', () => {
    assert.equal(R.isYoung(21), true);
    assert.equal(R.isYoung(22), false);
    assert.equal(R.isExperienced(28), true);
    assert.equal(R.isExperienced(27), false);
  });
});

describe('signing', () => {
  const state = {
    division: 'league-one',
    players: squadOf([...balancedAges, 27], { wage: 5000 }), // 26: full squad
    window: { foreignersSigned: 2, budgetRemaining: 300000 },
  };
  test('collects every broken rule', () => {
    const r = R.validateSigning(state, {
      player: player(31, { nationality: 'BEL', ovr: 74 }),
      fee: 400000,
      wage: 12000,
      years: 3,
    });
    assert.equal(r.ok, false);
    assert.deepEqual(rules(r).sort(), ['budget.cost', 'contract.length', 'foreigners.window', 'ovr.cap', 'squad.size', 'wage.cap'].sort());
  });
  test('a clean signing passes', () => {
    // fee 200k + wage 8k a week for a year (416k) = 616k
    const small = { ...state, players: state.players.slice(0, 24), window: { ...state.window, budgetRemaining: 616000 } };
    const r = R.validateSigning(small, { player: player(24, { ovr: 68 }), fee: 200000, wage: 8000, years: 3 });
    assert.deepEqual(r.violations, []);
  });
  test('loan signing uses loan rules, not contract length', () => {
    const small = { ...state, players: state.players.slice(0, 24) };
    const r = R.validateSigning(small, { player: player(20, { loan: { parentClub: 'X', parentDivision: 'championship' } }), wage: 3000, years: 9 });
    assert.equal(r.ok, true);
  });
});

describe('single budget: fees and wages', () => {
  const state = { division: 'league-one', players: [], window: { budgetRemaining: 616000 } };
  test('an operation costs the fee plus a year of the wage change', () => {
    assert.equal(R.operationCost({ fee: 200000, wage: 8000 }), 616000);
    assert.equal(R.operationCost({ wage: 3000, oldWage: 2000 }), 52000);
    assert.equal(R.operationCost({ fee: -500000, wage: 0, oldWage: 4000 }), -708000);
  });
  test('the budget blocks what it cannot pay', () => {
    assert.equal(R.validateBudget({ fee: 200000, wage: 8000 }, state).ok, true);
    assert.deepEqual(rules(R.validateBudget({ fee: 200001, wage: 8000 }, state)), ['budget.cost']);
    assert.deepEqual(rules(R.validateBudget({ wage: 20000, oldWage: 8000 }, state)), ['budget.cost']);
    assert.equal(R.validateBudget({ wage: 5000, oldWage: 8000 }, { ...state, window: { budgetRemaining: 0 } }).ok, true);
  });
});

describe('offer plan', () => {
  const state = { division: 'league-one', players: squadOf(balancedAges.slice(0, 24), { wage: 5000 }), window: { budgetRemaining: 1000000, foreignersSigned: 0 } };
  test('the worst case must pass every signing rule', () => {
    const ok = R.validateOfferPlan(state, { player: player(25), opening: 300000, maxFee: 450000, maxWage: 4000, years: 3 });
    assert.deepEqual(rules(ok).filter((r) => r !== 'squad.size'), []);
    // 600k + 4k x 52 = 808k: fine; 800k + 4k x 52 = 1.008M: over the budget
    assert.deepEqual(rules(R.validateOfferPlan(state, { player: player(25), opening: 300000, maxFee: 800000, maxWage: 4000, years: 3 })), ['budget.cost']);
  });
  test('opening above the max, missing numbers, contract too long', () => {
    const bad = R.validateOfferPlan(state, { player: player(31), opening: 500000, maxFee: 400000, maxWage: null, years: 3 });
    assert.deepEqual(rules(bad).sort(), ['contract.length', 'plan.maxWage', 'plan.opening']);
  });
});

describe('justifying indicative rules', () => {
  const state = { division: 'league-one', players: squadOf(balancedAges.slice(0, 24), { wage: 5000 }) };
  const res = R.validateSigning(state, { player: player(30, { ovr: 75 }), wage: 6000, years: 2 });
  test('a warning must be answered in the rationale', () => {
    assert.equal(res.ok, true);
    assert.deepEqual(R.missingJustifications(res, { against: [] }).map((v) => v.rule), ['ovr.cap']);
    assert.deepEqual(R.missingJustifications(res, { against: [{ text: 'OVR sopra il cap ma a parametro zero', rule: 'ovr.cap' }] }), []);
  });
  test('errors are not justifiable', () => {
    const bad = R.validateSigning(state, { player: player(30), wage: 6000, years: 3 });
    assert.equal(bad.ok, false);
    assert.deepEqual(R.missingJustifications(bad, { against: [{ text: 'x', rule: 'contract.length' }] }), []);
    assert.equal(bad.ok, false);
  });
});

describe('squad profile', () => {
  test('counts by age band for the DoF', () => {
    const p = R.squadProfile({ division: 'league-one', players: squadOf(balancedAges) });
    assert.equal(p.size, 25);
    assert.equal(p.young.count, 5);
    assert.equal(p.experienced.count, 7);
    assert.deepEqual(p.byBand, { 'under 21': 5, '22-23': 3, '24-27': 10, '28-32': 5, '33+': 2 });
  });
});

describe('youth sales', () => {
  test('sell-on between 10 and 20% for under 21', () => {
    assert.equal(R.validateYouthSale({ age: 20, sellOnPercent: 15 }).violations.length, 0);
    assert.equal(R.validateYouthSale({ age: 20, sellOnPercent: 5 }).violations[0].rule, 'sale.sellOn');
    assert.equal(R.validateYouthSale({ age: 20 }).violations[0].severity, 'warning');
    assert.equal(R.validateYouthSale({ age: 25 }).violations.length, 0);
  });
});

describe('academy', () => {
  test('limits in League One: 17 → 82, 15-16 → 86, 14 → none (Premier)', () => {
    assert.equal(R.academyLimit(17, 'league-one'), 82);
    assert.equal(R.academyLimit(16, 'league-one'), 86);
    assert.equal(R.academyLimit(15, 'league-one'), 86);
    assert.equal(R.academyLimit(14, 'league-one'), null);
  });
  test('limits in League Two match the prompt examples', () => {
    assert.equal(R.academyLimit(17, 'league-two'), 78);
    assert.equal(R.academyLimit(16, 'league-two'), 82);
    assert.equal(R.academyLimit(14, 'league-two'), 86);
  });
  test('average of min and max potential', () => {
    const r = R.evaluateProspect({ age: 17, potentialMin: 76, potentialMax: 88 }, 'league-one');
    assert.equal(r.avg, 82);
    assert.equal(r.ok, true);
    assert.deepEqual(rules(R.evaluateProspect({ age: 17, potentialMin: 77, potentialMax: 88 }, 'league-one')), ['academy.limit']);
  });
  test('absolute filter at 95 applies even without an age limit', () => {
    assert.deepEqual(rules(R.evaluateProspect({ age: 14, potentialMin: 70, potentialMax: 95 }, 'league-one')), ['academy.absolute']);
    assert.equal(R.evaluateProspect({ age: 14, potentialMin: 70, potentialMax: 94 }, 'league-one').ok, true);
  });
  test('promotion only from 17', () => {
    assert.equal(R.validatePromotion({ age: 17 }).ok, true);
    assert.equal(R.validatePromotion({ age: 16 }).ok, false);
  });
});

describe('staff', () => {
  test('scouts: count and stars by division', () => {
    assert.equal(R.validateScouts([{ stars: 2 }, { stars: 2 }], 'league-one').ok, true);
    assert.deepEqual(rules(R.validateScouts([{ stars: 3 }], 'league-one')), ['staff.scoutStars']);
    assert.deepEqual(rules(R.validateScouts([{ stars: 1 }, { stars: 1 }, { stars: 1 }], 'league-one')), ['staff.scouts']);
  });
  test('coaches: slots and stars by division', () => {
    assert.equal(R.validateCoaches([{ stars: 3 }, { stars: 3 }], 'league-one', 2).ok, true);
    assert.deepEqual(rules(R.validateCoaches([{ stars: 4 }], 'league-one', 2)), ['staff.coachStars']);
    assert.deepEqual(rules(R.validateCoaches([{ stars: 1 }, { stars: 1 }, { stars: 1 }], 'league-one', 2)), ['staff.slots']);
    assert.equal(R.validateCoaches([{ stars: 5 }], 'premier-league', 1).ok, true);
  });
});

describe('rulebook', () => {
  test('every division in the order exists', () => {
    for (const id of rulebook.divisionOrder) assert.ok(R.division(id));
    assert.throws(() => R.division('serie-a'));
  });
});
