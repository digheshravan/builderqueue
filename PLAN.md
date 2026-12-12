# Phase B — Code correctness

Goal: bound import memory, correct capped loot estimates, and show only active event builders and trusted profile art.
- [x] Bound per-entry and total expansion in core parse and test both limits.
- [x] Carry capped resource balances through forecast events and refresh outstanding saved forecasts.
- [x] Fix dashboard and core event-lane expiry and the web CSP. Preserve existing queued work.
- [x] Run the website-only Telegram import regression and full release checks. Stop before push.

Risks include stale fixture times, overflow between spends and live expiry. Telegram imports were retired in decision 40. Catalog changes and manual price overrides belong to Phase C.

# Phase A — Release reliability

Goal: every proposed release must pass the full database suite and production build.
- [x] Make the Phase 6 warning test use one timeline without weakening assertions.
- [x] Share strict checks between CI and data sync, including local migrations, lint, typecheck, zero skips and the web build.
- [x] Verify locally and document GitHub configuration and the required check on automated PRs.
- [ ] After owner approval, publish and verify the workflows and protect main.

Risks include stale fixture dates, missing Docker, and automated PRs without a check on their head commit.

# Phase 4 — Reminders and sleep logic

Approval baseline on 7 December 2026. Local Supabase started, migrations were current, 131 tests passed across 12 files with zero skipped, and typecheck and lint passed. Vitest emitted its existing Vite config-loader advisory.

- [x] Extend `packages/core/src/sleep.ts` to resolve the containing local sleep interval to UTC instants. Preserve `isInWindow`, half-open boundaries, equal endpoints as disabled, and database `HH:MM:SS` inputs. Use local calendar dates across midnight. For DST gaps use the first valid instant at or after a missing boundary. For folds preserve the existing wall-clock membership test and use the earliest matching start and latest matching end for shifting.
- [x] Add `packages/core/src/reminders.ts` and export the planner from `index.ts`. Pass in `now`. Use `scheduleLane()` for the current job and next queued item. Plan builder warnings and free alerts, free alerts for lab, pet and Builder Base, and ready alerts for helpers with a known cooldown. Forecast queue segments only become real reminder events once started. Implement optional lab, pet and Builder Base warn settings with default off in the profile migration, settings schema and form.
- [x] Store original due times separately from delivery times. Shift sleeping free/helper alerts to wake plus buffer and add a heads-up 15 minutes before bed. Move sleeping warnings to 30 minutes before bed. Clamp a late warning to now only while the finish is future, omit missed heads-ups, and preserve outstanding free/helper deliveries through regeneration if the same job finished while asleep. Include the queue-empty fallback and allow optional Phase 6 loot fields in the payload.
- [x] **Gap 1 — Snooze.** Use `snoozed` for an explicitly deferred delivery and move `send_at` forward one hour. In Phase 5 the worker will claim due rows in either `pending` or `snoozed` status and mark successful deliveries `sent`.
- [x] **Gap 2 — Snooze cap.** Add a constrained `snooze_count` defaulting to zero with range 0–3. Specify an atomic, conditional increment for the Phase 5 button so retries of the same callback cannot consume a second snooze.
- [x] **Gap 3 — Regeneration.** Give each occurrence a stable identity based on lane, current job or helper cooldown, real finish instant and reminder type. Keep next-item and delivery-time changes out of that identity. Preserve sent history and an applicable snooze’s count and deadline, refresh its payload, cancel obsolete snoozes, and remove stale pending rows even when a deleted queue item has cleared the foreign key. Protect occurrence uniqueness in Postgres.
- [x] **Gap 4 — Skip.** Specify a Phase 5 transaction that moves the selected queued item to the tail, keeps it `queued`, and regenerates the lane. A one-item queue keeps its position. Reserve `started` for confirmed starts and leave `skipped` unused for this button.
- [x] Implement shared regeneration in `packages/db/src` with a new migration and generated types. Load helper lanes explicitly. Replace pending rows atomically through an RLS-respecting security-invoker RPC. Check the planning inputs under lock and retry on change so an older request cannot overwrite a newer plan. Make incomplete regeneration after a committed mutation recoverable without replaying that mutation.
- [x] Wire all four dashboard actions, `saveBuilderCount`, `saveSettings` across all owned accounts, and `importAction` after a successful import. Capture the lane before queue deletion. Read the bundled Next.js server-action guidance before web edits. Keep generation independent of chat linking and quiet mode.
- [x] Add fixture-backed table tests under `packages/core/test` for Asia/Kolkata and both DST transitions in America/New_York, midnight crossing, exact boundaries, late generation, helper cooldowns and lane defaults. Add local DB integration tests for repeat and concurrent regeneration, deleted queue references, delivery history, snoozes, ownership, and the mutation paths.
- [x] Re-run migrations, tests with zero skips, typecheck and lint. Update the affected sections of `docs/ARCHITECTURE.md`, `docs/NOTIFICATIONS.md`, `docs/OPEN_QUESTIONS.md` and `HANDOFF.md` with decisions, verification, remaining risks and a ready-to-use Phase 5 prompt. Stop for review before Telegram implementation.

