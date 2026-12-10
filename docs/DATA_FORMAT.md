# In-game export format

The export is one JSON object. This describes the fields we use, based on `tests/fixtures/sample-export.json`. Treat anything not listed here as optional and unknown. Pass it through, don't crash on it.

## Top level

| Field | Type | Meaning |
|---|---|---|
| `tag` | string | Player tag, e.g. `#LR829QJQP`. The account key. |
| `timestamp` | int | Unix seconds when the export was made. **Every timer is relative to this.** |
| `helpers` | array | Builder's Apprentice, Lab Assistant, etc. |
| `guardians` | array | Guardian levels (ID prefix 107). |
| `buildings`, `traps`, `decos`, `obstacles` | array | Home Village. |
| `units`, `siege_machines`, `spells` | array | Home Village research (lab). |
| `heroes`, `pets`, `equipment` | array | Home Village. |
| `buildings2`, `traps2`, `units2`, `heroes2`, ... | array | Builder Base (the `2` suffix). |
| `house_parts`, `skins`, `sceneries`, `emotes`, `boosts` | various | Cosmetic. Ignore in v1. |

## Entry shapes

```jsonc
// Grouped entry: cnt copies at this level, nothing running
{"data": 1000004, "lvl": 17, "cnt": 6}

// Running upgrade: one item, listed SEPARATELY from the grouped entries
{"data": 1000003, "lvl": 19, "timer": 586065}

// Flags seen on running entries
{"data": 1000071, "lvl": 12, "timer": 411369, "helper_recurrent": true} // helper (apprentice/assistant) assigned
{"data": 1000079, "lvl": 3,  "timer": 466713, "extra": true}            // meaning unconfirmed: treat as a normal builder lane, flag it, add to OPEN_QUESTIONS.md
{"data": 1000013, "lvl": 18, "gear_up": 1}                              // geared-up variant, no timer

// Helpers
{"data": 93000000, "lvl": 5, "helper_cooldown": 5252} // ready again at timestamp + 5252 s
```

