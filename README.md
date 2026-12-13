# DoF Desk

An AI Director of Football for hardcore, realistic FC 26 career mode. You're the manager; it runs the transfer budget, contracts and academy — with hard rules enforced in code and judgment left to Claude.

## Why

Career mode is more fun when the board doesn't let you sign whoever you want. DoF Desk started as a long system prompt pasted into a Claude chat: Claude played the club's Director of Football and enforced a strict, realistic rulebook — contract lengths by age, wage caps, loan limits, foreign-player quotas, OVR caps per division, academy thresholds.

It worked, but a chat has a weakness: over a long career the model has to *remember* every number (budget left, highest wage, active loans) and apply every rule from memory. Sooner or later it miscounts or forgets one.

## The principle

> **Hard rules live in code. Judgment lives in the model.**

- **Code** validates everything deterministic: contract length by age, wage cap (max 2× the highest earner), max 5 loans (max 2 from the same club), foreigners per window, squad size and U21/O28 quotas, OVR caps per division, academy filters, staff star limits, remaining budget.
- **The model** does what needs judgment: spotting squad gaps, ranking candidates, setting prices and negotiation strategies, deciding on incoming offers, assessing academy prospects — and sounding like a real DoF.

Every call to the model starts fresh with a compact, already-validated snapshot of the club, so nothing depends on chat history. Every proposal the model makes passes through the validators before you see it.

## How it runs

DoF Desk is a single HTML/JS page published as a Claude artifact. It uses three platform features:

- **db** — each user has a private space for their careers (not even the owner can read it);
- **user** — identifies who is using the app;
- **sample** — calls Claude from the page, with the page's own JavaScript functions exposed as tools.

No backend, no API keys: each user runs the model on their own Claude account.

## Repository layout

```
app/        the DoF Desk artifact: index.html + app.js (app/dev/: local stand-in for the platform)
artifact/   the phase 0 feasibility test page
scripts/    build.mjs: assembles dist/ with the artifact's published layout
src/rules/  rules engine: rulebook.json + validators.js (pure JS, no platform code)
test/       automated tests for the rules engine (npm test)
prompt/     the original chat prompt, kept as a reference
docs/       development plan, rule decisions, CSV import guide and template
```

## Running the tests

Requires Node 20 or later. No dependencies to install.

```
npm test
```

## Building and testing the app

```
npm run build
```

`dist/` gets the artifact's published layout (`index.html`, `app.js`, `rules/validators.js`, `rules/rulebook.json`) plus `dev.html`, the same page with an in-memory stand-in for the platform's database and user: serve `dist/` locally (e.g. `python -m http.server`) and open `dev.html` to try the app without touching real data. Only the four published files go to the artifact; it declares the `db` and `user` (with `profile`) capabilities.

Players must be invited to the artifact as **Contributors**: Viewers can read but not write. One copy of the artifact per group of players.

## Roadmap

- [x] **Phase 0 — Feasibility test.** A minimal page that checks platform features, user identity, persistent storage, a Claude call with a tool, and rate limits — run by the owner and by an invited friend. All green, as long as players are invited as **Contributors** (Viewers cannot write to the database).
- [x] **Phase 1 — Rules engine.** Rules in three tiers (fixed, indicative, strategy — see [docs/decisions.md](docs/decisions.md)). Rulebook as JSON (one section per division), pure-JS validators returning `{ok, violations[]}`, automated tests run with Node.
- [x] **Phase 2 — Data & base UI.** Career setup wizard, squad editor (with table paste and key attributes), club dashboard with the 5-3-2 drawn on a pitch, budget, wage bill, quotas and rule warnings. Signings, renewals, sales, releases and loans out are recorded with their rationale and checked by the rules engine; the decision log is shared by the group.
- [x] **Phase 3 — DoF: analysis & budget.** Chat with the DoF inside the app, decisions proposed by the model through a tool, checked by the rules engine and recorded with one click; paste a conversation to extract its decisions as cards; the DoF's notebook, written by the DoF to carry plans and promises from one window to the next.
- [x] **Phase 4 — Transfer market.** Profiles (form, CSV, chat) with PlayStyles, role fit computed in code against the squad, searches ranked by the DoF and checked against rules and budget, the outcome recorded from the chat with one click, window close with its summary. The negotiation itself stays in FC.
- [x] **Phase 5 — Ongoing management (trimmed).** The DoF is consulted during transfer windows: offers, renewals and expiries go through the chat as cards. Monthly academy report and staff checks dropped to keep the app light.
- [x] **Phase 6 — Window close & new season.** Window close with its log, season close (final table, outcome, division, expiring contracts, loans, ages, summer window), undo of the latest decision on a player, JSON backup restored as a new career.
- [ ] **Phase 7 — Beta.** 3–5 users, one full season each.
- [ ] **Extra — Read screenshots directly.** Upload FC 26 screenshots (squad, player cards, scouting); Claude extracts the table data into the import preview, saved only after the user confirms. Planned after phase 4.

See [docs/plan.md](docs/plan.md) for the full plan.

## Disclaimer

DoF Desk is a fan-made tool. It is not affiliated with, endorsed by or connected to Electronic Arts. "EA SPORTS FC" and "FC 26" are trademarks of their respective owners and are mentioned only to describe what the tool is for.

## License

[MIT](LICENSE)
