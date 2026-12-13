import { StructureElement, StructureProperties, Unit } from "molstar/lib/mol-model/structure";
import { OrderedSet, SortedArray } from "molstar/lib/mol-data/int";
import type { MolstarViewerHandle } from "@/lib/viewers/molstar";
import { residueMapSchema } from "@pi-science/contracts/workbench";
import type { CoordinateHub } from "./hub";
import { readBytes, type Observe } from "./data";

export async function linkStructure(
  handle: MolstarViewerHandle,
  hub: CoordinateHub,
  id: string,
  url: string,
  text: string,
  signal: AbortSignal,
  observe?: Observe,
) {
  const input = await readBytes(url, signal, "mapping", observe);
  const mapping = residueMapSchema.parse(JSON.parse(new TextDecoder().decode(input)));
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  signal.throwIfAborted();
  if (hash !== mapping.sourceSha256) return hub.report(id, "stale");
  const plugin = handle.viewer.plugin;
  const structure = plugin.managers.structure.hierarchy.current.structures[0]?.cell.obj?.data;
  if (!structure) return hub.report(id, "unmapped");
  const key = (chain: string, n: number, ins: string) => JSON.stringify([chain, n, ins.trim()]);
  const refs = new Map<number, string[]>(),
    locals = new Map<string, number[]>();
  for (const { ref, local } of mapping.entries) {
    const k = key(local.chain, local.authSeq, local.insCode);
    if (!refs.has(ref)) refs.set(ref, []);
    if (!locals.has(k)) locals.set(k, []);
    refs.get(ref)!.push(k);
    locals.get(k)!.push(ref);
  }
  const loc = StructureElement.Location.create(structure);
  const residueKey = (unit: Unit, index: number) => {
    loc.unit = unit;
    loc.element = unit.elements[index]!;
    return key(
      StructureProperties.chain.auth_asym_id(loc),
      StructureProperties.residue.auth_seq_id(loc),
      StructureProperties.residue.pdbx_PDB_ins_code(loc),
    );
  };
  const byKey = new Map<string, { unit: Unit; indices: number[] }>();
  const duplicates = new Set<string>();
  for (const unit of structure.units) {
    if (!Unit.isAtomic(unit)) continue;
    for (let i = 0; i < unit.elements.length; i++) {
      const k = residueKey(unit, i);
      if (!locals.has(k)) continue;
      const group = byKey.get(k);
      if (group && group.unit !== unit) {
        duplicates.add(k);
        continue;
      }
      if (group) group.indices.push(i);
      else byKey.set(k, { unit, indices: [i] });
    }
  }
  const clicks = plugin.behaviors.interaction.click.subscribe(({ current }) => {
    const loci = current.loci;
    if (!StructureElement.Loci.is(loci)) return;
    const first = loci.elements[0];
    if (!first || !Unit.isAtomic(first.unit)) return;
    if (
      loci.elements.length !== 1 ||
      residueKey(first.unit, OrderedSet.start(first.indices)) !==
        residueKey(first.unit, OrderedSet.max(first.indices))
    )
      return hub.report(id, "ambiguous");
    const k = residueKey(first.unit, OrderedSet.start(first.indices));
    const matches = locals.get(k);
    if (!matches) return hub.report(id, "unmapped");
    if (matches.length !== 1 || duplicates.has(k)) return hub.report(id, "ambiguous");
    hub.select(id, matches[0]!);
  });
  const off = hub.bind(
    id,
    (event) => {
      const manager = plugin.managers.interactivity.lociSelects;
      manager.deselectAll();
      if (event.intent === "clear") return;
      const keys = refs.get(Number(event.keys[0]));
      if (!keys) return hub.report(id, "unmapped");
      const k = keys[0]!;
      if (keys.length !== 1 || event.keys.length !== 1 || duplicates.has(k))
        return hub.report(id, "ambiguous");
      const group = byKey.get(k);
      if (!group) return hub.report(id, "unmapped");
      const loci = StructureElement.Loci(structure, [
        {
          unit: group.unit,
          indices: OrderedSet.ofSortedArray(
            SortedArray.ofSortedArray(group.indices as StructureElement.UnitIndex[]),
          ),
        },
      ]);
      manager.selectOnly({ loci }, false);
      if (event.intent === "focus") plugin.managers.camera.focusLoci(loci);
      hub.report(id, "mapped");
    },
    mapping.anchorSha256,
  );
  signal.addEventListener(
    "abort",
    () => {
      off();
      clicks.unsubscribe();
    },
    { once: true },
  );
}
