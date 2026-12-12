import type { ReferenceEvent, MappingResult } from "seqloom/host";
export type Status = MappingResult["status"];
export class CoordinateHub {
  private listeners = new Map<string, (e: ReferenceEvent) => void>();
  private anchors = new Map<string, string>();
  private status: (id: string, status: Status) => void;
  constructor(status: (id: string, status: Status) => void) {
    this.status = status;
  }
  bind(id: string, receive: (e: ReferenceEvent) => void, hash?: string) {
    this.listeners.set(id, receive);
    if (hash) this.anchors.set(id, hash);
    return () => {
      this.listeners.delete(id);
      this.anchors.delete(id);
    };
  }
  report(id: string, status: Status) {
    this.status(id, status);
  }
  emit(id: string, event: ReferenceEvent) {
    if (event.anchorSpace !== "bio.seq.ref@1" || !this.listeners.has(id)) return;
    if (new Set(this.anchors.values()).size > 1) {
      for (const key of this.listeners.keys()) this.report(key, "stale");
      return;
    }
    this.report(id, "mapped");
    for (const [target, receive] of this.listeners) if (target !== id) receive(event);
  }
  select(id: string, pos: number) {
    if (!Number.isSafeInteger(pos) || pos < 1) return this.report(id, "unmapped");
    this.emit(id, { anchorSpace: "bio.seq.ref@1", keys: [pos], intent: "focus" });
  }
}
