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
careers/{careerId}/notes/{noteId}       the DoF's notebook (see Memory): n, text, kind, when, status, outcome
careers/{careerId}/logs/{windowId}      end-of-window log (summary)
data/users/{userId}/...                 personal preferences only
```

One document per item, never a whole list in one document: a write replaces the whole document, so two members editing at once would overwrite each other. Pages subscribe with `onSnapshot` to see each other's changes.

### Memory

The model has no memory between calls: memory is data the app stores and puts back into each call. Three layers:

1. **Facts (state)** — squad, contracts, wages, budget, loans, academy, staff. Stored as documents, kept up to date by the app, never by the model. Each call gets a compact snapshot computed by code (e.g. the squad as a short table, budget left, highest wage, quotas, foreigners signed this window), plus tools (`get_club_state`, `get_player`, …) for details on demand.
2. **History (events)** — every decision and operation as one document: who, when, what, why (the DoF's reasoning in one line). The app sends only what the task needs: the current window's events in full, older ones through the end-of-window logs.
3. **The DoF's notebook (judgment)** — what the model itself wants to remember and that is not a fact: plans ("sell X in January if an offer ≥ 1.5× value arrives"), promises ("Y is a starter this season"), watchlists, the reasons behind a strategy. The model writes it through a tool (`add_note`, `close_note`), with a size limit, so it stays short. Open notes go into every call.
4. **Decision rationales** — every signing, sale and renewal stores *why that player* was chosen, and the short form travels with every future decision (see below).

#### Decision rationales

A rationale says **why this player was chosen** (or sold, or renewed): the concrete reasons, tied to his numbers. It is not a description of the club's needs.

> *Compriamo X perché ha un buon prezzo e richieste di stipendio piuttosto basse. Inoltre, data la sua alta abilità nei passaggi corti, può essere un buon regista difensivo.*
>
> *Vendiamo Y perché è arrivata un'offerta irrinunciabile, nonostante avesse un ottimo fit col ruolo di punta centrale, in quanto la sua finalizzazione era molto alta.*

It applies to **signings** (transfer, free agent, loan, academy promotion), **sales** (including releases and loans out) and **renewals** (and letting a contract run out). None of them can be saved without a rationale: the DoF's answer must include it, and a decision entered by hand asks the manager to write it.

Structure (stored on the player and in the event log):

- **reasons** — why yes, each with a type and, where it applies, the evidence from the player's data:
  - `price` — fee compared with market value and the budget for the role;
  - `wage` — wage demands compared with the wage structure;
  - `fit` — fit with the role sought, **with the attributes that make it** (e.g. short passing 78 → defensive playmaker; finishing 81 → striker; height 1,91 m → target man);
  - `age` / `potential` — profile and growth;
  - `resale` — sell-on value, future sale;
  - `offer` — for sales: the offer received compared with value and threshold;
  - `contract` — for renewals and expiries: age band, length, wage.
- **against** — what was weighed and accepted anyway (the "nonostante"): for a sale, the fit or quality being lost; for a signing, a weak attribute, a high wage, a short contract.
- **short** — one line, at most ~150 characters, built from the above (*"X: buon prezzo, ingaggio basso, passaggio corto alto → regista difensivo"*; *"Y venduto: offerta irrinunciabile, nonostante ottimo fit da punta (finalizzazione alta)"*).

How it is used:

- **Every** DoF call includes the short rationale of every player in the squad, one line each next to the squad table, also when the decision is about someone else. A new decision is judged against why the others were chosen: a second defensive playmaker has to make sense next to "X: passaggio corto alto → regista difensivo"; after selling Y, the DoF knows which qualities (finishing) the squad has lost and must replace.
- When a decision concerns a player directly (sale, renewal, loan out, incoming offer, end of contract) the call includes his **full** rationale, and the DoF must say whether the original reasons still hold (e.g. the price was good, but has the fit held up?).
- At window close the DoF reviews each squad rationale in one line (holds / changed / failed); changes are appended, the original is never overwritten.
- Players who left keep their rationale and the rationale of the exit in the archive; the short forms of the last season's exits stay in the calls, so the DoF remembers what it sold and why.

At ~26 players plus recent exits the short rationales cost about one to one and a half thousand tokens per call.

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
  - U21 and O28 quotas (squad size: not checked, the group's choice);
  - remaining budget and wage bill;
  - academy filter (average potential by age, reject if max reaches 95).
- **Automated tests** run with Node outside the artifact, so the rules can change without fear of breaking things.

## Phase 2 — Data & base UI

Data model as in *One artifact per group* above (one document per item). Player fields: identity, position, OVR, potential, height, foot, nationality, contract, wage, loan, sell-on %, key attributes for the role (the evidence rationales point to), rationale history.

Screens:

- guided career setup;
- squad editor, with quick entry and table paste;
- club dashboard with budget, wage bill, quotas and red warnings for broken rules.

At the end of this phase the app is already a useful manager tool, even without the DoF.

## Phase 3 — DoF: analysis & budget

The DoF is a chat inside the app (`app/dof.js`, wired in `app/app.js`), called through `claude.use('sample')` with the account of whoever is writing. The conversation is shared by the group (`careers/{id}/chat`).

Done:
- **Prompt built for every turn**: role and way of working, the club's rules *generated from the rulebook* (so text and code never disagree), the tactical identity (from the original prompt; a career can override it with `identity`), how to write rationales; then the club now (budget, wage bill and cap, quotas, warnings, the squad with attributes and each player's last rationale, recent decisions) and the last 20 messages.
- **Decisions through a tool, confirmed by a person**: when a decision is taken the model calls `proponi_decisione`. The code reads it, finds the player, runs the same checks as the forms (rules, single budget, missing justifications): if something fails the model gets the reasons back and corrects; otherwise a **proposal card** is saved (`careers/{id}/proposals`) and anyone in the group can *Registra*, *Modifica* (the form opens filled in) or *Scarta*. Nothing is recorded without a click.
- Quick prompts: squad analysis (gaps, sales, profiles, budget split by position), contracts, situation.
- **League table**: at mid and end of season (or any time) the group pastes the table (`careers/{id}/reports`). The desk shows our position and zone; the DoF gets our row, the gaps to the promotion, play-off and relegation places (zones per division in the rulebook, `divisions.*.table`), attack and defence ranked against the league, the trend since the previous table and the users' notes, and is asked for a season review on save.

Next:
- **Paste a conversation** (done): paste a chat held elsewhere (up to 60,000 characters); the DoF proposes the decisions actually taken, one card each through the usual tool and checks, skips those already recorded or missing figures and lists what it skipped. The chat keeps a one-line note, not the pasted text.
- **The DoF's notebook** (memory layer 3, done): the DoF writes it by itself through the `taccuino` tool, no confirmation: plans, promises, players to follow, the reason for a strategy, each with when to pick it up (next window, January, summer, end of season). One call adds and closes notes; at most 12 open, 220 characters each; closing needs an outcome. Open notes go into every prompt; the panel shows them and lets the group close one by hand. Stored in `careers/{id}/notes`, included in the backup.
- Structured analysis cards (gaps, budget split by position) if the chat answers prove too loose.

## Phase 4 — Negotiations

How the group works the market: a session starts with the whole squad (with the season's statistics: presenze, gol, assist, voto medio, porte inviolate) and the league table, both readable from photos; "Analisi e identikit" asks the DoF for the weak points, with numbers, and an identikit for each one to cover, with a priority (the caps of all open identikits are compared with the budget). Mercato shows how fresh the squad, its statistics and the table are. For each identikit they search FC and bring 4-5 alternatives, the DoF ranks them, they buy the first they can in FC and bring only the outcome to the chat. The negotiation itself stays out of the app.

- The identikit (`definisci_identikit`, "Chiedi un identikit" in Mercato): one role of the 5-3-2, why the squad needs it, filters that work in FC (roles, age, OVR, potential, height, foot), up to six indispensable attributes with minimums, the PlayStyles wanted, a cap (fee, wage, years) and where to look. The code rejects a cap the budget or the rules cannot carry. It opens a search; "Copia l'identikit" puts it in the group chat. Profiles imported for that role join it, each marked with what falls outside the identikit (`identikitMisses`); the DoF's ranking completes the same search (same name, or the only identikit for the role).

**Done (first part):**
- Profiles (`careers/{id}/candidates`): a form, a CSV import (extra columns Club, Campionato, Prezzo; instructions for ChatGPT from screenshots), or passed to the DoF in the chat.
- **Role fit computed in code** (`app/dof.js`, `ROLE_SLOTS`): the eleven roles of the 5-3-2 with height range and weighted key attributes. Fit = weighted average of the key attributes − half a point for every point under a role's floors (the attributes it cannot do without, e.g. PasC 65 for the central "regista" CB; at most 12) − up to 8 for height outside the range (0.8 a cm) − 3 (`ALT_ROLE_PENALTY`) when the role is one of the player's alternative positions rather than his main one − 2 on a flank for the other foot; no score below half of the key attributes known. A player has a fit **only in his own roles** (main and alternative, as written in the squad; ES/ED count as TS/TD, the wing-backs of FC's 5-3-2): the code never moves him to a role he does not have because of his attributes (the group's choice, December 2026). The same scale ranks the squad and the profiles. The pitch and the prompt use one best eleven (FORMAZIONE MIGLIORE PER FIT), every player in one role only, found by maximising the total fit (Hungarian algorithm); a role nobody has among his roles with fit at least 60 (`FIT_MIN`) stays empty, a weak point for the market; the per-role alternatives follow, and the DoF writes fits as "fit 69".
- **Searches ranked by the DoF** (`classifica_candidati` tool, `careers/{id}/searches`): one call per role with every profile in order of preference, each with its reason, an optional cap (fee, wage, years) and an "avoid" flag. Every profile not avoided must pass the fixed rules and the budget at its cap or asking price, or the whole ranking goes back to the model with the problems.
- The outcome: the group says who was bought and the final figures, in the chat or with "Preso" on the profile (a small form: type, fee, wage, years, an optional note). The DoF writes the rationale (fit, key attributes, PlayStyles, price against the cap, place in the ranking, a "nonostante" for every guideline exceeded) and registers the signing at once (`proponi_decisione` with `concluso: true`): no card to confirm, since the deal is already done in FC; it is undone from Decisioni. The code still checks every rule: a violated one blocks, a missing justification goes back to the DoF. The search closes and the other profiles are dropped. A decision that is only proposed (concluso false) still becomes a card to confirm. "Compila a mano" keeps the full signing form; "Non preso nessuno" closes a search without a signing.
- Window close: squad checks at close (24–26 blocks), summary (budget, signings, exits, renewals, wage bill) saved in `careers/{id}/windows`, next window opened with its budget and the foreign-signings counter reset; optional review by the DoF.

- PlayStyles on squad players and profiles (form, CSV column `PlayStyles`, chat), kept as the game writes them, a PlayStyle+ with a trailing "+". They are not in the computed fit: names change with the game's language, so matching them in code would be fragile. The DoF weighs them against the role and cites them in its reasons.

**Still open:** nothing for now.
- Dropped: a step-by-step offer plan and negotiation log, since the group negotiates in FC and brings only the outcome.

## Phase 5 — Ongoing management (trimmed)

**Principle:** the group consults the DoF almost only during transfer windows (summer and January), plus the league table at mid and end of season. The app must not add steps outside those sessions: one action instead of three, the negotiation stays in FC, only the outcome reaches the chat.

- Incoming offers, renewals, expiries: handled in the chat during the window, recorded as cards like every other decision (done through phase 3). Thresholds such as "≥ 1.5× value" can go into the DoF's prompt if the group wants them.
- Dropped: the monthly academy report and the staff checks, which would mean sessions outside the windows.

## Phase 6 — Window close & new season

- Auto-generated end-of-window log (done, see phase 4).
- **Season close** (done): outcome suggested by the final table (direct promotion and relegation places; play-offs left to the user), next division within the rulebook, contracts ending this season (`contractUntil` ≤ year + 1) leaving at zero cost unless unticked, loans in ending, players out on loan coming back, ages + 1, the summer window opened with its budget. The season is saved in `careers/{id}/seasons` and reaches the DoF's prompt (STAGIONI CONCLUSE); the current-table block only reads this season's tables. Optional season review by the DoF.
- **JSON backup** (done): "Scarica un backup" in Impostazioni downloads the career and all its collections as one JSON file (also copied to the clipboard, in case the page cannot download); "Ripristina da un backup" recreates it as a new career, so nothing is ever overwritten.
- **Undo** (done): the latest decision on each player can be undone while its window is open. Signings delete the player (the profile goes back to its search, which reopens with the profiles it dropped); other decisions restore the player's status, exit, wage, contract and rationales; the budget, the foreign counter and the marquee count go back. The event stays in the log, marked as undone, and leaves the DoF's prompt and the window summary.

## Phase 7 — Beta

3–5 users, one full season each. Collect where the app creates friction and where the DoF gets it wrong, then refine prompt and thresholds.

## Planned extra (after phase 4) — read screenshots directly

Decided 2026-12-12. Today the squad and the candidates come in as CSV (also prepared by ChatGPT from screenshots, see `docs/import-csv.md`). Next step: the app reads FC 26 screenshots itself and saves the table data, with no external tool.

- The user uploads one or more screenshots (squad list, player card, scouting report) with a file input.
- The page sends the images to Claude (`sample` with images) with a fixed extraction prompt and a JSON schema matching the import fields (name, position, alternative positions, age, OVR, potential, nationality, wage, value, contract, height, foot, attributes).
- The result goes into the **same preview as the CSV import**, editable cell by cell, with unreadable values left blank (never guessed) and highlighted.
- Nothing is saved until the user confirms the preview: one misread OVR skews every calculation. Then the normal import runs (new players added, existing ones updated only in the fields read).
- Same flow for scouting candidates (phase 4) and for the monthly academy report (phase 5).
- Model calls run on each user's own Claude account, like the DoF's.

## Main risks

- **Platform rate limits** — mitigate with few, well-built calls instead of many small ones.
- **Tedious data entry** — mitigate with table paste and screenshot reading.
- **Artifact platform changes** — keep the logic separate from the platform so a migration stays cheap.

## Rough timing

Working a few evenings: phases 0–4 (a DoF that works on the transfer market) take 2–3 weekends; phases 5–7 another 1–2.

## Later: level 3

If the app needs to open up to people without Claude, or needs owned data (leaderboards, aggregate stats), migrate to Supabase + Vercel + Claude API with tool use. Rules, validators, prompt and answer formats are JS and text, so they carry over almost intact; only the data layer and the model-call layer change.