Verified on 7 December 2026 against local Supabase. No migrations outstanding. Vitest passed 149 tests across 14 files with zero skipped in 1.76 seconds. Typecheck and lint passed.

# Phase 5 — Telegram worker (complete)

Goal: deliver linked users' Phase 4 reminders and let them act on the current queue from a private Telegram chat. Baseline: local migrations current, 149 tests passed with zero skipped in 1.91s, typecheck and lint passed.

- [x] Add a Phase 5 migration and regenerate DB types. Allow signed-in Settings users to issue a random, expiring link token for their own profile. Store a digest and invalidate previous tokens. Consume once under lock, bind one private chat to one profile, and reject conflicting bindings. Add Connect Telegram to the web settings action and form.
- [x] In packages/db and the migration, implement service-role-only delivery claims, conditional acknowledgement and retry with bounded backoff. Repair dirty lanes first. Select at most 100 due pending or snoozed rows from clean lanes with linked, unmuted owners. Order by send time. Use expiring leases, lock skipping and claim tokens. Coordinate with Phase 4 replacement so an in-flight reminder retains identity until the send outcome is recorded. Recheck eligibility before sending. A crash after Telegram accepts a send but before acknowledgement can duplicate a message; document this delivery guarantee.
- [x] Implement callback transactions bound to the private chat, delivered message, lane occurrence and current queue head. Deduplicate Telegram callback IDs. Started sets the job and finish from the verified queue item and duration. Skip moves the head to the tail. Snooze moves the delivery one hour from the press and enforces the three-press cap. Regenerate the affected lane, acknowledge callbacks, and edit the original message using the committed result. Make repeated edits safe after a failed Telegram request.
- [x] In apps/worker add grammY long polling, startup configuration, graceful shutdown and a non-overlapping 60-second scheduling loop. Render all four reminder types with account-aware names, local times, empty-queue links and applicable buttons. Use a configured site URL and real dashboard routes. Implement /start, /accounts, /list, /next, /quiet and /help. Keep /loot in Phase 6.
- [x] Add worker and local Supabase tests for one-time linking, ownership, multi-account commands, dirty-lane repair, lease expiry, concurrent claims and regeneration during delivery. Exercise the real handlers through a fake Telegram transport, including stale and repeated buttons, snooze limits, quiet and unlinked profiles, transport failures and restart recovery.
- [x] Add a systemd unit and setup instructions, worker package dependencies and example environment entries. Keep tokens and the service-role key server-side. Verify migrations, zero-skip tests, typecheck and lint. Update ARCHITECTURE, NOTIFICATIONS and HANDOFF with deployment steps, actual test output, and the Phase 6 prompt.

Final Phase 5 verification on 7 December 2026: local migrations current, 156 tests passed across 15 files with zero skips in 3.13 seconds, typecheck and lint passed. Worker integration tests used fake Telegram transport. Live bot delivery and Ubuntu service startup remain deployment checks.

# Phase 6 — Loot forecast and re-import reconciliation (complete)

Baseline: local Supabase started, migrations current, 156 tests passed across 15 files with zero skips in 3.13 seconds, typecheck and lint passed.

