import { describe, expect, test } from "vitest";
import { buildLanes } from "../src/lanes";
import { parseExport } from "../src/parse";
import { queueOptions } from "../src/queue";
import { STAR_LABORATORY_ID, staticData } from "../src/staticData";
import { fixtureJson, parsedFixture } from "./fixture";

const parsed = parsedFixture();

/** The sample export with its JSON changed by `edit`. */
function exportWith(edit: (json: Record<string, unknown[]>) => void) {
  const json = structuredClone(fixtureJson) as Record<string, unknown[]>;
  edit(json);
  const r = parseExport(JSON.stringify(json));
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

describe("Star Laboratory lane", () => {
  test("every account gets one, labelled Star Laboratory", () => {
    const lab = buildLanes(parsed, staticData).lanes.filter((l) => l.kind === "bb_lab");
    expect(lab).toEqual([
      { key: "bb_lab:1", kind: "bb_lab", slot: 1, label: "Star Laboratory", current: null },
    ]);
  });

  test("running Builder Base research fills it, on the game's level scale", () => {
    const running = exportWith((json) => {
      const hog = json.units2!.find((u) => (u as { data: number }).data === 4000070) as {
        timer?: number;
      };
      hog.timer = 3600;
    });
    const job = running.jobs.find((j) => j.itemId === 4000070)!;
    expect(job).toMatchObject({ laneKind: "bb_lab", village: "builder", fromLevel: 15 });
    const [lab] = buildLanes(running, staticData).lanes.filter((l) => l.kind === "bb_lab");
    expect(lab!.current).toMatchObject({ name: "Hog Glider", fromLevel: 15, toLevel: 16 });
  });
});

describe("Builder Base research options", () => {
  const options = queueOptions(parsed, staticData, "bb_lab", []);
  const option = (name: string) => options.find((o) => o.name === name);

  test("troops level up from their game level, maxed ones are left out", () => {
    // Hog Glider is L15 in game (the data's L1); its next step is 16.
    expect(option("Hog Glider")).toMatchObject({
      fromLevel: 15,
      targetLevel: 16,
      resource: "builder_elixir",
    });
    expect(option("Baby Dragon")).toMatchObject({ fromLevel: 14, targetLevel: 15 });
    expect(option("Bomber")).toBeUndefined(); // 20/20
    expect(option("Power P.E.K.K.A")).toBeUndefined(); // 20/20
  });

  test("the Star Laboratory level gates research", () => {
    const lowLab = {
      ...parsed,
      instances: parsed.instances.map((i) =>
        i.itemId === STAR_LABORATORY_ID ? { ...i, level: 8 } : i,
      ),
    };
    const names = queueOptions(lowLab, staticData, "bb_lab", []).map((o) => o.name);
    // Hog Glider's 15→16 needs Star Laboratory 10.
    expect(names).not.toContain("Hog Glider");
    expect(names.length).toBeLessThan(options.length);
  });

  test("Builder Base heroes stay on the builders, on the 1–35 scale", () => {
    expect(staticData.lookup(28000005)!.levels.at(-1)!.level).toBe(35);
    expect(staticData.lookup(28000005)!.levels[0]!.level).toBe(15);
    expect(queueOptions(parsed, staticData, "bb_lab", []).every((o) => o.itemId !== 28000005)).toBe(
      true,
    );
  });
});
