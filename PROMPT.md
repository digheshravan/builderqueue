# Kickoff prompt

Paste this into Claude Code from the repo root (with these docs already in place). Start with **Opus 5.5, effort high, plan mode on**.

---

You're building **BuilderQueue**, a personal Clash of Clans upgrade queuer. Read these files fully before doing anything:

- `CLAUDE.md`: stack and rules (follow strictly)
- `docs/PRD.md`: features F1–F10 and acceptance criteria
- `docs/ARCHITECTURE.md`: services, schema, core algorithms
- `docs/DATA_FORMAT.md`: the in-game export format, with a worked example
- `docs/NOTIFICATIONS.md`: Telegram bot behaviour and message templates
- `docs/ROADMAP.md`: phases
- `tests/fixtures/sample-export.json`: a real export

What it does, in one line: paste the in-game export → see each builder / lab / pet house / Builder Base builder as a lane → queue the next upgrade per lane → get free Telegram reminders 24h before (with a loot shortfall forecast) and when the builder frees. Reminders are sleep-aware, plus helper cooldown reminders and multiple accounts.

Your task now:
1. Restate the plan for **Phase 0 and Phase 1 only** in under 25 bullet points, list any contradictions or gaps you found in the docs, and write them to `docs/OPEN_QUESTIONS.md`.
2. Wait for my OK.
3. Then do Phase 0 (scaffold), followed by Phase 1 (parser, static data sync, lane building) with vitest tests. The parser test must reproduce the finish-time table in `docs/DATA_FORMAT.md` exactly (IST display, UTC storage).
4. Find a static data source whose IDs match the export. Prove it with a test that resolves every timer ID in the fixture to a name. If any ID doesn't resolve, say which ones and stop. Don't invent names.
5. Finish with: what you built, test output, open questions, and the exact prompt I should use for Phase 2.

Constraints: keep `packages/core` pure (pass `now` in), validate input with zod, no secrets in code, small commits.

---

## Per-phase prompt template (Phases 2–7)

```
Read CLAUDE.md, docs/ROADMAP.md and docs/OPEN_QUESTIONS.md. We're on Phase <N>: <name>.
Re-read only the PRD and ARCHITECTURE sections this phase touches.
Plan first (≤15 bullets), wait for OK, then build with tests.
End with: summary, test output, anything that changed in the docs, and the prompt for Phase <N+1>.
```