- [x] Add a pure per-account forecast in `packages/core/src/forecast.ts`. Merge `scheduleLane()` segments across lanes. For simultaneous starts, allocate by stable lane kind, slot and queue position. Project gold, elixir and dark elixir from the last reported balances and daily rates, subtract earlier planned spending in that resource, and expose projected balance, shortfall, total daily rate needed and green/amber/red status. Handle a start due now without division by zero. Leave unsupported currencies and unreported balances explicitly unknown. A known storage cap limits projected holdings and flags an upgrade whose cost exceeds it.
- [x] Use the existing RLS-protected loot table and shared validated DB writes. Add balance, daily-rate and optional capacity inputs to the selected account’s dashboard, with the last update time. Amounts are user-reported snapshots. Show estimates per queued item and distinguish an explicit zero from missing input.
- [x] Extend the worker with `/loot 14.2M 9.1M 210k` for a single-account chat and `/loot #TAG 14.2M 9.1M 210k` when choosing an account. With multiple accounts and no tag, reply with owned tags and preserve all balances. Validate the entire command before writing. Telegram updates only the three balances and their timestamp, preserving rates and caps.
- [x] Use the same forecast on the dashboard and in warn payloads. A loot change, queue mutation, confirmed start or import can change another lane’s forecast. Invalidate affected account-wide plans durably and reuse revision-checked regeneration, preserving delivery history, leases and snoozes.
- [x] Extend `packages/core/src/reconcile.ts` with a fixture-tested diff. Match continuing jobs first by kind, item and from-level, closest finish, with deterministic tie breaks. Count an earlier finish as boosted. Pair remaining jobs with eligible queue heads one-to-one, including previously idle lanes. When identical heads qualify, use stable lane order, flag the ambiguity and preserve the other heads. Place remaining unplanned jobs in free slots. Return completed, started, boosted and unplanned changes with lane and item details.
- [x] Update the import path in `packages/db` and a new migration. Validate ownership, export timestamp and the planning snapshot under lock. Commit lane changes, confirmed starts, account export and invalidation atomically. Retry a stale snapshot against current data. Treat an identical replay as a no-op, reject older exports, and ask for a newer export if different data has the same timestamp. Preserve queue IDs, remaining order and manually confirmed starts when an export predates the confirmation.
- [x] Show the committed diff in the web import result. First imports retain the existing account summary. Add table-driven core tests, local Supabase tests for concurrent import/queue changes, duplicate buildings, boosts, stale exports, retries and ownership, plus fake-Telegram tests for account selection, malformed amounts and refreshed warnings.
- [x] Verify migrations, zero-skip tests, typecheck and lint. Update ARCHITECTURE, NOTIFICATIONS, OPEN_QUESTIONS and HANDOFF with actual results, limits of the forecast and the Phase 7 prompt.

Final Phase 6 verification passed 174 tests across 18 files with zero skips, typecheck and lint. Local Supabase applied the one-off warning backfill.

## Phase 7 — Dashboard and notification polish

Baseline verified before planning. Local Supabase migrations are current. All 175 tests passed with zero skips. Typecheck and lint passed. The live Telegram smoke test delivered one warning with a forecast of zero gold and a 130,000 gold shortfall.

- [x] Add a dashboard helpers strip with ready times and countdowns from imported cooldowns. Show unavailable cooldowns without guessing. Touch the dashboard and its existing time display helpers.
- [x] Move account switching into the signed-in header and add an All accounts view. Merge upcoming lane availability by finish time, showing account nicknames and links to the relevant queues. Keep the account-specific dashboard as the destination for edits. Touch authenticated navigation, dashboard routes and ownership-filtered DB reads.
- [x] Improve empty, loading and recoverable error states for dashboard, queues and imports. Give the user a next action for each case and check the layout at phone widths.
- [x] Add authorized Telegram disconnect in Settings and confirm that unlinking stops delivery. Keep web push and ntfy as optional follow-ups. This proposal keeps the polish release focused on the Telegram path tested live.
- [x] Verify helper states, chronological account merging, cross-account isolation, empty and failed loads, and Telegram disconnect with targeted tests. Run the zero-skip suite, typecheck and lint. Update HANDOFF.md with actual results.

Review risks include accidentally exposing other users' accounts in merged reads and sending a notification after Telegram disconnect. Use authenticated ownership-scoped queries and test disconnect alongside the delivery context check.

Phase 7 verification passed 177 tests with zero skipped, typecheck and lint. A narrow-screen browser smoke check covered the helper strip, combined account list, queue navigation and missing-lane recovery.

## Telegram village export import


