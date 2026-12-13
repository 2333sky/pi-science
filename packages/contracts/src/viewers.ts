export const viewers = {
  msa: ["a3m", "afa", "aln", "clustal", "clw", "sto", "stockholm", "msa"],
  table: ["csv", "tsv"],
  molecule: [
    "mol",
    "mol2",
    "sdf",
    "smi",
    "smiles",
    "cif",
    "mcif",
    "mmcif",
    "pdb",
    "pqr",
    "xyz",
    "cube",
  ],
  mesh: ["stl", "obj", "ply", "gltf", "glb"],
  fits: ["fits", "fit", "fts"],
  genome: ["bed", "bedgraph", "bdg", "gff", "gff3", "gtf", "vcf"],
  dos: ["dos", "doscar"],
  bands: ["eigenval"],
  qcode: ["qcode"],
  anomaly: ["anom"],
  phase: ["phase"],
} as const;
export type ScienceKind = keyof typeof viewers;
export function scienceKind(path: string): ScienceKind | undefined {
  const base = path.split("/").pop()!.toLowerCase();
  const ext = /^(doscar|eigenval)(\.|$)/.test(base) ? base.split(".")[0]! : base.split(".").pop()!;
  return (Object.keys(viewers) as ScienceKind[]).find((k) =>
    (viewers[k] as readonly string[]).includes(ext),
  );
}

export const viewerInput: Record<ScienceKind, "bytes" | "text" | "url"> = {
  msa: "url",
  table: "text",
  molecule: "text",
  mesh: "bytes",
  fits: "bytes",
  genome: "text",
  dos: "bytes",
  bands: "bytes",
  qcode: "text",
  anomaly: "text",
  phase: "text",
};
export function isScienceKind(kind: string): kind is ScienceKind {
  return Object.hasOwn(viewers, kind);
}

export const inputLimitMiB = { msa: 128, density: 96, mapping: 16, text: 32, bytes: 64 } as const;
export function inputKind(kind: ScienceKind) {
  const load = viewerInput[kind];
  return load === "url" ? "msa" : load;
}
