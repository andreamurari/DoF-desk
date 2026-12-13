// DoF Desk — rules engine.
// Pure functions, no platform dependencies: they run in Node (tests) and in the artifact page.
// Every validator returns { ok, violations }, where ok is false only if there is at least one
// violation with severity "error" (fixed rules). "warning" marks indicative rules: the DoF may
// override them, but must justify each one in the decision's rationale (missingJustifications).

/**
 * @typedef {{ rule: string, severity: 'error'|'warning', message: string, data?: object }} Violation
 * @typedef {{ ok: boolean, violations: Violation[] }} Result
 * @typedef {{ parentClub: string, parentDivision?: string }} Loan
 * @typedef {{ id?: string, name?: string, age: number, nationality?: string, ovr?: number,
 *             wage?: number, loan?: Loan|null }} Player
 * @typedef {{ division: string, players: Player[],
 *             window?: { foreignersSigned?: number, budgetRemaining?: number },
 *             season?: { marqueeUsed?: number },
 *             wageBudget?: number }} ClubState
 */

const err = (rule, message, data) => ({ rule, severity: 'error', message, data });
const warn = (rule, message, data) => ({ rule, severity: 'warning', message, data });
const eur = (n) => '€' + Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' });
const result = (violations) => ({ ok: !violations.some((v) => v.severity === 'error'), violations });
const merge = (...results) => result(results.flatMap((r) => r.violations));