- [x] Verify long-paste behavior with a synthetic export in a real Telegram client before implementing text reassembly. Compare the received Bot API text with the original bytes, including whitespace and Unicode near the boundaries. Record client, platform, version and findings in OPEN_QUESTIONS.md. Use macOS for the completed live probe. Keep the separate Android check open. If the client refuses the paste or drops information, describe the observed limit and offer document upload for that case.
- [x] Consolidate the web action and Telegram handler around one server-side import service in packages/db, with the authenticated user ID, raw text and source as inputs. Preserve web summary fields and return account, diff, nextFree and snapshotId for success. Verify the signed-in web user or current linked chat and scope every lookup and write to that owner. Keep the 1 MB and shared Zod checks at the service boundary. Return safe errors and avoid logging raw input, file URLs or tokens.
- [x] Compute reconciliation and the complete post-import reminder plan with the existing core logic. Replace the current commit-then-refresh flow with one database transaction that verifies the planning inputs under lock and saves the export, queue and lane changes, snapshot and regenerated reminders. Retry stale plans. Preserve valid snoozes and sent history. Cancel obsolete pending warnings and free reminders, and coordinate with the worker so a lease cannot deliver a superseded occurrence after the import commits. Document the limit for an external send already in flight.
- [x] Add private linked-chat document intake for .txt and .json. Check Telegram's declared size and enforce the byte limit while streaming from the Bot API. Handle failed downloads, invalid UTF-8 and invalid exports with short replies.
- [x] Add one 20-second buffer per linked chat. Index and deduplicate chunks by message ID, check size in UTF-8 bytes and parse after each append. Preserve raw chunk text and concatenate exactly. Recognized bot commands go through the command handler without joining or resetting the buffer. Plain text that cannot be identified as unrelated is subject to JSON validation and timeout. Discard an incomplete buffer after inactivity and give the exact fallback copy plus Android instructions for saving and attaching a .txt file.
- [x] Enforce a durable rolling limit of ten complete import attempts per linked chat per hour, deduplicated by Telegram update or import-action ID. Prompt for unknown tags and use an expiring, one-use confirmation tied to the linked owner, chat and prompt message. Add account resumes the same validated import. Cancel removes the staged export. Older exports show the saved date in the user's timezone. On Telegram, equal timestamps report “Already up to date.” Keep the existing web response for different data with an equal timestamp so its current contract and tests continue to pass.
- [x] Reply with nickname, nonzero diff counts, unplanned-upgrade count when relevant and next free home builder in local time. Use static names and carry actual levels through the reconciliation diff for Details. Keep the message editable within Telegram's length limit. Bind Details and Undo callbacks to the owner, chat and message, and link Open site to the account dashboard.
- [x] Snapshot prior account import metadata, lanes, queue items and pending reminders with IDs and timestamps. Undo applies atomically within ten minutes. Support undoing a confirmed new account by rolling back its creation. Reject Undo after a later account or reminder change that would overwrite subsequent work or resend a delivered reminder. Protect snapshots with RLS, purge them on expiry, and retry Telegram keyboard edits that remove expired Undo buttons.
- [x] Test ordered and out-of-order 4,096-character fixture chunks, missing chunks, unrelated command interleaving, size bounds, document upload, linked-chat ownership, time comparisons, confirmation, rate limits, replay, stale alerts and exact Undo. Keep the existing web import tests in the suite. Run Vitest with zero skips, typecheck and lint. Update architecture and notifications docs and report design notes, changed files, full test output and a four-step phone smoke test.

Verified with 188 tests across 22 files and zero skips, plus typecheck and lint. The macOS probe measured real message boundaries. Android verification remains open.

## BuilderQueue portal redesign — Phases A–E complete

