# Development plan (level 2: Claude artifact)

The plan is ordered so that the risky parts are checked first and every phase ends with something usable.

## Architecture

One HTML/JS artifact using three platform features:

- **db** — the career data. Each artifact has its own database.
- **user** — identifies who is using the app (for the decision log and per-user preferences).
- **sample** — calls to Claude. Each call starts from scratch, with no memory of previous ones, and accepts page functions as tools.

Stateless calls are an advantage: the model never depends on chat history. Each call gets the DoF prompt, a compact, validated snapshot of the club and the task at hand.

### One artifact per group

A career can be shared by a group of players (e.g. two friends running the same club). Database rules grant access by role, not by person, so groups are isolated by giving **each group its own copy of the artifact**, with only its members invited as Contributors. Same code everywhere; updates are republished to every copy.

Inside an artifact, careers live in the shared area of the database (not in `data/users/`, which nobody else can read), so every member sees the same club live:

```
careers/{careerId}                      club, season, division, formation, settings, members
careers/{careerId}/players/{playerId}   one document per player
careers/{careerId}/windows/{windowId}   budget, foreigners signed, phase
careers/{careerId}/candidates/{id}
careers/{careerId}/academy/{id}
careers/{careerId}/events/{eventId}     one document per decision or operation, with author
careers/{careerId}/notes/{noteId}       the DoF's notebook (see Memory)
careers/{careerId}/logs/{windowId}      end-of-window log (summary)
data/users/{userId}/...                 personal preferences only
```

One document per item, never a whole list in one document: a write replaces the whole document, so two members editing at once would overwrite each other. Pages subscribe with `onSnapshot` to see each other's changes.

### Memory

The model has no memory between calls: memory is data the app stores and puts back into each call. Three layers:

1. **Facts (state)** — squad, contracts, wages, budget, loans, academy, staff. Stored as documents, kept up to date by the app, never by the model. Each call gets a compact snapshot computed by code (e.g. the squad as a short table, budget left, highest wage, quotas, foreigners signed this window), plus tools (`get_club_state`, `get_player`, …) for details on demand.
2. **History (events)** — every decision and operation as one document: who, when, what, why (the DoF's reasoning in one line). The app sends only what the task needs: the current window's events in full, older ones through the end-of-window logs.
3. **The DoF's notebook (judgment)** — what the model itself wants to remember and that is not a fact: plans ("sell X in January if an offer ≥ 1.5× value arrives"), promises ("Y is a starter this season"), watchlists, the reasons behind a strategy. The model writes it through a tool (`add_note`, `close_note`), with a size limit, so it stays short. Open notes go into every call.
4. **Signing rationales** — every signing stores *why* it was made, in two forms, and the short form travels with every future decision (see below).

#### Signing rationales

Every signing (transfer, free agent, loan, academy promotion) is recorded with its rationale. A signing cannot be saved without one: the DoF's offer plan must include it, and a signing entered by hand asks the manager to write it.

Stored on the player (`players/{id}.signing`) and in the event log:

- **full** — the complete reasoning: the gap it fills, the role in the formation, why this candidate over the others, expectations (starter, rotation, bridge, resale), horizon and conditions ("bridge for two seasons until Z is ready", "sell if an offer ≥ 1.5× value arrives after the first season");
- **short** — one line, at most ~150 characters, written at signing time ("Braccetto sx titolare, colma la lacuna DC; ponte 2 anni verso il giovane Z");
- structured fields the app can use: role, expected status, horizon (seasons), resale intent.

How it is used:

- **Every** DoF call includes the short rationale of every player currently in the squad, as one line each next to the squad table — also when the decision is about a different player. A new signing is judged against why the others were signed: buying a third left centre-back has to make sense next to "X signed as starting left centre-back".
- When a decision concerns a player directly (sale, renewal, loan out, incoming offer, end of contract) the call includes his **full** rationale, and the DoF must say whether the original reason still holds.
- At window close the DoF reviews each rationale in one line (holds / changed / failed); changes are appended, the original is never overwritten, so the history of the reasoning stays.
- When a player leaves, his rationale stays in the archive together with the reason for the exit, and the end-of-window log keeps the short form.

At ~26 players the short rationales cost about one thousand tokens per call.

At window close the app generates the **end-of-window log** (squad, budget, wage bill, highest wage, active loans, sell-on clauses, academy prospects), and the model adds a short summary of the window and closes notes that no longer apply. That log is the long-term memory: next season, the model reads logs, not hundreds of events.

Each phase builds its own context: e.g. negotiations get the snapshot, the gaps decided in the analysis, the open notes and the candidates; the academy report gets only the academy, the targets and the academy notes.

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

Data model as in *One artifact per group* above (one document per item). Player fields: identity, position, OVR, potential, height, foot, nationality, contract, wage, loan, sell-on %.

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
- The offer plan includes the signing rationale (full and short form); the app refuses to record a signing without it.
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
