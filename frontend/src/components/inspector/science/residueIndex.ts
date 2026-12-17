export function residueIndex(entries: [number, string][]) {
  const refs = new Map<number, string[]>(),
    locals = new Map<string, number[]>();
  const seen = new Map<number, Set<string>>();
  for (const [ref, key] of entries) {
    if (!seen.has(ref)) seen.set(ref, new Set());
    if (seen.get(ref)!.has(key)) continue;
    seen.get(ref)!.add(key);
    if (!refs.has(ref)) refs.set(ref, []);
    if (!locals.has(key)) locals.set(key, []);
    refs.get(ref)!.push(key);
    locals.get(key)!.push(ref);
  }
  function unique(ref: number, key: string) {
    const forward = refs.get(ref),
      reverse = locals.get(key);
    return (
      forward?.length === 1 && forward[0] === key && reverse?.length === 1 && reverse[0] === ref
    );
  }
  return { refs, locals, unique };
}