1. Give BuilderQueue a calm, original visual identity inspired by the clarity of Weather and Fitness. Lead with one decision on each screen and keep dense information in aligned rows or expandable panels.
2. **A · Design system.** Keep Geist and define explicit roles for large tabular countdowns, text, labels and metadata. Use dark graphite surfaces, a complete light palette, and one teal accent for ready states and primary actions. Confine green, amber and red to loot forecast semantics and pair every state with a text label.
3. **A · Responsive foundations.** Design first at 390 px and verify at 1440 px. Keep primary phone actions thumb-reachable with 44 px targets. Set shared spacing, radii, focus and motion tokens. Apply the theme before first paint and persist the user's choice. Provide theme-aware skeleton, empty, error and offline components for all five screens.
4. **A · Clash API gateway.** Route authenticated requests through `/api/coc/players/[tag]`. Normalize and validate the tag, then percent-encode it exactly once for Supercell. Use the whitelisted home worker through a small, authenticated HTTPS internal endpoint with a fixed upstream host and bounded requests. The worker holds `COC_API_TOKEN`. Production web needs only the internal endpoint URL and server-side credential. Document secure connectivity and IP re-keying for local and home-server deployments.
5. **A · Profile cache and failure states.** Cache only the approved display fields in Postgres for 10 minutes and coalesce refreshes for the same tag. Use Zod to map name, Town Hall, experience, trophies, clan name/tag/badge, league icon and hero levels, including optional or differently shaped league fields. Preserve Supercell's returned icon URLs. On failure show “Clash API unavailable” and a timestamped cached profile when present. Imported timers and queue remain available without Supercell.
6. **A/D · Ownership verification.** Add the protected server-side verification path alongside the gateway. Send the in-game token in the request body to Supercell's `players/{tag}/verifytoken` from the worker. Authorize the owning user and rate-limit attempts. Persist only successful verification for that account and tag. In D, expose the optional step when adding a village and in account settings. Keep the in-game token out of logs, storage and cache.
7. **A · API tests.** Cover authorization, tag encoding, upstream mapping, cache hit/miss/expiry and concurrent refresh, timeouts, unauthorized worker calls, key and in-game token redaction, and the unavailable state with and without cached data. Keep the public demo independent of the gateway.
8. **B · All villages.** Show one card per account with its public profile, large live countdown, and a mini ring for each lane. Sort ready and soonest first with a stable tie break. Use existing export schedules and live text equivalents. Derive progress only where the timing baseline is known. Label progress since import when that is the only available baseline, and use a neutral ring when progress is unknown.
9. **B/C · Motion.** Share one timer clock for the view. Use motion for progress, lane changes and focus transitions, with immediate state changes under reduced motion. Avoid live-region announcements on each tick. Use the existing queue and reconciliation paths for confirmed starts and reordering.
10. **C · Original island module.** Build a procedural floating island from simple geometry, with distinct original builder huts, lab and pet house, lane rings and a ready accent. Use local time and the existing sleep window for sky states. Use React Three Fiber and selective drei imports. Preview it in a test fixture during C, then mount it on detail and landing in D.
11. **C · Interaction and fallbacks.** Clicking a hut and selecting its matching DOM lane use the same selection. Keep the decorative canvas aria-hidden. Provide equivalent keyboard-operable DOM controls and focus indicators. Animate the camera on selection only. Use the static original SVG for reduced motion, WebGL failure and low-end devices, with the same DOM controls.
12. **C/E · Performance budgets.** Paint the reserved-size static preview first, lazy-load 3D, cap DPR at 2, render on demand, and pause off-screen or in a hidden tab. Measure all incremental gzipped 3D chunks against 250 KB, frame time on a mid-range Android phone against 60 fps, and production-build LCP with documented 4G throttling against 2.5 seconds. Record hardware, browser and conditions. Identify any target missed or hardware measurement still unavailable.
13. **D · Complete the screens below.** Move village editing into detail, with a focus-managed queue picker sheet and a direct route fallback. Keep import/reconciliation, loot, reminders and helper behavior. Build the public landing with original art, fixture-only live demo, three useful feature panels and a Connect action. Use Fan Kit assets only where permitted and retain the unofficial Supercell footer.
14. **D/E · Resilience and accessibility.** Give each screen usable empty, skeleton, error and offline behavior. Distinguish an offline connection from a Clash API outage. Keep the public fixture demo readable offline once loaded. Preserve loaded private data in memory for the current session, label stale data and block writes until reconnected. Avoid persistent caching of private pages or tokens. Verify WCAG AA contrast, keyboard and focus order, 44 px controls, timer text, textual loot status, reduced motion and the static scene path.
15. **E · Audit and handoffs.** Review all five screens with Apple Design at 390 px and 1440 px in both themes, fix findings, and report Lighthouse and measured performance. At the end of each phase, deliver desktop and phone screenshots in both themes, files changed, tests/typecheck/lint results, measurements where relevant, and the next-phase prompt. Stop for review before starting the next phase.

### Screen list

| Screen | Primary content and action | Phase |
| --- | --- | --- |
| Dashboard · All villages | Profile and verification, next builder countdown, lane rings, open village | B |
| Village detail | Island or static SVG, lane timeline, accessible queue picker sheet, loot forecast and helpers | C island module, D screen |
| Import | Paste/export file and Telegram instructions, result diff, optional account verification | D |
| Settings | Sleep and warnings, Telegram, accounts, appearance, conflict and reconnect feedback | A appearance foundations, D screen |
| Public landing | Original hero, three feature panels, fixture demo with live timers, Connect | C island module, D screen |

Planning verification: the local-only token check against the official player endpoint returned HTTP 200 for the sample player and confirmed profile, Town Hall, clan badge, league icon and hero fields. Verify the production home worker separately in Phase A.

Phase A verification: 190 tests passed with zero skips, typecheck and lint passed, and the live local signed-in route returned the sample player profile and official image URLs. The home-server deployment remains unverified.

### Phase B build checklist

