# Builder Base: research and build plan (2026-12-10)

Researched on Clash Ninja (owner's account, village #LR829QJQP, Builder Hall 10), in our
static data (ClashKingAssets 6da8ce8) and in the sample export. Clash Ninja numbers are a test
oracle only, never shipped as data (same rule as the Home Village Progress tab).

## Builders: 1 to 3, detectable from the export

| Builder | When | In the export |
|---|---|---|
| Master Builder | Always | — |
| O.T.T.O | Permanent second builder from Builder Hall 6 (Supercell, Builder Base 2.0 notes) | O.T.T.O's Outpost `1000078` in `buildings2` |
| B.O.T.O | Third builder, from B.O.T.O's Shack | B.O.T.O's Shack `1000047` in `buildings2` |

Today the app always assumes 2 Builder Base builders (`lanes.ts`, `bbBuilderCount ?? 2`).
Plan: count = 1 + (O.T.T.O's Outpost built and Builder Hall >= 6) + (B.O.T.O's Shack built),
with the user able to override it, like the Home Village builder count. The owner's village has
both, so 3, which matches Clash Ninja's "3/3".

Not confirmed: whether O.T.T.O counts while the Outpost itself is upgrading. Add to
OPEN_QUESTIONS when building.

## Star Laboratory

Builder Base troop research (`units2`) runs in the Star Laboratory, one at a time, separate from
the builders. It has its own lane, kind `bb_lab` ("Star Laboratory"), like the Home Village
laboratory (added 2026-12-11, OPEN_QUESTIONS #44).

## Clash Ninja sections (Builder Base Progress)

Defenses, Gear Ups, Traps, Army, Resources, Troops, Heroes, Walls, Planners, Stats.
For us (matching the Home Village decisions): drop Planners and Stats; Walls stays its own
planner tab.

Oracle for the owner's village (Clash Ninja, export of 10 Dec):

| Section | Items (one entry per copy) | Remaining |
|---|---|---|
| Defenses | Cannon 10,7,7 · Archer Tower 8,7,7 · Double Cannon 10,10,10 · Hidden Tesla 9,7,2 · Firecrackers 10,10,10,10,9 · Crusher 10,10 · Guard Post 9 · Air Bombs 10 · Multi Mortar 10 · O.T.T.O's Outpost 9 · Roaster 10 · Giant Cannon 10 · Mega Tesla 10 · Lava Launcher 10 · X-Bow 5/5 (caps 10 unless shown) | 101.13M gold, 17,852,400 s |
| Gear Ups | Double Cannon, Archer Tower, Multi Mortar: 1/1 (Home Village defenses geared up by the Master Builder) | complete |
| Traps | Push Trap 6,6,6,6,3 · Spring Trap 3,3,3,1,1,1 (cap 5) · Mine 6,6,6,6,4,1 · Mega Mine 7,6,2,1 | 47.88M gold, 12,756,600 s |
| Army | Builder Barracks 11/12 · Army Camp ×6 1/1 · Star Lab 10/10 · Reinforcement Camp ×2 1/1 · Healing Hut 6/6 · B.O.B Control 5/5 | 3M elixir, 432,000 s |
| Resources | Gold Mine 10,10,10 · Elixir Collector 10,9,7 · Gold Storage 10,10 · Elixir Storage 10,10 · Clock Tower 10 · Gem Mine 10 | 2.3M gold, 907,200 s |
| Troops | Raged Barbarian 14 · Sneaky Archer 12 · Boxer Giant 11 · Beta Minion 12 · Bomber 20 · Baby Dragon 14 · Cannon Cart 14 · Night Witch 15 · Drop Ship 16 · Power P.E.K.K.A 20 · Hog Glider 15 · Electrofire Wizard 0 (cap 20) | 249M elixir, 30,024,000 s |
| Heroes | Battle Machine 35/35 · Battle Copter 35/35 | complete |
| Walls | 180/180 built: 80 at level 7, 100 at level 10 | 192M, gold or elixir |

Clash Ninja's export is newer than the sample fixture; tests should pin our own fixture's
numbers and only use these as a cross-check.

Gear Ups: we don't parse any gear-up state from the export yet, and the static data has no
Builder Base gear-up items. Show them only if the data can be found; otherwise leave them out
and note it (rule: never invent game data).

## Build plan

1. Core: Builder Base builder count from the export (1–3) with override; `bb_lab` (Star
   Laboratory) lane for `units2` research; tests.
2. Core: `villageProgress` for the Builder Base: sections Defenses, Traps, Army, Resources,
   Troops, Heroes (Gear Ups only if data allows); caps from the Builder Hall; per-copy rows;
   tests against the fixture, cross-checked with the table above.
3. Web: the Builder Base card shows the same planner tabs (Upgrades, Progress, Walls, Speed-ups
   where they apply), with the same card on every tab, as on the Home Village.
4. Web: Builder Base walls (gold or elixir, 180 pieces) in the Walls tab.
5. Clock Tower boost and potion: show in Speed-ups if time allows; otherwise a follow-up.
