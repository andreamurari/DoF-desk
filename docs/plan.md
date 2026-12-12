# Development plan (level 2: Claude artifact)

The plan is ordered so that the risky parts are checked first and every phase ends with something usable.

## Architecture

One HTML/JS artifact using three platform features:

- **db** — a private space per user holding their careers; not even the owner can read it.
- **user** — identifies who is using the app, so we know where to store their data.
- **sample** — calls to Claude. Each call starts from scratch, with no memory of previous ones, and accepts page functions as tools.

Stateless calls are an advantage: the model never depends on chat history. Each call gets the DoF prompt, a compact, validated snapshot of the club and the task at hand.

## Phase 0 — Feasibility test (one evening)

Question to answer before writing real code: can an external user who receives the link actually use the app?

A minimal page saves a document, reads it back and calls Claude. Run it yourself and have a friend run it with their own Claude account. Check:

- login and saving work for them;
- the consent prompt on the first Claude call appears and works;
- roughly how tight the rate limits are.

Share the page with the friend **by name** from the Share menu, not with a public link: the platform only identifies members of your organization or invited people. With a public link the identity test fails, and without identity there is no private space for the career.

Page: `artifact/fase0-test.html` (published as "Tranmere DS · test di fattibilità").

## Phase 1 — Rules engine (pure JS, testable)

The core of the app; independent of Claude.

- **Rulebook as JSON**, one section per division: OVR caps, starter bands, foreigners per window, allowed origins, max staff stars, academy thresholds.
- **Validators**, each a function returning `{ok, violations[]}`:
  - contract length by age band;
  - wage cap (max 2× the highest earner, with an explicit "marquee signing" exception);
  - loans (max 5 in squad, max 2 from the same club);
  - foreigners per window;
  - squad size, U21 and O28 quotas;
  - remaining budget and wage bill;
  - academy filter (average potential by age, reject if max reaches 95).
- **Automated tests** run with Node outside the artifact, so the rules can change without fear of breaking things.

## Phase 2 — Data & base UI

Data model: one document per item, since lists in a single document would grow too large.

- `career`: club, season, division, formation, settings
- `players`: identity, position, OVR, potential, height, foot, nationality, contract, wage, loan, sell-on %
- `windows`: starting and remaining budget, foreigners signed, current phase
- `candidates`, `events` (decision history), `academy`

Screens:

- guided career setup;
- squad editor, with quick entry and table paste;
- club dashboard with budget, wage bill, quotas and red warnings for broken rules.

At the end of this phase the app is already a useful manager tool, even without the DoF.

## Phase 3 — DoF: analysis & budget

- **New, short prompt**: only role, selection priorities (tactical fit > physique and height > OVR > age and potential > cost), tone and answer format. Numeric rules are no longer in the text — code enforces them.
- **Tools**: `get_club_state`, `validate_operation`, `simulate_signing`.
- **JSON answers** with a fixed schema, shown as cards: gaps found, suggested sales, budget split by position, profiles to scout.
- **Model tiers**: quick for summaries and formatting, default for decisions.

## Phase 4 — Negotiations

- Candidate form with every needed field: height, key stats, alternative positions, PlayStyles, market value, nationality.
- The DoF returns a reasoned ranking and an offer plan: opening bid, max fee, max wage, contract years, sell-on %, walk-away point.
- **Post-validation**: every proposal passes through the validators before being shown. If it breaks a rule, the request goes back to the model with the violation.
- Enter the outcome (accepted, counter-offer, rejected) and the club state updates itself.

## Phase 5 — Ongoing management

- Incoming offers: the DoF decides using defined thresholds (e.g. ≥ 1.5× value, max 2 starters sold per window) and names replacement profiles.
- Monthly academy report: for each prospect — promote, release, "big club poaching" or keep.
- Staff: slot entry at season start and max-star checks.

## Phase 6 — Window close & new season

- Auto-generated end-of-window log.
- Season rollover: ages, contract expiries, loan returns.
- Promotion or relegation: the division changes, and so do the rules applied.
- JSON export/import: backup, and a path to a future level-3 migration.

## Phase 7 — Beta

3–5 users, one full season each. Collect where the app creates friction and where the DoF gets it wrong, then refine prompt and thresholds.

## Optional extra

The platform can send images to Claude, so a user could upload a screenshot of their FC squad and have the players extracted automatically. The user must always confirm the reading: one misread OVR skews every calculation.

## Main risks

- **Platform rate limits** — mitigate with few, well-built calls instead of many small ones.
- **Tedious data entry** — mitigate with table paste and screenshot reading.
- **Artifact platform changes** — keep the logic separate from the platform so a migration stays cheap.

## Rough timing

Working a few evenings: phases 0–4 (a DoF that works on the transfer market) take 2–3 weekends; phases 5–7 another 1–2.

## Later: level 3

If the app needs to open up to people without Claude, or needs owned data (leaderboards, aggregate stats), migrate to Supabase + Vercel + Claude API with tool use. Rules, validators, prompt and answer formats are JS and text, so they carry over almost intact; only the data layer and the model-call layer change.