- [x] Load one compact summary per owned account using `packages/db/src/availability.ts`. Preserve visible lane and queue rules. Order cards by home builder availability with a stable tie break. Use the stored export as the progress baseline and keep missing progress explicit.
- [x] Update `apps/web/src/app/dashboard` and the site navigation. Each card shows profile metadata from the Phase A route, local-time countdown and accessible lane rings. Keep the account and queue links intact and handle unavailable Clash profile data independently of timers.
- [x] Verify the populated view at 390 px and 1440 px in each theme, including keyboard access and the live ready transition. Run full tests, typecheck, lint and production build, and update `HANDOFF.md` for Phase C review.


Phase B verification passed 198 tests across 24 files with zero skips, typecheck, lint and production build. Verified both themes at 390 px and 1440 px, the live ready transition, keyboard access to queue and detail, and official icon loading. The ready label contrast measured 5.60:1 in light and 7.40:1 in dark. Screen captures use a disposable local village to demonstrate the ready and Clash API unavailable states.

### Phase C build checklist

- [x] Add a fixture-only island preview and derive lane positions and timer text from the sample export. Keep the accessible lane controls shared between the procedural SVG and 3D scene.
- [x] Build original Three.js geometry in a lazy React Three Fiber chunk. Match the static composition, animate the camera only on selection, share selection with the DOM, and render on demand. Detect reduced motion, low-capability devices and WebGL failure before activating the canvas.
- [x] Verify both themes at 390 px and 1440 px. Measure incremental gzip bytes and run a throttled production LCP check. Measure on a mid-range Android device if one is available. Run the full checks and update the handoff.


Phase C measured 189,879 gzipped bytes of incremental 3D JavaScript and a median 628 ms LCP over three cold, throttled phone-width runs. Desktop browser checks verified both renderers, pointer and keyboard selection, resize, context-loss recovery, reduced motion, off-screen rendering and the DPR cap. Physical Android frame rate remains unmeasured because no device was attached.

### Phase D build checklist

- [x] Reuse the island for the public fixture and signed-in village detail. Use saved finish times and sleep settings for private villages, keep the fixture clock public-only, and synchronize selection with the lane timeline. Keep the existing queue, forecasts and helpers using their current data paths.
- [x] Share the owned queue picker across a focus-managed sheet and the direct route. Preserve queue actions, history, validation and reminder regeneration.
- [x] Finish the import and settings screens, including Telegram instructions and optional Clash verification after adding a village and from settings. Keep in-game tokens transient and use the existing owner-scoped route.
- [x] Provide loading, empty, error and offline states with private page data held in memory. Verify all screens at 390 px and 1440 px in both themes. Run the full checks and update the Phase E handoff.


Phase D verification passed 200 tests across 25 files with zero skips, typecheck, lint and production build. Browser checks covered all five screens at 390 px and 1440 px in both themes, including the queue sheet and direct route. A disposable local village exercised import, queue changes, saved loot and reminder regeneration. The public landing and signed-in village measured median 640 ms and 648 ms LCP, respectively, on simulated 4G at 390 px.

### Phase E build checklist

- [x] Review the five production screens and their alternate states at 390 px and 1440 px in both themes. Use Apple Design guidance and Lighthouse evidence to identify accessibility and layout fixes.
- [x] Apply and verify targeted fixes for keyboard navigation, labels and announcements, touch controls, contrast, responsive layout, and error or offline recovery where needed.
- [x] Capture the final screenshots, run production Lighthouse and 4G measurements, check the 3D gzip budget and Android availability, run the full checks, and record findings in HANDOFF.md.


Phase E verified all 20 screen, viewport and theme combinations. Production Lighthouse accessibility and best-practices scores were 100 on every screen at both widths. The public landing and village detail measured 628 ms and 668 ms median LCP under applied 4G throttling. The production 3D enhancement weighs 190,063 bytes gzipped. Full verification passed 200 tests with zero skips, plus typecheck, lint and production build. Physical Android FPS remains unmeasured.

## Approved dashboard refresh — village header and upgrade queue

Goal: move the approved first two village sections into the authenticated dashboard.

- [x] Verify the exact Supercell Fan Kit renders. Record publisher-hosted image IDs in `apps/web/src/app/dashboard/hall-art.ts` and show a fallback for levels without reviewed art or failed loads.
- [x] Update `apps/web/src/app/dashboard/page.tsx` and add a village-header component. Keep the account name, tag, verification and export timestamp visible. Switch Home Village and Builder Base with a deep-linkable URL and use saved export levels.
- [x] Keep every visible builder lane and its existing queue controls. Add a section-level Plan upgrade button to the earliest non-full builder queue, using the existing sheet and direct-page fallback. Keep all existing mutations and reminder behavior.
- [x] Verify tests, typecheck, lint and the authenticated dashboard in Brave. Check the available deployment target before publishing. The public repository has no deployments.

