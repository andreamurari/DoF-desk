# Rule decisions

## Three tiers of rules (decided 2026-12-12)

The DoF should reason like a real sporting director, not apply quotas mechanically: with money to spend and a young prospect who can grow, it can go for an under 23; with little money and a need for experience, for an over 28 — whatever the indicative numbers say. But if everything were flexible the career would stop being hardcore, so rules come in three tiers:

1. **Fixed — the code blocks** (severity `error`). Constraints a real DoF is subject to, not choices: the window's budget, one pot for fees and wages (see below); wage cap (2× the highest earner, except the season's marquee signing); loans (max 5, max 2 from the same club); foreigners per window (work permits); **contract length by age**; academy rules (95 filter, promotion from 17); staff limits. The number of players in the squad is **not checked**: the group dropped the original 24-26 (December 2026).
2. **Indicative — the code flags, the DoF decides** (severity `warning`). Squad quotas (under 21 / over 28), OVR cap, youth sell-on percentage. The DoF may go against them, but every warning it overrides must be justified in the decision's rationale (`against`, with the rule it answers); `missingJustifications()` checks this. Safety net: at window close, a quota below half its minimum (e.g. no under 21 at all) is a **strong** warning the DoF must justify in the window summary.
3. **Strategy — the DoF's judgment**, not checked. The code feeds it the data a real DoF would weigh: budget compared with the division, the squad's age profile (`squadProfile()`), uncovered roles, and the rationales of the players already in the squad.

## Convention adopted

**"under N" includes N, "over N" includes N.** It is the only reading with no gaps in the prompt's contract bands (under 23 / 24-29 / over 30) and it matches the training-plan split (under 21 / 22 and up).

## Values in the rulebook

Defaults where the prompt gives a range; change them in `src/rules/rulebook.json`.

| Rule | Tier | Prompt says | Value | Notes |
|---|---|---|---|---|
| Contract, under 23 | fixed | "fino a 4-5 anni" | max **5** | |
| Contract, over 33 | fixed | "over 30 max 2, over 33 solo 1" | 30-32 → 2 years, **33+** → 1 year | follows the convention above |
| Foreigners, Championship | fixed | "massimo 3-4 per sessione" | max **3** | |
| Scouts' stars, Championship | fixed | "max 3-4 stelle" | max **4** | |
| Scouts, League One / Championship | fixed | "1-2", "2-3" osservatori | max **2** / max **3** | treated as maximums |
| Academy "limite" vs "target" | fixed | the same numbers (78/82/86) are called both | a **ceiling** on the average potential | |
| Marquee wage ("colpo stagionale") | fixed | "salvo ok esplicito del DS" | **1 per season** | |
| Squad size | not checked (dropped by the group) | "24-26 giocatori" | – | |
| Under-21 quota | indicative | "almeno 4-5" | **4** | strong warning at close below 2 |
| Over-28 quota | indicative | "almeno 4-5" | **4** | over 28 = 28 or older; strong warning at close below 2 |
| OVR cap | indicative | "scale indicative, si possono superare per occasioni vantaggiose" | per division | |
| Sell-on for young players | indicative | "10-20%" | **10-20%**, under 21 only | |

## Left to the model (not enforced in code)

- Allowed origins per division (lists kept in the rulebook, used in the prompt) — can become a check once the candidate form has a league field.
- Championship: no "luxury pensioners" (over 32) on Premier League wages — needs a definition of "Premier League wage".
- Premier League, first season: no world-class players.
- "Offerta importante" for a sale and "livelli da top player" for big-club poaching — no threshold in the prompt yet (phase 5).

## Platform

- **Players must be invited as Contributors, not Viewers.** The phase 0 test showed that a Viewer cannot write to the database, not even to their own private space, whatever the rules say (2026-12-12).
- **One artifact per group.** A career can be shared by several players. Database rules work by role, not by person, so each group gets its own copy of the artifact; careers live in the shared area (`careers/...`), not in private user spaces (2026-12-12).

## One budget for fees and wages

As in the group's game, transfers and wages share **one budget per window** (decided 2026-12-13). Every operation is charged as its fee plus **one year of the wage change** (weekly wage × 52, `general.budget.wageWeeksCharged` in the rulebook):

- signing (transfer, free agent, loan, academy promotion): fee + wage × 52;
- renewal: (new wage − old wage) × 52, so a pay cut gives money back;
- sale: the fee and one year of the freed wage come back;
- release: one year of the freed wage comes back, minus the release cost;
- loan out and return: no effect.

An operation that costs more than what is left is blocked (`budget.cost`, fixed). There is no separate weekly wage budget; the wage cap (2× the highest earner) still applies.

