# Open questions

Gaps, contradictions and ambiguities found in the docs and the sample export. Each one has the current defensive choice. Update an entry when it is answered.

1. **Builder count vs huts.** `1000015` (Builder's Hut) has `cnt: 5`, but the fixture has 7 running home-builder jobs. DATA_FORMAT's rule "builder hut count = `cnt` of `1000015`" would undercount. Current choice: `builderCount = max(hutCount, runningHomeJobs)`, and the user can override it (F2). Open: where do the other 2 builders come from (B.O.B's builder, a Goblin Builder, the `extra` job)?
2. **`extra: true` (1000079 L3).** Meaning unconfirmed. Treated as a normal builder lane with `flags.extra = true`. It may mark a temporary or extra builder, which would matter for reconciliation.
3. **`helper_recurrent` and finish time.** With an Apprentice or Lab Assistant assigned, the job may finish earlier than `timestamp + timer`. Does the export timer already account for that? Current choice: use the raw timer, keep the flag. Reconciliation (F7) corrects it on re-sync.
4. **Helper with no cooldown.** `93000002` (L7) has no `helper_cooldown`. Is it ready now, or a helper with no cooldown concept? Current choice: a helper lane in state "ready", no reminder until confirmed.
5. **Minute display truncates.** The DATA_FORMAT table floors to the minute (23:39:58 shows as 23:39, 08:49:10 as 08:49). The formatter floors, and a test locks this in.
6. **Instance identity for duplicates.** The export has no instance IDs. For example, `1000003` has 2 running at L19 plus a grouped `cnt: 2` at L19. The parser expands counts into numbered instances so the "two copies are separate items" rule in F3 works. Their order across re-syncs is not stable. F7 pairs them by closest finish time.
7. **Village scope of IDs.** `1000xxx` IDs appear in both `buildings` and `buildings2` (e.g. `1000078`). Is static data keyed globally or per village? To be settled when choosing the data source.
8. **Sections with no lane mapping.** `guardians` (107xxx), `equipment` (90xxx), `units2`, `traps`, `traps2` are not in the timer→lane rules. If a timer appears there, it is kept as an "unmapped" warning instead of being dropped. Open: do guardians use a builder?
9. **Hero upgrades.** Home heroes (`heroes`) use builder lanes per DATA_FORMAT; Builder Base heroes (`heroes2`) use Builder Base lanes. The fixture has no running heroes, so this is untested against real data.
10. **`thRequired` for lab and pet levels.** Research is gated by Laboratory level and pets by Pet House level, not TH. The static schema needs a generic requirement field. Matters in Phase 3 (picker).
11. **Lane numbering stability.** Builders are numbered by `finishAt` at import. After a re-sync, "Builder 3" in older Telegram messages could point at a different job. Proposal: a lane's slot is fixed once created, and only new lanes are numbered by finish time (Phase 6).
12. **Gate vs runtime for missing IDs.** In Phase 1, an unresolved *timer* ID stops the work (kickoff prompt). At runtime, CLAUDE.md rule 4 applies (`Unknown (ID n)` plus a log entry). They don't conflict; both are recorded here.
13. **Process.** ROADMAP plans Phase 0 as Sonnet in its own session; the kickoff runs Phases 0 and 1 together on Opus. Fine. The docs say "repo root", but they live in `builderqueue/`, which is now the repo root.
14. **Static data freshness.** Balance patches and seasonal boosts change costs and times. `static.json` records source, version and date, the footer shows them (Phase 3), and the user can override cost and duration per queue item.