### Timer rules
- `finish_at = timestamp + timer` (both in seconds, UTC).
- An entry with a `timer` is upgrading **from `lvl` to `lvl + 1`**. Show "L19 → 20".
- Running entries appear once each, apart from the grouped `cnt` entries.
- A timer in `buildings`, `heroes` or `traps` = a home builder lane. In `units`, `spells` or `siege_machines` = the lab lane. In `pets` = the pet house lane. In `buildings2`, `heroes2` or `traps2` = a Builder Base lane. Timers in `guardians`, `equipment` or `units2` have no lane yet (kept with a warning, see OPEN_QUESTIONS #8).
- Walls (ID `1000010`) never have builder lanes in our model. Ignore wall timers if they ever appear, but log them.
- `1000097` has nested `types[].modules[]` with no timers (Crafted Defense style). Parse it without crashing and skip it for lanes.

### Helper assignments

The dashboard uses `helper_recurrent` to mark a job with Keep assigned enabled. A valid optional `helper_timer` reports seconds remaining in the current shift from the export timestamp. Match the Builder’s Apprentice only to Home Village builder jobs and the Lab Assistant only to laboratory jobs. A saved lane link requires a unique match on lane kind, item ID, from-level, and finish time. An absent or ambiguous signal leaves the assignment unavailable. The helper fields do not change the saved upgrade finish time.

### Worked example (sample fixture, export Mon 7 Dec 2026 14:01:25 IST)

| Section | ID | lvl | timer (s) | Finishes (IST) | Flags |
|---|---|---|---|---|---|
| buildings | 1000071 | 12 | 411369 | Sat 12 Dec 08:17 | helper_recurrent |
| buildings | 1000079 | 3 | 466713 | Sat 12 Dec 23:39 | extra |
| buildings | 1000003 | 19 | 586065 | Mon 14 Dec 08:49 | |
| buildings | 1000107 | 1 | 707783 | Tue 15 Dec 18:37 | |
| buildings | 1000108 | 1 | 773591 | Wed 16 Dec 12:54 | |
| buildings | 1000003 | 19 | 950156 | Fri 18 Dec 13:57 | |
| buildings | 1000108 | 1 | 1052364 | Sat 19 Dec 18:20 | |
| units | 4000132 | 4 | 219066 | Thu 10 Dec 02:52 | helper_recurrent |
| pets | 73000011 | 12 | 78242 | Tue 8 Dec 11:45 | |
| buildings2 | 1000078 | 8 | 63893 | Tue 8 Dec 07:46 | |
| helpers | 93000000 | 5 | cooldown 5252 | Mon 7 Dec 15:28 | |
| helpers | 93000001 | 4 | cooldown 5252 | Mon 7 Dec 15:28 | |

Use this table as the expected output in parser tests. Note the duplicate IDs (`1000003` ×2 and `1000108` ×2): they are separate lanes.

## ID prefixes (from the fixture; verify against static data)

| Prefix | Category |
|---|---|
| 1000xxx | Buildings (`1000010` = walls, `1000015` = builder's huts, `1000001` = Town Hall) |
| 4000xxx | Troops and siege machines |
| 8000xxx | Obstacles |
| 12000xxx | Traps |
| 18000xxx | Decorations |
| 26000xxx | Spells |
| 28000xxx | Heroes |
| 73000xxx | Pets |
| 90000xxx | Hero equipment |
| 93000xxx | Helpers: 93000000 Builder’s Apprentice, 93000001 Lab Assistant, 93000002 Alchemist (ClashKing). Static data keeps each level’s gem cost, TH requirement and speed multiplier |
| 107000xxx | Guardians |

Town Hall level = the `lvl` of the `1000001` entry. Builder Hall level = the `lvl` of `1000034` in `buildings2`. Home builder hut count = `cnt` of `1000015` (Builder's Hut) + `cnt` of `1000064` (B.O.B's Hut). The default builder count is `max(hut count, running home jobs)`, since temporary builders can exceed the huts.

## Static game data (names, costs, times, TH requirements)

Use a community data set. **Don't hand-write tables.** Options, in order of preference:
1. The ClashKing static data (used by the Clash Max planner). Find the current repo or URL and check that its IDs match the export's `data` IDs.
2. The npm package `clash-of-clans-data` (github.com/chiefpansancolt/clash-of-clans-data): typed JSON for all bases.

`pnpm data:sync` downloads the chosen source into `packages/core/data/static.json` with a version and date. Core builds a lookup `id → { name, category, levels: [{ level, cost, resource, durationSec, thRequired }] }`. Write a test that every ID with a timer in the fixture resolves to a name. If one doesn't, report it in `OPEN_QUESTIONS.md`.

Costs and times can change with balance updates and seasonal boosts. Show a "data version" in the footer and let the user override cost and duration on a queue item.

## Blacksmith priorities

Equipment entries in `equipment[]` contribute owned item IDs and their saved levels. The installed Blacksmith level comes from building ID `1000070`. The export fixture does not contain Shiny, Glowy, or Starry Ore balances. The dashboard stores manually entered balances per account, with an empty field meaning unknown and an explicit zero preserved. The storage cap table comes from the [COC Wiki Blacksmith level table](https://cocwiki.com/buildings/blacksmith).

Run `pnpm exec tsx scripts/sync-equipment.ts` to regenerate the pinned equipment cost catalog. It normalizes level prices from [Goblins Farm](https://github.com/GoblinsFarm/clash-of-clans-data) (CC BY 4.0, game build 19.32.5), cross-references names with the existing catalog's game IDs, and groups identical cost tables. Items without a verified export ID are unavailable in the picker.

Equipment priorities have no duration or reminder. A stored goal is fulfilled when the latest export reports a level at or above its target. Fulfilled goals stay in storage so an import undo can reveal them again. The app keeps the reported ore balances until the user edits them.
