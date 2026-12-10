import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Timeline } from "../src/app/dashboard/timeline";

const bar = (startAt: number, endAt: number, label: string) => ({
  startAt,
  endAt,
  label,
  color: "bg-emerald-500",
});

test("hides a plan bar with one segment, which would read as finished", () => {
  expect(renderToStaticMarkup(createElement(Timeline, { bars: [bar(0, 100, "Ongoing")] }))).toBe(
    "",
  );
});

test("draws each segment of a plan with two or more", () => {
  const html = renderToStaticMarkup(
    createElement(Timeline, { bars: [bar(0, 100, "Ongoing"), bar(100, 300, "Priority 1")] }),
  );
  expect(html).toContain('title="Ongoing"');
  expect(html).toContain('title="Priority 1"');
});