Risks: the Fan Kit publishes multiple variants per level and a missing render must not display the wrong level. The site and data service are separate deployments. Unrelated changes in the existing checkout must be kept out of a scoped release.

## Builder Base builder count correction

Goal: derive the actual Builder Base capacity for each village, including the May 2026 B.O.T.O. unlock. The open local village has a completed B.O.T.O.'s Shack in its saved export and only two saved Builder Base lanes.

- [ ] In `packages/core/src/lanes.ts`, derive capacity from Builder Hall and installed buildings in the parsed export. Count the Master Builder, O.T.T.O. once unlocked at Builder Hall 6, and B.O.T.O. when the export records a completed B.O.T.O.'s Shack (ID 1000047). Keep the number of running jobs as the floor. Cover one, two, and three builders, a shack under construction, and old exports in the core tests.
- [ ] Apply the same count to fresh imports, re-imports and import summaries. Add an idempotent migration to create missing Builder Base lanes from existing saved exports. Preserve existing lane IDs, jobs, queue positions, and reminders. Review how historical spare lanes are shown and how import undo interacts with the backfill before changing persisted state.
- [ ] Run migrations, the full tests with local Supabase, typecheck, and lint. In Brave, verify that the current village shows three Builder Base builders and that a village without B.O.T.O. still shows the appropriate count. Update the data format and handoff.

Risk: a missing export or a higher Builder Hall level alone cannot prove that B.O.T.O. was purchased. Keep old data usable and avoid fabricating a third lane.

## Approved upgrade picker and queue loot cards

- [x] Add resource, building type, and bidirectional cost/duration controls to both picker entry points, plus current balance and shortfall for each eligible upgrade.
- [x] Support a single Home Village resource update in the authenticated loot action and storage. Keep unentered currencies unset, preserve other balances/rates, and regenerate warning reminders.
- [x] Replace the dashboard forecast panel with expandable queue loot cards and keep the full loot/rates form available. Open the newly planned card on return from the picker. Preserve queue mutations and Builder Base support for costs.
- [x] Apply the migration locally and verify targeted regressions, the full suite, typecheck, lint, and the dashboard flow.

Risks: manual balance values are shared across cards for that resource; they are not reserved by planning. Historical explicit zero balances must remain zero. Unsupported currencies must never fall back to a Home Village balance.

## Dashboard station cards and level-specific artwork

Goal: integrate the reviewed station and upgrade cards into the signed-in village dashboard. Resolve each image from the saved game item ID and level.

- [x] Add a compact artwork manifest and server-side resolver under `apps/web/src/app/dashboard/` using the researched catalog. Prefer the direct Supercell Fan Kit selections. Verify provenance and permitted use before including community candidates. Record shared renders explicitly, and return no image when a match is missing or ambiguous. Include hero art where a verified level-specific or explicitly shared render is available.
- [x] Update `dashboard/page.tsx` and add a station panel. Read station levels from the saved export, including the Builder Huts, B.O.B.’s Hut, Laboratory, Pet House, and Blacksmith where present. Keep Builder Base and its existing lanes. Use keyboard-accessible station selection, a subtle selected-only scale change with reduced-motion support, and no decorative rings. Show a Goblin station only when supported by positive evidence. Keep unidentified extra running jobs accessible in the queue. Where the export groups hut copies without an assignment, use the saved lane assignment for the job and avoid inventing the physical hut's level.
- [x] Place the selected lane’s ongoing upgrade on the right at desktop widths and the next-upgrade card across the full width below. Use the saved running job’s target level for its image, and show the queued item's from and target levels side by side. Show Plan upgrade when the lane has no next item. Reuse the existing picker route and balance action. Keep cost, current balance, remaining loot and the balance editor visible in the next card. Preserve the existing timeline, reorder controls, queue writes and reminder behavior.
- [x] Add focused artwork and presentation regressions in `apps/web/test/`. Cover a Hero Hall 12 → 13 import, a level change on re-import, a queued Air Defense 16 → 17, different villages at the same level, shared and missing art, an idle lane, and an unidentified extra job. Verify the authenticated dashboard at 390 px and desktop width in both themes. Run the full checks and record the result in `HANDOFF.md`.
- [x] Integrate into the running project dashboard and verify the result there.
- [ ] Confirm the release with the owner, then isolate the necessary dashboard changes and verify them against public main before pushing.

