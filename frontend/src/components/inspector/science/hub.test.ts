import { it, expect, vi } from "vitest";
import { CoordinateHub } from "./hub";
import { previewKindForName } from "@/lib/artifacts/artifacts";
it("keeps ambiguous FASTA in text preview", () => {
  for (const ext of ["A3M", "aln", "sto", "afa", "stockholm"])
    expect(previewKindForName("sample." + ext)).toBe("msa");
  expect(previewKindForName("sample.fasta")).toBe("text");
});
it("routes one-based positions without echoes and refuses mismatched anchors", () => {
  const status = vi.fn(),
    msa = vi.fn(),
    mol = vi.fn(),
    table = vi.fn();
  const hub = new CoordinateHub(status);
  hub.bind("msa", msa, "a");
  hub.bind("table", table);
  const off = hub.bind("mol", mol, "b");
  hub.select("table", 2);
  expect(msa).not.toHaveBeenCalled();
  expect(status).toHaveBeenCalledWith("mol", "stale");
  off();
  hub.bind("mol", mol, "a");
  hub.select("table", 2);
  expect(msa).toHaveBeenCalledWith({ anchorSpace: "bio.seq.ref@1", keys: [2], intent: "focus" });
  expect(mol).toHaveBeenCalledTimes(1);
  expect(table).not.toHaveBeenCalled();
  hub.select("msa", 0);
  expect(table).not.toHaveBeenCalled();
});
