import type { ReferenceEvent, MappingResult } from "seqloom/host";
export type Status = MappingResult["status"] | "unverified" | undefined;
type Subscriber = {
  receive: (e: ReferenceEvent) => void;
  hash: string;
  invalid: boolean;
  outcome?: Status;
};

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
  // A local pick with no reference coordinate supersedes the shared selection.
  // A target failing to display a valid coordinate only reports its own outcome.
  rejectSource(id: string, status: "unmapped" | "ambiguous") {
    if (this.clearing || !this.listeners.has(id)) return;
    this.invalidate(id);
    this.report(id, status);
  }
  invalidate(preserveLocal?: string) {
    if (this.clearing) return;
    const hadSelection = !!this.current;
    this.current = undefined;
    this.clearing = true;
    try {
      for (const [id, member] of this.listeners) {
        member.outcome = undefined;
        if (hadSelection && id !== preserveLocal)
          member.receive({ anchorSpace: "bio.seq.ref@1", intent: "clear", keys: [] });
      }
    } finally {
      this.clearing = false;
    }
    this.refresh();
  }
  private display(member: Subscriber) {
    return member.outcome === "mapped" && (!this.current || this.listeners.size < 2)
      ? undefined
      : member.outcome;
  }
  private refresh() {
    const stale = this.blocked();
    for (const [id, member] of this.listeners)
      this.status(id, stale ? "stale" : this.display(member));
  }
  bind(id: string, receive: Subscriber["receive"], hash: string) {
    const member = { receive, hash, invalid: false };
    this.listeners.set(id, member);
    if (this.blocked() || (this.current && this.current.hash !== hash)) this.invalidate();
    else if (this.current) receive({ ...this.current.event, intent: "select" });
    this.refresh();
    return () => {
      if (this.listeners.get(id) !== member) return;
      this.listeners.delete(id);
      this.status(id, undefined);
      if (!this.listeners.size) this.current = undefined;
      this.refresh();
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
    if (!member) {
      this.status(id, status);
      return;
    }
    member.outcome = status;
    this.status(id, this.blocked() ? "stale" : this.display(member));
  }
  emit(id: string, event: ReferenceEvent) {
    if (this.clearing) return;
    if (event.anchorSpace !== "bio.seq.ref@1" || !this.listeners.has(id)) return;
    if (this.blocked()) {
      this.refresh();
      return;
    }
    if (event.intent === "clear") {
      this.invalidate();
      return;
    }
    this.current = { hash: this.listeners.get(id)!.hash, event };
    for (const [key, member] of this.listeners) member.outcome = key === id ? "mapped" : undefined;
    this.refresh();
    for (const [target, member] of this.listeners) {
      if (!this.current) break;
      if (target !== id) member.receive(event);
    }
  }
  select(id: string, pos: number) {
    if (!Number.isSafeInteger(pos) || pos < 1) return this.rejectSource(id, "unmapped");
    this.emit(id, { anchorSpace: "bio.seq.ref@1", keys: [pos], intent: "focus" });
  }
}
