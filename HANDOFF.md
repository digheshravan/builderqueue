# Handoff: BuilderQueue

BuilderQueue v1.0.0 · December 9, 2026. Includes Phases 0–7, the portal redesign, Telegram village import, Village Stations, the two-helper row, and the redesigned Upgrade Queue. [GitHub repository](https://github.com/digheshravan/builderqueue)

## Read first

| File | For |
|---|---|
| `CLAUDE.md` | Stack and the 10 project rules. They apply to any coding agent, not only Claude |
| `docs/ROADMAP.md` | Phases. Its model column names Claude models; use the table below in Codex |
| `docs/OPEN_QUESTIONS.md` | Ambiguities and the current defensive choice for each |
| `docs/PRD.md`, `docs/ARCHITECTURE.md` | Only the sections the phase touches |
| `docs/NOTIFICATIONS.md` | Phases 4 and 5 |
| `apps/web/AGENTS.md` | Next.js 16.5 differs from older versions; read its bundled docs before web work |

## Skills and tools to use before making changes

Before changing UI or collecting an export, game data or an artifact, review the applicable skills and the existing implementation. Record the source and verification in this handoff when they change.

| Skill or tool used | When to reach for it | Source |
|---|---|---|
| Apple Design | Review the dashboard, menus, cards and forms before UI work. Check hierarchy, spacing, contrast, keyboard focus, touch targets, and reduced motion in both themes. The repository pins the skill in `.design-rules`. | [Apple Design skill](https://github.com/dickwu/apple-design-skill) |
| Taste, `design-taste-frontend` | Use its existing-site review for queue and planner layout, artwork framing, alignment, and responsive screenshots. Preserve the product’s design tokens and audit real screens with fixture data. The UI review used revision `952435f`. | [Taste skill](https://github.com/Leonxlnx/taste-skill) |
| Three.js skills | For the optional island and other 3D work, consult Fundamentals, React Three Fiber, Geometry, Lighting, Materials, Interaction, and Performance as needed. Check loader, texture and asset-pipeline guidance when adding external art. Keep the accessible DOM controls and static fallback. | [Three.js skills](https://github.com/CloudAI-X/threejs-skills) |
| Obscura | Use the browser to check public source pages and asset indexes, corroborate export-field research, and inspect local authenticated pages with a disposable test account. The dashboard audit used Obscura 0.2.8. | [Obscura](https://github.com/h4ckf0r0day/obscura) |
| Playwright and Lighthouse | Run browser checks for signed-in flows and capture actual layouts. Use Lighthouse for production accessibility and performance measurements. | [Playwright](https://github.com/microsoft/playwright), [Lighthouse](https://github.com/GoogleChrome/lighthouse) |

### UI, exports, game data and artifacts

1. **UI changes.** Start with Apple Design and Taste, then read the relevant Next.js docs bundled with the project. Check the current signed-in screen first. Validate the revised page on phone and desktop in both themes. Exercise keyboard, touch-sized controls, loading and empty states where relevant.
2. **Village exports.** Consult `docs/DATA_FORMAT.md` and `docs/OPEN_QUESTIONS.md`. Confirm new fields and time units against sanitized exports or synthetic fixtures. Compare sources in Obscura when the meaning is uncertain. Keep raw private exports, tags from new personal fixtures, and tokens out of audit artifacts and commits.
3. **Game data.** Check Supercell first. Pin the dataset revision, validate item IDs, required levels and units against the fixture, and record conflicting values or missing IDs. The current game-data and equipment sync paths are documented in `docs/DATA_FORMAT.md`. [Clash of Clans API](https://developer.clashofclans.com/) · [ClashKing Assets](https://github.com/ClashKingInc/ClashKingAssets) · [Goblins Farm game data](https://github.com/GoblinsFarm/clash-of-clans-data)
4. **Artwork and artifacts.** Verify the source, rights, game item, level and variant before using an image. Label shared portraits accurately and keep a fallback for missing art. Use a real browser to inspect the final preview and retain its source links and test notes. [Supercell Fan Kit](https://fankit.supercell.com/clashofclans) · [Supercell Fan Content Policy](https://supercell.com/en/fan-content-policy/)

## What works

| Area | Done |
|---|---|
| `packages/core` (pure) | Export parser, static game data, lanes, picker options with gate checks, lane schedule, stat cards, `isInWindow`, slot matching on re-import, sleep-aware reminder planner, formatting |
| `packages/db` | Schema with RLS, atomic import, queue functions, `loadAccountPlan`, revision-checked reminder regeneration |
| `apps/web` | Magic-link login, import, accounts, dashboard, queue picker with drag and drop, Telegram linking, settings with optional per-kind warnings, data-version footer |
| `apps/worker` | grammY private-chat linking, commands, buttons, leased delivery, dirty-lane repair and durable message edits |

Not built: fallback notifications, busy-window UI, delete-my-data.

Not verified: real Telegram delivery, a running Ubuntu service, and drag and drop on a real touchscreen. Nothing is deployed; hosted Supabase setup is OPEN_QUESTIONS #21.

## Run it

Needs Node 22+, pnpm and Docker.

```bash
pnpm install
pnpm db:start      # local Supabase
pnpm db:migrate    # apply new migrations
pnpm dev           # http://localhost:3000
pnpm test          # 227 tests across core, db, web and worker
pnpm typecheck
pnpm lint
```

- Web env is `apps/web/.env.local` (template: `.env.example`). Never commit it.
- Magic links arrive in Mailpit at http://127.0.0.1:54324.
- **DB tests skip silently when Supabase is down.** Both DB and worker integration suites need the local stack. CI runs without Supabase too (OPEN_QUESTIONS #20).
- After a schema change: new file in `supabase/migrations/`, `pnpm db:migrate`, `pnpm db:types`.
- Don't run Prettier over `supabase/`; it reformats `config.jsonc`.

## Conventions in the code

- Game logic goes in `packages/core`; pass `now` in. Database access that web and worker share goes in `packages/db` and takes a Supabase client as an argument.
- Mutations are server actions: `requireUser()`, then a zod schema (queue and settings schemas are in `apps/web/src/lib/schemas.ts`), then the database call.
- Database functions that act for a user are `security invoker`, so RLS applies. The few ownership helpers are `security definer`.
- Session or clock reads sit behind `<Suspense>`. Use `requestNow()` from `apps/web/src/lib/now.ts`.
- Client components that need formatting import `@builderqueue/core/format`; the package root pulls in the static data.
- Times are UTC in storage. The user's timezone is only for display and sleep-window math.
- Conventional commits, one per logical step.

## Phase 4 handoff

`packages/core/src/reminders.ts` plans warnings, ready messages, and pre-sleep heads-ups from confirmed jobs and helper cooldowns. The database stores actionable next-item fields or null. The worker resolves game IDs with static data and fetches the current account nickname. Phase 6 adds loot forecasts.

`packages/db/src/reminders.ts` exposes `regenerateReminders(client, {laneId | accountId | userId}, now?)` (pass one scope key). The queue and import mutations, builder-count save and profile settings save regenerate their affected lanes. A revision check rejects stale snapshots. A failed refresh after a committed mutation leaves durable dirty lanes. Saving settings retries them. The worker repairs dirty lanes before claiming deliveries. Existing accounts get dirty lanes on migration; saving settings seeds their reminders now.

Migration `20261207000400_reminders.sql` adds event identity, revision tracking, the replacement RPC, snooze counts and warning preferences. Read OPEN_QUESTIONS 28–31 for approved decisions on snooze, skip, history and DST. The Phase 5 implementation consumes these rows.

Verification used local Supabase, the full Vitest suite, typecheck and lint. The baseline was 131 tests with zero skips. Phase 4 adds 18 tests. The final run passed all 149 tests across 14 files with zero skips in 1.76 seconds. Typecheck and lint passed, and local migrations were current. The web settings and recovery messages have automated coverage of the underlying logic; manual browser and Telegram delivery checks remain outstanding.

## Phase 5 handoff

`apps/worker/src` contains long polling, message rendering, callbacks and the scheduler. Settings uses a signed-in RPC to issue one-time Telegram links. The delivery and callback migrations follow the Phase 4 migration. A queue trigger also supports cascaded Auth deletion during test-user cleanup. Use `docs/NOTIFICATIONS.md` for local startup, BotFather commands, the systemd unit and deployment smoke checks.

Phase 5 verification: local migrations current; 156 tests passed across 15 files, zero skipped, in 3.13 seconds. Typecheck and lint passed. Seven worker scenarios used real local Supabase and fake Telegram calls. Live delivery and Ubuntu service startup remain deployment checks.

The worker retries after a crash. Telegram can receive a duplicate when a send succeeds immediately before the worker loses its database acknowledgement. Button mutations validate the actual delivered message and current queue head. Edits have durable receipts. Phase 6 can extend the reminder payload and attach loot updates to the existing lane regeneration path.

## Model and effort in Codex

Your profiles in `~/.codex/` are `plan` (gpt-6.2-astra, low), `build` (gpt-6.2-sol, medium) and `chore` (gpt-6-luna, low). Raise effort per phase:

| Phase | Plan | Build | Review at the end |
|---|---|---|---|
| 4 Reminders + sleep | gpt-6.2-astra, high | gpt-6.2-sol, high | gpt-6.2-astra, medium |
| 5 Telegram worker | gpt-6.2-astra, medium | gpt-6.2-sol, medium | gpt-6.2-astra, high (service-role key) |
| 6 Loot + reconciliation | gpt-6.2-astra, high | gpt-6.2-astra, high | gpt-6.2-astra, high, fresh session |
| 7 Polish | gpt-6.2-sol, medium | gpt-6.2-sol, medium | gpt-6.2-sol, medium |
| Small fixes, copy, renames | not needed | gpt-6-luna, low | not needed |

Keep `xhigh` for a bug that survives two attempts. Don't default to `max` or `ultra`. One fresh session per phase.

These are judgment calls from the difficulty of each phase, not benchmarks on this project.

## Phase 6 handoff

The dashboard and Telegram warnings use account-wide forecasts for gold, elixir and dark elixir. Estimates use user-reported balances and rates. Re-imports commit queue starts and lane changes together and report completed, started, boosted and unplanned jobs. The warning payload uses one core schema. The one-off backfill marks existing pending warning lanes for regeneration before delivery.

Local Supabase verification passed 174 tests across 18 files with zero skipped in 3.43 seconds. Typecheck and lint passed. Telegram verification used the fake transport.

## Phase 7 handoff

The dashboard includes a helpers strip and an All accounts view. The header dashboard menu links to the combined lane list and each owned account. The combined list orders lanes by availability and links to their queues. Dashboard and import errors offer a retry. Missing queue lanes link to All accounts.

Migration `20261208000000_disconnect_telegram.sql` lets signed-in users clear their own Telegram link in Settings. The worker checks the chat link again before sending a claimed reminder. Browser-based notification fallback remains a follow-up.

Local Supabase verification passed 177 tests across 19 files with zero skips. Typecheck and lint passed. Browser smoke verification used two disposable accounts and covered helper countdowns, missing cooldowns, the header menu, the combined lane list, queue links and the missing-lane recovery page at phone width. Earlier live Telegram verification accepted one warning with a zero projected balance and a 130,000 gold shortfall.

## Telegram village import

The web and Telegram share the transactional import service. The bot accepts documents and split text, confirms new villages, and offers Details, Undo and Open site. Apply the three import migrations before running the updated worker. A real Telegram 13.3.0 macOS probe split a long paste and removed boundary whitespace. Use a document when exact transfer matters. Android verification remains open.

Local verification passed 188 tests across 22 files with zero skips. Typecheck and lint passed.

## Portal redesign Phase A

Phase A introduces Dark and Light theme tokens, component states, and the Clash profile gateway. The signed-in Next.js route forwards only owned tags to the authenticated home worker. The public profile cache is fresh for ten minutes. The owned village can use the last cached profile during an outage. Verification stores only an account-level timestamp. The user-facing verification flow is scheduled for Phase D.

Local verification passed 190 tests across 23 files with zero skips, typecheck and lint. The live localhost web-to-worker-to-Supercell request returned profile data with badge and league icon URLs. Production home-server connectivity remains unverified. See `docs/CLASH_API.md` for environment variables, deployment and key replacement.

### Start prompt for Phase B

Build Phase B of the BuilderQueue portal plan. Use the Phase A tokens and official Clash profile route. Implement the All villages dashboard with next-free ordering, large live countdowns, accessible rings, and landscape and narrow layouts. Preserve exported lane timings, ownership and queue behavior. Verify desktop and phone widths in both themes, run full checks, and stop for review before Phase C.

## Portal redesign Phase B

`/dashboard` now opens All villages. The existing `?account=all` entry point still opens it and `?account=<id>` still opens that village's queue and helpers. Cards are ranked by next available home builder. Ready villages come first and villages without home-builder lanes come last. A single paused-when-hidden clock drives timers and rings. Ring percentages measure elapsed time from the latest export to the saved finish. A missing baseline leaves the ring unfilled and an unknown helper cooldown is labeled. Work-lane rings open the existing lane picker. The profile display independently reads the authenticated Clash route and uses the saved Town Hall and verification state while loading or unavailable.

Local verification passed 198 tests across 24 files with zero skips, typecheck, lint and production build. Browser checks at 390 px and 1440 px covered both themes, official icon loading, an unavailable profile alongside its working countdown, the live ready transition, keyboard focus and links to the detail and queue. A disposable local village used for those screenshots was removed.

### Start prompt for Phase C

Build Phase C of the BuilderQueue portal plan. Load the Three.js and Apple Design skills before coding. Build and preview the original procedural floating island against fixture data. Use React Three Fiber and selective drei imports. Include builder huts, distinct lab and pet house shapes, countdown-driven rings, a local day and night sky, accessible DOM lane selection, and an original static SVG fallback. Lazy-load after first paint, cap DPR at 2, and pause rendering when the island is hidden or off-screen. Measure incremental gzipped bundle size and document device, browser and conditions for Android frame rate and 4G LCP measurements. Capture both themes at 390 px and 1440 px, run the full checks, and stop for review before Phase D.

## Portal redesign Phase C

Open `/island-preview` for the standalone fixture preview. It sends only the sample lane labels, job details and timestamps to the client. The demo advances one game hour per second and can be restarted. The preview uses the browser's local timezone and default sleep window. The component accepts a saved sleep window for the signed-in village detail. The island canvas is hidden from assistive technology. Both renderers share the keyboard-accessible DOM lane list, selection state and export-based ring progress.

The SVG renders first. React Three Fiber loads after first paint when the scene is in view and hardware support allows it. The SVG stays available for reduced motion, low memory or CPU capability, unavailable WebGL, renderer failure and context loss. The camera moves only during selection and rendering pauses off-screen or in a hidden tab. The phone emulation check confirmed a canvas DPR of 2 at a device DPR of 3.

### Phase C verification

- Full Vitest suite passed 199 tests across 25 files with zero skips. Typecheck, lint and production build passed.
- At 390 px and 1440 px, both themes fit without horizontal overflow. Verified day and night palettes, WebGL pointer selection, DOM keyboard selection and focus, shared selection in the SVG, resize from phone to desktop, and SVG recovery after forced WebGL loss. After the scene left the viewport at phone width, the WebGL draw probe recorded zero draw calls over 1.25 seconds.
- Incremental production JavaScript was 189,879 bytes gzipped at level 9 across both lazy chunks. The reduced-motion run requested neither chunk. This is below the 250 KB target.
- Chrome 158 on Apple M5 Pro measured 636, 624 and 628 ms LCP on three cold production loads at 390 px. The test used a loopback origin, disabled browser cache, 150 ms latency, 1.6 Mbit/s down, 0.75 Mbit/s up and 4× CPU slowdown. Median was 628 ms. LCP was painted text in the fixture preview. The landing and village detail need their own LCP measurements after integration.
- Mid-range Android FPS remains unverified. ADB found no attached device.

### Start prompt for Phase D

Build Phase D of the BuilderQueue portal plan and stop for review before Phase E. Mount the original island on village detail and the public landing demo. Feed village detail from saved account lanes and sleep settings, and feed the public demo only from the sample fixture. Keep DOM lane selection and the SVG fallback. Finish the lane timeline, queue picker sheet, loot forecast and helpers, the import and Telegram directions, the grouped settings and optional Clash ownership verification, and the public landing. Give each screen usable empty, loading, error and offline states. Preserve the existing queue, reconciliation and reminder paths. Verify both themes at 390 px and 1440 px, run tests, typecheck, lint and production build, and update this handoff for the Phase E audit.

## Portal redesign Phase D

The public landing mounts the sample village island and links to sign-in or the dashboard. Signed-in village detail still opens through `/dashboard?account=<id>`. It uses saved lane finishes, export timestamps and the user's sleep window. The island and timeline share lane selection. The village also has helper cooldowns, grouped availability and resource forecast counts. The existing queue and reminder service actions stay in use.

Client navigation to `/dashboard/queue?lane=<id>` from a dashboard opens a modal sheet. The direct URL loads the full picker and shares its owner-scoped server component. The sheet traps focus, closes with Escape or the close button and supports back, forward and reopening. Import has text, file and Telegram directions, a diff summary and optional verification for new villages. Settings has grouped appearance, sleep, alerts, Telegram and village controls. Settings and Accounts also offer verification through the existing authenticated Clash API route. The password field clears on submit. The front end holds the token for the request only.

Loaded screens remain readable during a connection loss. The shared offline banner and per-form states block writes, and the public demo can restart with no connection. Navigation or refresh may need a connection. The front end does not persist private data outside the normal session.

### Phase D verification

- Vitest passed 200 tests across 25 files with zero skips. Typecheck, lint, production build and `git diff --check` passed.
- Chrome verified both themes at 390 px and 1440 px for the dashboard, village detail, import, settings and landing. The disposable local account exercised pasted import, queue-sheet opening, closing and reopening, the direct route, add, reorder and remove, saved loot shortfalls, saved timezone and offline write prevention. Pending reminders were present after the mutations. The disposable account was removed.
- Browser verification checked that an invalid token is rejected and the field clears. The gateway integration tests cover successful verification with a simulated upstream. A real in-game ownership token was not used.
- Locally served production builds in Chrome at 390 px measured three cold LCP samples per route. Landing was 804, 628 and 640 ms. Signed-in village detail was 660, 648 and 640 ms. The throttle used 150 ms latency, 1.6 Mbit/s download, 0.75 Mbit/s upload, 4× CPU slowdown and disabled browser cache. LCP was the heading paint. The landing loaded 190,063 incremental gzipped bytes for 3D at gzip level 9. Real mid-range Android FPS remains unmeasured.

### Start prompt for Phase E

Run the Phase E audit with the Apple Design skill. Review the dashboard, village detail, import, settings and public landing in both themes at 390 px and 1440 px. Check keyboard and focus order, touch targets, contrast, reduced motion, the SVG fallback, and empty, loading, error and offline states. Fix the findings and run Lighthouse on the production build. Report the scores and measurements, including incremental 3D gzip size, 4G LCP and physical Android FPS if a device is available. Run the full tests, typecheck, lint and build, and update the handoff.

## Portal redesign Phase E

Audited All Villages, village detail, import, settings and the public landing at 390 px and 1440 px in light and dark. The portal now has a keyboard skip link and one main landmark, a village menu that closes on Escape and restores focus, matching visible and spoken action labels, a focusable import result, stronger field borders in light mode, and an offline explanation inside the queue sheet. On phones, Accounts is in the Dashboard menu. Desktop retains the direct Accounts link.

Clash profile rows and page loading shells reserve space, and the viewport reserves its scrollbar gutter. The public demo starts with the interactive SVG and offers 3D on demand. Signed-in villages still enhance their island automatically when supported. These changes follow the Apple Design skill references Accessibility › Vision and Mobility, Layout › Adaptability, Focus and selection › Best practices, and Loading › Best practices.

### Production Lighthouse

Lighthouse 13.7.0, Chrome 152, fresh audit tabs and a cleared browser cache. Each pair is phone / desktop. Private routes deliberately exclude crawlers, which affects their SEO scores. The authenticated runs kept the disposable sign-in scoped to the loopback origin. [Lighthouse guidance for authenticated pages](https://github.com/GoogleChrome/lighthouse/blob/main/docs/authenticated-pages.md)

| Screen | Performance | Accessibility | Best practices | SEO | Agentic browsing |
| --- | --- | --- | --- | --- | --- |
| Public landing | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 50 / 50 |
| All Villages | 100 / 100 | 100 / 100 | 100 / 100 | 66 / 66 | 100 / 100 |
| Village detail | 100 / 100 | 100 / 100 | 100 / 100 | 63 / 63 | 100 / 100 |
| Import | 95 / 100 | 100 / 100 | 100 / 100 | 63 / 63 | 100 / 100 |
| Settings | 100 / 100 | 100 / 100 | 100 / 100 | 63 / 63 | 100 / 100 |

The public landing mobile performance score rose from 84 to 100. The final Lighthouse runs reported zero layout shift on the mobile dashboard and on the village detail at both widths. The import mobile Lighthouse run reported 2.915 s simulated LCP. This is the separate Lighthouse result, alongside the controlled browser throttling samples below.

### Applied 4G and alternate-state checks

Chrome 152 on Apple M5 Pro loaded the production build over loopback at 390 px. The cache was disabled, with 150 ms network latency, 1.6 Mbit/s download, 0.75 Mbit/s upload, and 4× CPU slowdown. Three loads per screen measured:

| Screen | LCP samples | Median |
| --- | --- | --- |
| Public landing | 724, 628, 624 ms | 628 ms |
| All Villages | 628, 636, 644 ms | 636 ms |
| Village detail | 988, 668, 652 ms | 668 ms |
| Import | 900, 652, 632 ms | 652 ms |
| Settings | 784, 624, 624 ms | 624 ms |

Selecting 3D requested three extra production JavaScript chunks totaling 190,063 bytes at gzip level 9. ADB saw no attached Android device, so physical frame rate remains unverified. Measured text contrast was at least 5.60:1 for the sampled body, muted and ready-state pairs across both themes. The audited input borders measured 3.76:1 in light mode and 4.90:1 in dark mode.

The browser verified the first Tab stop and skip-link focus, keyboard menu dismissal, queue-sheet focus return, and no horizontal overflow across the 20 viewport and theme combinations. It exercised the empty dashboard, unavailable village, invalid import, reduced-motion SVG, offline queue actions, and offline demo restart. The streamed dashboard, village, import and settings responses included their loading skeletons before the loaded content.

Full verification passed 200 Vitest tests across 25 files with zero skips. Typecheck, lint, production build, local migration check and `git diff --check` passed. The local audit bundle contains the 20 screen captures, three alternate-state captures and ten Lighthouse reports in HTML and JSON. Phase E closes the portal redesign.

## Village header and upgrade queue refresh

The signed-in dashboard uses the saved export’s Hall levels for the Home Village and Builder Base switch. Hall artwork comes from the Clash of Clans Fan Kit, including `TH19_Ingame_3Points_001`. The header has a fallback if an image fails to load. The selected base controls the builder lanes shown. Plan upgrade opens the existing picker for the builder whose queue can start the new item soonest, with a separate picker link on each eligible lane. Queue writes and reminder planning still use the existing server actions.

## Upgrade picker and queue loot

The picker filters by resource and building type and sorts by cost or duration in either direction. Planning an upgrade returns to its expanded queue card. Each card compares the upgrade cost with the current saved balance and can update that currency alone. The migration leaves unentered Home Village balances unset and preserves existing values. The full loot and farming-rate form remains available. Telegram warnings still use the saved forecast.

Applied the partial-balance migration locally. All 200 tests passed without skips, along with typecheck and lint. The authenticated browser check covered combined filters, both cost sort directions, and opening the linked queue card.

Brave verified Town Hall 19, Builder Hall 10, seven home builders, two Builder Base builders, and the Plan upgrade sheet. The full local Supabase suite passed 200 tests with zero skipped. Typecheck, lint, and the Webpack production build passed. Turbopack could not bind its CSS worker in this environment. The public GitHub repository has no deployment attached.

## Village Stations

The selected village dashboard uses station cards with the saved lane assignments. The ongoing card shows the target-level building render. The next card compares both queued levels and shows the upgrade cost, current balance, shortfall and the existing balance editor. The timeline and queue controls are still below the station panel. The dashboard uses the export for installed levels and waits for a fresh export before updating them. Physical hut assignments for mixed-level copies are ambiguous, and the extra job flag does not establish Goblin Builder identity. Both cases keep their saved jobs in the queue.

Artwork comes from the Supercell Fan Kit or the level-indexed ClashKing Assets catalog. Hero portraits are identified as portraits, with the exported or queued level shown separately. The app links to source artwork with a visual fallback. Transparent margins are handled in the viewport. Credit appears in the site footer.

Local Supabase verification passed 213 tests across 26 files, with zero skips, plus typecheck and lint. Signed-in Chrome checks at 390 px and 1440 px in light and dark verified the Hero Hall 12 to 13 and Air Defense 16 to 17 renders, keyboard selection, the plan sheet, and a balance update.

## Blacksmith equipment priorities

Select Blacksmith in Village Stations to see the account's Shiny, Glowy and Starry Ore balances and available storage caps. Add or edit a target for owned equipment, then reorder priorities by dragging or using the move buttons. Priority #1 shows the remaining ores. Goals that exceed storage show a next-level milestone. Re-import after upgrading in game to update equipment levels and retire reached goals from the active list. Ore balances are manually recorded. The migration adds account-owned, revision-checked storage independent of timed lanes and reminders.

Laboratory research, pets, and equipment now use item artwork indexed by game ID. These are shared portraits where a unique level render is unavailable. The pinned equipment cost catalog covers 43 matched IDs. Export IDs `90000062` and `90000063` still lack verified mappings, so they remain unavailable for planning.

Local verification passed 220 tests across 28 files with zero skips, plus typecheck, lint and a webpack production build. The local migration has been applied. Chrome checks at 390 px dark and 1440 px light covered artwork loading, the eligible equipment picker, ore edits, target edits, reorder buttons, pointer drag-and-drop, and refreshing the page with the saved priorities.

## v1 Helpers and Upgrade Queue

Helpers shows Builder’s Apprentice and Lab Assistant, with portraits, export levels, cooldowns, and a shift timer when the export supplies one. An assignment opens the matching Village Station when the saved lane is identifiable. The Alchemist is omitted from this dashboard section.

The main queue groups Builders and Specialist buildings. Each lane supports three reorderable priorities with artwork and local start and finish dates. Current work and each priority use distinct colors, and reordering updates the dates and timeline together. The sleep flag is shown on ongoing work. An idle Builder 7 appears only when the export confirms a seventh hut. A seventh lane holding a running job or a queue always appears, because reminders are planned for it. The ambiguous extra-job flag does not count as confirmation. Saved lane data remains available to reconciliation.

The dashboard no longer shows Next Available Lanes or the account-wide loot and farming rates dropdown. Individual upgrade cards retain their loot and balance controls. Blacksmith has a separate limit of five active equipment priorities.

v1 verification passed 227 tests across 30 files with zero skips, typecheck, lint and the webpack production build. Browser checks covered helper jumps, specialist queues, three-priority drag reordering, matching dates and responsive layout.

## Audit 2026-12-09

A full v1 audit found no security or privacy problems. The checks covered:

- RLS on every table.
- `search_path` on every security definer function.
- Ownership checks in user-callable RPCs.
- The Clash gateway's secret, body and loopback limits.
- Secrets and private tags in the public repo and its history.

Two findings are fixed:

- `dashboard/queue-groups.ts` now shows a seventh builder lane that holds a running job or a queue. Before, it hid one that still had Telegram reminders. A regression test covers it.
- The full-page queue picker reserves page height while loading. Lighthouse mobile layout shift went from 0.194 to 0.
- Village Stations now names builders "Builder N" like the queue and Telegram, with the hut ("Builder’s Hut" or "B.O.B.’s Hut") and its level underneath.
- The Town Hall image loads eagerly, a single-job plan bar is hidden, the tag is no longer shown twice, and the landing hero's features fill its empty right column.

After the fixes, 230 tests, typecheck, lint and the default Turbopack production build pass. One informational finding stays open: artwork is hotlinked from Supercell's Fan Kit CDN, and self-hosting it is a rights decision. Details are in `docs/AUDIT-2026-12-09.md`.
