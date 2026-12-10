# Roadmap: phases, models and effort

Each phase ends with passing tests, a short summary, and a stop for review. Start a fresh session for each phase so context stays small. Use plan mode first on the high-effort phases.

| # | Phase | Delivers | Model | Effort | Why |
|---|---|---|---|---|---|
| 0 | Review docs + scaffold | Monorepo, tooling, CI (typecheck, lint, test), `.env.example`, `OPEN_QUESTIONS.md` | Sonnet 5.5 | medium | Standard setup |
| 1 | Parser + static data | `parse.ts`, `data:sync`, `staticData.ts`, `lanes.ts`; fixture tests match the table in DATA_FORMAT.md | Opus 5.5 | high | Correctness of everything else depends on it, and the data mapping takes judgment |
| 2 | DB + auth + import | Migrations, RLS, magic-link login, import page, accounts list | Sonnet 5.5 | medium | Well-trodden Supabase work |
| 3 | Dashboard + queue picker | Lanes timeline, stat cards, queue picker with drag and drop, settings page, mobile layout | Sonnet 5.5 | medium | UI work. Raise to high if the timeline gets fiddly |
| 4 | Reminders + sleep logic | `sleep.ts`, `reminders.ts`, regeneration hooks; table-driven tests incl. midnight-crossing windows | Opus 5.5 | high | Time-zone and edge-case heavy |
| 5 | Telegram worker | grammY bot, linking, commands, buttons, scheduler loop, systemd unit for the home server | Sonnet 5.5 | medium | Clear API, clear spec |
| 6 | Loot forecast + reconciliation | `forecast.ts`, `reconcile.ts`, diff UI, `/loot` command | Opus 5.5 | high | Matching duplicates and boosts is the trickiest logic in the project |
| 7 | Polish | Helpers strip, all-accounts view, web push or ntfy fallback, empty states, error pages | Sonnet 5.5 | medium | Breadth, low risk |
| — | Small fixes, copy, styling tweaks, renames | — | Haiku 5.5 | low | Cheap and fast |

Notes:
- Use **Fable 5.2** only if Opus gets stuck on reconciliation after two attempts. It's overkill for the rest.
- Reserve `xhigh` for a stubborn bug, not as a default.
- Rough budget: the 3 Opus phases are about 60% of the token cost. Everything else is cheap.

## Definition of done (v1)
- Import the fixture → 7 lanes with correct finish times.
- Queue an item → warn and free reminders arrive on Telegram at the right (sleep-shifted) times.
- Press ✅ Started → the lane moves forward and the next reminders are planned.
- Paste a newer export → the diff is correct and no queued item is lost.
- Two accounts work side by side.

## Builder Base

Research, Clash Ninja oracle and build plan: [BUILDER_BASE.md](BUILDER_BASE.md).