Risks. The saved export can contain differently leveled copies without a physical-hut-to-lane mapping. Community file names and shared images have weaker evidence than direct Fan Kit entries. A source image can fail to load. Keep level and job text visible in all cases. The current checkout has no configured Git remote and contains unrelated changes.

## Laboratory and Pet House upgrade artwork and Blacksmith priorities

Goal: fill the artwork gaps inside the Home Village Laboratory and Pet House upgrade cards and give Blacksmith equipment its own instant-upgrade priority list on the main village dashboard.

- [x] Extend `apps/web/src/app/dashboard/upgrade-art.ts` and its catalog with reviewed troop, spell, siege machine, pet, and equipment artwork. Resolve the researched item by game ID, with explicit portrait/shared artwork and level text where appearances are shared. Keep the bounded artwork frames and generic fallback. Preserve existing Laboratory and Pet House scheduling.
- [x] Add a pinned source for per-level Hero Equipment costs, rarity, hero, and Town Hall/Blacksmith requirements in `scripts/` and `packages/core/src/static/`. Today's normalized equipment catalog is name-only. Verify Common, Epic, and Legendary costs, including upgrades using all three ores. Show a data gap for unsupported IDs instead of inferring costs or treating them as complete.
- [x] Derive Blacksmith-only picker options from the latest saved equipment levels, Town Hall, and Blacksmith level. List only owned, currently eligible equipment that has levels left and offer reachable target levels above the imported level. Exclude locked, maxed, and already-planned targets. Provide hero, rarity, and ore filters. Calculate multilevel costs from the currently imported level.
- [x] Add account-owned Blacksmith priority and ore-balance storage in `supabase/migrations/`, regenerate DB types, and add `packages/db/` access. Give each equipment item one editable target and position. Use an ownership-checked atomic mutation for add, remove, target and reorder actions. Keep this list separate from timed lanes, builder capacity, and reminder generation. Treat targets reached in a newer export as fulfilled without losing the saved priority if that import is undone.
- [x] In the existing Blacksmith selection on `apps/web/src/app/dashboard/`, put editable current Shiny, Glowy and Starry balances at the top alongside verified storage caps. Show unknown values when the export or reference data cannot supply them. Show priority #1 in the full-width Next upgrade card with its target level, per-ore cost and shortfall, a Ready in game state, and an Add equipment upgrade button that opens the dedicated picker. Show lower priorities below with drag-and-drop, keyboard reorder and move up/down buttons. Use the target as the ore goal and show the cost of the next single level if the total goal exceeds storage. The user finishes the upgrade in game, then re-imports to confirm it.
- [x] Test artwork lookup and fallback, cap and unlock filtering, cost calculations and unknown balances, cross-account isolation, concurrent reordering, import completion and undo. Verify phone and desktop interactions on the authenticated dashboard, apply migrations locally, run the full suite with zero skips, and update `HANDOFF.md` and `docs/DATA_FORMAT.md`.

Risks. The saved export includes equipment levels and has no ore-balance fields. The current artwork resolver covers buildings, traps and heroes, so the lab or pet facility can render while the project in its lane uses the generic icon. Equipment costs and gates change with game updates. Keep one pinned, verifiable source and preserve queue and reminder behavior during data refreshes. A GitHub push remains subject to the separate owner confirmation.

## Helper assignments on the village dashboard

- [x] Read the optional `helper_timer` from exports and resolve Builder’s Apprentice and Lab Assistant assignments from the relevant running jobs. Match only unique jobs and saved lanes. Keep missing cooldowns and unresolved assignments explicit.
- [x] Replace the Helpers strip with two aligned cards using the verified ClashKing portraits, levels, cooldowns, upgrade names and lane links. Leave Alchemist out of the strip.
- [x] Test old exports, recurring and active assignments, and ambiguous lane matches. Verify locally in Obscura and at phone and desktop widths.

## Main dashboard queue priorities

- [x] Remove the availability strip and account-wide loot/rates disclosure from village detail. Group queue cards into builders and specialist buildings. Show a seventh Home Village builder only when the export identifies a seventh builder hut or slot independently of ambiguous timing flags.
- [x] Reuse the saved three-item queue and reorder controls. Give current work and priorities 1–3 distinct colors, add target-level images, show local dates for queued starts and finishes, and flag sleep overlap only on ongoing work. Keep the timeline and dates synchronized when priorities move.
- [x] Check the full three-priority interaction on phone and desktop, verify the specialist lanes and hidden seventh builder, and run the full project checks.
