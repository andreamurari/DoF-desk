# Rule decisions

The original prompt leaves some rules open. The rules engine (`src/rules/rulebook.json`) needs one number per rule, so each choice below is a default to confirm or change.

## Convention adopted

**"under N" includes N, "over N" includes N.** It is the only reading with no gaps in the prompt's contract bands (under 23 / 24-29 / over 30) and it matches the training-plan split (under 21 / 22 and up).

## Open — defaults to confirm

| Rule | Prompt says | Default in the rulebook | Notes |
|---|---|---|---|
| Contract, under 23 | "fino a 4-5 anni" | max **5** | |
| Contract, over 33 | "over 30 max 2, over 33 solo 1" | 30-32 → 2 years, **33+** → 1 year | follows the convention above |
| Under-21 quota | "almeno 4-5" | min **4** | |
| Over-28 quota | "almeno 4-5" | min **4** | over 28 = 28 or older |
| Foreigners, Championship | "massimo 3-4 per sessione" | max **3** | |
| Scouts' stars, Championship | "max 3-4 stelle" | max **4** | |
| Scouts, League One / Championship | "1-2", "2-3" osservatori | max **2** / max **3** | treated as maximums |
| Academy "limite" vs "target" | the same numbers (78/82/86) are called both | treated as a **ceiling** on the average potential | |
| OVR cap | "scale indicative, si possono superare per occasioni vantaggiose" | over the cap = **warning**, not an error | the DoF decides |
| Sell-on for young players | "10-20%" | under 21 only, below 10% or above 20% = **warning** | |
| Marquee wage ("colpo stagionale") | "salvo ok esplicito del DS" | **1 per season** | |

## Left to the model (not enforced in code)

- Allowed origins per division (lists kept in the rulebook, used in the prompt) — can become a check once the candidate form has a league field.
- Championship: no "luxury pensioners" (over 32) on Premier League wages — needs a definition of "Premier League wage".
- Premier League, first season: no world-class players.
- "Offerta importante" for a sale and "livelli da top player" for big-club poaching — no threshold in the prompt yet (phase 5).

## Platform

- **Players must be invited as Contributors, not Viewers.** The phase 0 test showed that a Viewer cannot write to the database, not even to their own private space, whatever the rules say (2026-12-12).
- **One artifact per group.** A career can be shared by several players. Database rules work by role, not by person, so each group gets its own copy of the artifact; careers live in the shared area (`careers/...`), not in private user spaces (2026-12-12).