export function createRules(rulebook) {
  const g = rulebook.general;

  function division(id) {
    const d = rulebook.divisions[id];
    if (!d) throw new Error(`Categoria sconosciuta: ${id}`);
    return d;
  }

  /** Division `offset` steps above `id`, capped at the top division. */
  function divisionAbove(id, offset) {
    const order = rulebook.divisionOrder;
    const i = order.indexOf(id);
    if (i < 0) throw new Error(`Categoria sconosciuta: ${id}`);
    return order[Math.min(i + offset, order.length - 1)];
  }

  const isYoung = (age) => age <= g.squad.youngMaxAge;
  const isExperienced = (age) => age >= g.squad.experiencedMinAge;
  const isForeign = (p) => !!p.nationality && !g.homeNations.includes(p.nationality.toUpperCase());

  // ---------- Contracts ----------

  function maxContractYears(age) {
    return g.contracts.maxYearsByAge.find((b) => b.maxAge === null || age <= b.maxAge).years;
  }

  function validateContract({ age, years }) {
    const max = maxContractYears(age);
    return result(
      years > max
        ? [err('contract.length', `A ${age} anni il contratto può durare al massimo ${max} ${max === 1 ? 'anno' : 'anni'} (proposti ${years}).`, { age, years, max })]
        : []
    );
  }

  // ---------- Wages ----------

  function highestWage(players) {
    return players.reduce((m, p) => Math.max(m, p.wage ?? 0), 0);
  }

  /** marquee: true when the DoF explicitly approves this signing as the season's "colpo". */
  function validateWage({ wage }, state, { marquee = false } = {}) {
    const top = highestWage(state.players);
    const cap = top * g.wageCap.multipleOfHighestWage;
    const v = [];
    if (top > 0 && wage > cap) {
      const used = state.season?.marqueeUsed ?? 0;
      if (!marquee) {
        v.push(err('wage.cap', `L'ingaggio (${eur(wage)}) supera il doppio del più alto in rosa (tetto ${eur(cap)}). Serve l'ok esplicito del DS per un colpo stagionale.`, { wage, cap, top }));
      } else if (used >= g.wageCap.marqueeOverridePerSeason) {
        v.push(err('wage.marqueeUsed', `Il colpo stagionale è già stato usato: l'ingaggio (${eur(wage)}) non può superare il tetto di ${eur(cap)}.`, { wage, cap, used }));
      }
    }
    if (state.wageBudget != null) {
      const bill = state.players.reduce((s, p) => s + (p.wage ?? 0), 0);
      if (bill + wage > state.wageBudget) {
        v.push(err('wage.budget', `Con questo ingaggio il monte ingaggi (${eur(bill + wage)}) supera il budget (${eur(state.wageBudget)}).`, { bill, wage, budget: state.wageBudget }));
      }
    }
    return result(v);
  }

  // ---------- Transfer budget ----------

  function validateFee({ fee }, state) {
    const left = state.window?.budgetRemaining;
    return result(
      left != null && fee > left
        ? [err('budget.fee', `Il costo del cartellino (${eur(fee)}) supera il budget residuo (${eur(left)}).`, { fee, left })]
        : []
    );
  }

  // ---------- Single budget: fees and wages ----------

  /** What an operation takes from the budget: the fee plus one year of the wage change. Negative = money back. */
  function operationCost({ fee = 0, wage = 0, oldWage = 0 }) {
    return fee + (wage - oldWage) * g.budget.wageWeeksCharged;
  }

  function validateBudget({ fee = 0, wage = 0, oldWage = 0 }, state) {
    const left = state.window?.budgetRemaining;
    const cost = operationCost({ fee, wage, oldWage });
    if (left == null || cost <= 0 || cost <= left) return result([]);
    const yearly = (wage - oldWage) * g.budget.wageWeeksCharged;
    const parts = [fee ? `cartellino ${eur(fee)}` : '', yearly ? `${oldWage ? 'aumento' : 'ingaggio'} annuo ${eur(yearly)}` : ''].filter(Boolean).join(' + ');
    return result([err('budget.cost', `Il costo dell'operazione (${parts}${fee && yearly ? ` = ${eur(cost)}` : ''}) supera il budget residuo (${eur(left)}).`, { fee, wage, oldWage, cost, left })]);
  }

  // ---------- Loans (incoming) ----------

  function validateLoanIn(player, state) {
    const rules = division(state.division).loansIn;
    const v = [];
    if (!rules.allowed) {
      v.push(err('loan.notAllowed', `In ${division(state.division).name} non si prendono giocatori in prestito.`));
      return result(v);
    }
    const loans = state.players.filter((p) => p.loan);
    if (loans.length + 1 > g.loansIn.maxInSquad) {
      v.push(err('loan.max', `Massimo ${g.loansIn.maxInSquad} giocatori in prestito in rosa (già ${loans.length}).`, { current: loans.length }));
    }
    const club = player.loan?.parentClub;
    const sameClub = loans.filter((p) => p.loan.parentClub === club).length;
    if (club && sameClub + 1 > g.loansIn.maxFromSameClub) {
      v.push(err('loan.sameClub', `Massimo ${g.loansIn.maxFromSameClub} prestiti dallo stesso club (${club}: già ${sameClub}).`, { club, current: sameClub }));
    }
    if (rules.minAge != null && player.age < rules.minAge) {
      v.push(err('loan.age', `In questa categoria i prestiti in entrata partono dai ${rules.minAge} anni (${player.age}).`, { age: player.age }));
    }
    if (rules.maxAge != null && player.age > rules.maxAge) {
      v.push(err('loan.age', `In questa categoria i prestiti in entrata arrivano fino a ${rules.maxAge} anni (${player.age}).`, { age: player.age }));
    }
    const from = player.loan?.parentDivision;
    if (from && rules.fromDivisions && !rules.fromDivisions.includes(from)) {
      v.push(err('loan.origin', `Prestiti ammessi solo da: ${rules.fromDivisions.map((d) => division(d).name).join(', ')}.`, { from }));
    }
    return result(v);
  }

  // ---------- Foreign players ----------

  function validateForeigner(player, state) {
    if (!isForeign(player)) return result([]);
    const limit = division(state.division).foreignersPerWindow;
    const signed = state.window?.foreignersSigned ?? 0;
    return result(
      limit != null && signed + 1 > limit
        ? [err('foreigners.window', `Massimo ${limit} ${limit === 1 ? 'straniero' : 'stranieri'} extra UK/Irlanda per sessione (già ${signed}).`, { limit, signed })]
        : []
    );
  }

  // ---------- OVR ----------

  function validateOvr({ ovr }, divisionId) {
    const d = division(divisionId);
    if (ovr == null || d.ovr.cap == null || ovr <= d.ovr.cap) return result([]);
    const make = d.ovr.indicative ? warn : err;
    return result([make('ovr.cap', `OVR ${ovr} sopra il cap della ${d.name} (${d.ovr.cap}): ammesso solo se è un'occasione vantaggiosa.`, { ovr, cap: d.ovr.cap })]);
  }

  // ---------- Squad composition ----------

  /**
   * phase: 'window' (default) while the window is open, 'close' at window close.
   * Size is indicative during the window and fixed at close. Quotas are always indicative;
   * at close, a quota far below its minimum becomes a strong warning the DoF must justify.
   */
  function validateSquad(state, { phase = 'window' } = {}) {
    const s = g.squad;
    const ps = state.players;
    const closing = phase === 'close';
    const v = [];
    if (ps.length < s.minSize || ps.length > s.maxSize) {
      v.push((closing ? err : warn)('squad.size', closing
        ? `A fine finestra la rosa deve avere tra ${s.minSize} e ${s.maxSize} giocatori (ora ${ps.length}).`
        : `La rosa ora ha ${ps.length} giocatori: a fine finestra deve stare tra ${s.minSize} e ${s.maxSize}.`, { size: ps.length }));
    }
    const quota = (rule, count, min, label) => {
      if (count >= min) return;
      const strong = closing && count < min * s.strongAlertBelowFraction;
      const make = s.quotasIndicative ? warn : err;
      const msg = `Indicazione: almeno ${min} ${label} (ora ${count}).${strong ? ' Molto sotto la soglia: va motivato nel riassunto della finestra.' : ''}`;
      const viol = make(rule, msg, { count, min });
      if (strong) viol.strong = true;
      v.push(viol);
    };
    quota('squad.young', ps.filter((p) => isYoung(p.age)).length, s.minYoung, `under ${s.youngMaxAge}`);
    quota('squad.experienced', ps.filter((p) => isExperienced(p.age)).length, s.minExperienced, `over ${s.experiencedMinAge}`);
    const loans = ps.filter((p) => p.loan);
    if (loans.length > g.loansIn.maxInSquad) {
      v.push(err('loan.max', `Massimo ${g.loansIn.maxInSquad} giocatori in prestito in rosa (ora ${loans.length}).`, { current: loans.length }));
    }
    const byClub = {};
    for (const p of loans) byClub[p.loan.parentClub] = (byClub[p.loan.parentClub] ?? 0) + 1;
    for (const [club, n] of Object.entries(byClub)) {
      if (n > g.loansIn.maxFromSameClub) {
        v.push(err('loan.sameClub', `Massimo ${g.loansIn.maxFromSameClub} prestiti dallo stesso club (${club}: ${n}).`, { club, current: n }));
      }
    }
    return result(v);
  }

  // ---------- Signing (all checks together) ----------

  /**
   * signing: { player, fee, wage, years, marquee? }
   * player.loan set means an incoming loan (no fee and contract-length checks).
   */
  function validateSigning(state, signing) {
    const { player, fee = 0, wage = 0, years, marquee = false } = signing;
    const checks = [
      validateWage({ wage }, state, { marquee }),
      g.budget?.single ? validateBudget({ fee, wage }, state) : validateFee({ fee }, state),
      validateForeigner(player, state),
      validateOvr(player, state.division),
    ];
    if (player.loan) checks.push(validateLoanIn(player, state));
    else if (years != null) checks.push(validateContract({ age: player.age, years }));
    const size = state.players.length + 1;
    if (size > g.squad.maxSize) {
      checks.push(result([warn('squad.size', `Dopo l'acquisto la rosa sale a ${size}: a fine finestra deve tornare a massimo ${g.squad.maxSize}.`, { size })]));
    }
    return merge(...checks);
  }

  // ---------- Justifying indicative rules ----------

  /**
   * Warnings the DoF overrides must be justified in the decision's rationale:
   * rationale.against = [{ text, rule? }], where rule names the warning it answers.
   * Returns the warnings with no matching justification (empty = fully justified).
   */
  /**
   * An offer plan before negotiating in the game: the worst case (max fee, max wage) must already pass every signing
   * rule, and the opening bid cannot exceed the max fee.
   */
  function validateOfferPlan(state, { player, opening, maxFee, maxWage, years, marquee = false }) {
    const v = [];
    if (maxFee == null) v.push(err('plan.maxFee', 'Manca il cartellino massimo (0 per uno svincolato).'));
    if (maxWage == null) v.push(err('plan.maxWage', "Manca l'ingaggio massimo."));
    if (opening != null && maxFee != null && opening > maxFee) {
      v.push(err('plan.opening', `La prima offerta (${eur(opening)}) supera il cartellino massimo (${eur(maxFee)}).`, { opening, maxFee }));
    }
    if (!player.loan && years == null) v.push(err('contract.missing', 'Indica gli anni di contratto.'));
    return merge(result(v), validateSigning(state, { player, fee: maxFee ?? 0, wage: maxWage ?? 0, years: player.loan ? null : years, marquee }));
  }

  function missingJustifications(res, rationale) {
    const answered = new Set((rationale?.against ?? []).map((a) => a.rule).filter(Boolean));
    return res.violations.filter((v) => v.severity === 'warning' && !answered.has(v.rule));
  }

  // ---------- Strategy context (no rules: data for the DoF's judgment) ----------

  function squadProfile(state) {
    const s = g.squad;
    const ps = state.players;
    const ages = ps.map((p) => p.age);
    const count = (f) => ps.filter(f).length;
    return {
      size: ps.length,
      averageAge: ps.length ? Math.round((ages.reduce((a, b) => a + b, 0) / ps.length) * 10) / 10 : null,
      young: { count: count((p) => isYoung(p.age)), indicativeMin: s.minYoung, label: `under ${s.youngMaxAge}` },
      experienced: { count: count((p) => isExperienced(p.age)), indicativeMin: s.minExperienced, label: `over ${s.experiencedMinAge}` },
      byBand: {
        'under 21': count((p) => p.age <= 21),
        '22-23': count((p) => p.age >= 22 && p.age <= 23),
        '24-27': count((p) => p.age >= 24 && p.age <= 27),
        '28-32': count((p) => p.age >= 28 && p.age <= 32),
        '33+': count((p) => p.age >= 33),
      },
      loans: count((p) => p.loan),
      foreigners: count((p) => isForeign(p)),
    };
  }

  // ---------- Sales ----------

  function validateYouthSale({ age, sellOnPercent }) {
    const r = g.youthSale;
    if (age > r.maxAge) return result([]);
    const { min, max } = r.sellOnPercent;
    if (sellOnPercent == null || sellOnPercent < min || sellOnPercent > max) {
      return result([warn('sale.sellOn', `Per un giovane (${age} anni) va chiesta una percentuale sulla futura rivendita tra il ${min}% e il ${max}%.`, { age, sellOnPercent })]);
    }
    return result([]);
  }

  // ---------- Academy ----------

  const averagePotential = ({ potentialMin, potentialMax }) => (potentialMin + potentialMax) / 2;

  /** Maximum average potential allowed for a prospect of this age, or null for no limit. */
  function academyLimit(age, divisionId) {
    const band = rulebook.academy.targetDivisionOffsetByAge.find(
      (b) => age >= b.minAge && (b.maxAge === null || age <= b.maxAge)
    );
    if (!band) return null;
    return division(divisionAbove(divisionId, band.offset)).academyTarget;
  }

  function evaluateProspect(prospect, divisionId) {
    const avg = averagePotential(prospect);
    const limit = academyLimit(prospect.age, divisionId);
    const v = [];
    if (prospect.potentialMax >= rulebook.academy.absoluteRejectMaxPotential) {
      v.push(err('academy.absolute', `Potenziale massimo ${prospect.potentialMax}: scarto immediato (filtro assoluto ${rulebook.academy.absoluteRejectMaxPotential}).`, { potentialMax: prospect.potentialMax }));
    }
    if (limit != null && avg > limit) {
      v.push(err('academy.limit', `Media del potenziale ${avg} oltre il limite per un ${prospect.age}enne (${limit}).`, { avg, limit }));
    }
    return { ...result(v), avg, limit };
  }

  function validatePromotion({ age }) {
    const min = rulebook.academy.promotionMinAge;
    return result(age < min ? [err('academy.promotion', `Promozione in prima squadra solo dai ${min} anni (${age}).`, { age })] : []);
  }

  // ---------- Staff ----------

  function validateScouts(scouts, divisionId) {
    const d = division(divisionId);
    const v = [];
    if (scouts.length > d.scouts.max) {
      v.push(err('staff.scouts', `In ${d.name} al massimo ${d.scouts.max} ${d.scouts.max === 1 ? 'osservatore' : 'osservatori'} (ora ${scouts.length}).`, { count: scouts.length }));
    }
    for (const s of scouts) {
      if (s.stars > d.scouts.maxStars) {
        v.push(err('staff.scoutStars', `Osservatore ${s.name ?? ''} da ${s.stars} stelle: in ${d.name} il massimo è ${d.scouts.maxStars}.`.replace('  ', ' '), { stars: s.stars }));
      }
    }
    return result(v);
  }

  /** slots: number of active coach slots for the season, as given by the manager. */
  function validateCoaches(coaches, divisionId, slots) {
    const d = division(divisionId);
    const v = [];
    if (slots != null && coaches.length > slots) {
      v.push(err('staff.slots', `Slot preparatori disponibili quest'anno: ${slots} (ora ${coaches.length}).`, { count: coaches.length, slots }));
    }
    if (d.coachesMaxStars != null) {
      for (const c of coaches) {
        if (c.stars > d.coachesMaxStars) {
          v.push(err('staff.coachStars', `Preparatore ${c.name ?? ''} da ${c.stars} stelle: in ${d.name} il massimo è ${d.coachesMaxStars}.`.replace('  ', ' '), { stars: c.stars }));
        }
      }
    }
    return result(v);
  }

  return {
    rulebook,
    division,
    divisionAbove,
    isYoung,
    isExperienced,
    isForeign,
    maxContractYears,
    validateContract,
    highestWage,
    validateWage,
    validateFee,
    operationCost,
    validateBudget,
    validateLoanIn,
    validateForeigner,
    validateOvr,
    validateSquad,
    validateSigning,
    validateOfferPlan,
    missingJustifications,
    squadProfile,
    validateYouthSale,
    averagePotential,
    academyLimit,
    evaluateProspect,
    validatePromotion,
    validateScouts,
    validateCoaches,
  };
}
