import { it, expect } from "vitest";
import { residueIndex } from "./residueIndex";
it("requires a unique mapping in both directions and coalesces duplicate records", () => {
  const index = residueIndex([
    [42, "A"],
    [43, "A"],
    [44, "B"],
    [44, "C"],
    [45, "D"],
    [45, "D"],
  ]);
  for (const [ref, keys] of index.refs)
    for (const key of keys) expect(index.unique(ref, key)).toBe(ref === 45);
  for (const [key, refs] of index.locals)
    for (const ref of refs) expect(index.unique(ref, key)).toBe(key === "D");
  expect(index.refs.get(45)).toEqual(["D"]);
  expect(index.locals.get("D")).toEqual([45]);
});
