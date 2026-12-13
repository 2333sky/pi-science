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
  private reset() {
    const stale = this.blocked();
    for (const id of this.listeners.keys()) this.status(id, stale ? "stale" : undefined);
  }
  bind(id: string, receive: Subscriber["receive"], hash: string) {
    const member = { receive, hash, invalid: false };
    this.listeners.set(id, member);
    this.reset();
    return () => {
      if (this.listeners.get(id) !== member) return;
      this.listeners.delete(id);
      this.status(id, undefined);
      this.reset();
    };
  }
  report(id: string, status: Status) {
    const member = this.listeners.get(id);
    if (member && (status === "stale" || (member.invalid && status === "mapped"))) {
      member.invalid = status === "stale";
      this.reset();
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
    if (event.anchorSpace !== "bio.seq.ref@1" || !this.listeners.has(id)) return;
    if (this.blocked()) {
      this.reset();
      return;
    }
    if (this.listeners.size < 2) {
      this.status(id, undefined);
      return;
    }
    this.status(id, event.intent === "clear" ? undefined : "mapped");
    for (const [target, member] of this.listeners) if (target !== id) member.receive(event);
    if (event.intent === "clear") this.reset();
  }
  select(id: string, pos: number) {
    if (!Number.isSafeInteger(pos) || pos < 1) return this.report(id, "unmapped");
    this.emit(id, { anchorSpace: "bio.seq.ref@1", keys: [pos], intent: "focus" });
  }
}
