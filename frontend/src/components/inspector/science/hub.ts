import type { ReferenceEvent, MappingResult } from "seqloom/host";
export type Status = MappingResult["status"] | "unverified" | undefined;
type Subscriber = { receive: (e: ReferenceEvent) => void; hash: string; invalid: boolean };

export class CoordinateHub {
  private listeners = new Map<string, Subscriber>();
  private status: (id: string, status: Status) => void;
  constructor(status: (id: string, status: Status) => void) {
    this.status = status;
  }
  private blocked() {
    const members = [...this.listeners.values()];
    return members.some((m) => m.invalid || m.hash !== members[0]?.hash);
  }
  private current?: { hash: string; event: ReferenceEvent };
  private clearing = false;
  invalidate() {
    if (this.clearing) return;
    const hadSelection = !!this.current;
    this.current = undefined;
    this.clearing = true;
    try {
      if (hadSelection)
        for (const member of this.listeners.values())
          member.receive({ anchorSpace: "bio.seq.ref@1", intent: "clear", keys: [] });
    } finally {
      this.clearing = false;
    }
    this.reset();
  }
  private reset() {
    const stale = this.blocked();
    for (const id of this.listeners.keys()) this.status(id, stale ? "stale" : undefined);
  }
  bind(id: string, receive: Subscriber["receive"], hash: string) {
    const member = { receive, hash, invalid: false };
    this.listeners.set(id, member);
    if (this.blocked() || (this.current && this.current.hash !== hash)) this.invalidate();
    else if (this.current) receive({ ...this.current.event, intent: "select" });
    else this.reset();
    return () => {
      if (this.listeners.get(id) !== member) return;
      this.listeners.delete(id);
      this.status(id, undefined);
      if (!this.listeners.size) this.current = undefined;
      if (this.listeners.size < 2 || !this.current) this.reset();
    };
  }
  report(id: string, status: Status) {
    if (this.clearing) return;
    const member = this.listeners.get(id);
    if (member && (status === "stale" || (member.invalid && status === "mapped"))) {
      member.invalid = status === "stale";
      this.invalidate();
      return;
    }
    this.status(
      id,
      member && this.blocked()
        ? "stale"
        : status === "mapped" && this.listeners.size < 2
          ? undefined
          : status,
    );
  }
  emit(id: string, event: ReferenceEvent) {
    if (this.clearing) return;
    if (event.anchorSpace !== "bio.seq.ref@1" || !this.listeners.has(id)) return;
    if (this.blocked()) {
      this.reset();
      return;
    }
    if (event.intent === "clear") {
      this.invalidate();
      return;
    }
    this.current = { hash: this.listeners.get(id)!.hash, event };
    this.status(id, this.listeners.size > 1 ? "mapped" : undefined);
    for (const [target, member] of this.listeners) {
      if (!this.current) break;
      if (target !== id) member.receive(event);
    }
  }
  select(id: string, pos: number) {
    if (!Number.isSafeInteger(pos) || pos < 1) return this.report(id, "unmapped");
    this.emit(id, { anchorSpace: "bio.seq.ref@1", keys: [pos], intent: "focus" });
  }
}
