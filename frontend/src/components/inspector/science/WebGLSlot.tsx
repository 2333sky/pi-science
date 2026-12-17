import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { flushSync } from "react-dom";
import type { MoleculeStylePreset, MolstarViewerHandle } from "@/lib/viewers/molstar";
import type { Camera } from "molstar/lib/mol-canvas3d/camera";
interface Lease {
  visible: () => boolean;
  preset?: MoleculeStylePreset;
  handle?: MolstarViewerHandle;
  camera?: Camera.Snapshot;
  suspend: () => Promise<void>;
}
export const LeaseContext = createContext<Lease | null>(null);
export async function boundedCapture(capture: Promise<string>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      capture,
      new Promise<string>((resolve) => {
        timer = setTimeout(() => resolve(""), 1000);
      }),
    ]);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
const active = new Set<Lease>();
let queue = Promise.resolve();
export function WebGLSlot({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [state, setState] = useState<"waiting" | "active" | "paused">("waiting");
  const [image, setImage] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const [lease] = useState<Lease>(() => ({
    visible: () => !!root.current?.getClientRects().length,
    async suspend() {
      let frame = "";
      try {
        lease.camera = lease.handle?.viewer?.plugin.canvas3d?.camera.getSnapshot();
        frame = lease.handle
          ? await boundedCapture(lease.handle.captureImage())
          : (root.current?.querySelector("canvas")?.toDataURL() ?? "");
      } catch {
        /* A lost canvas still needs to release its slot. */
      }
      if (root.current)
        flushSync(() => {
          setImage(frame);
          setState("paused");
        });
    },
  }));
  const activate = useCallback(() => {
    queue = queue
      .catch(() => {
        /* A failed disposal must not block other slots. */
      })
      .then(async () => {
        if (!lease.visible() || active.has(lease)) return;
        if (active.size >= 3) {
          const oldest =
            [...active].find((slot) => !slot.visible()) ?? active.values().next().value!;
          try {
            await oldest.suspend();
          } finally {
            active.delete(oldest);
          }
        }
        if (lease.visible()) {
          active.add(lease);
          setState("active");
        }
      });
  }, [lease]);
  useEffect(() => {
    let visible = false;
    const check = () => {
      const next = lease.visible();
      if (next && !visible) activate();
      visible = next;
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    observer?.observe(root.current!);
    check();
    return () => {
      observer?.disconnect();
      active.delete(lease);
    };
  }, [lease, activate]);
  return (
    <div
      className="relative h-full"
      ref={root}
      onPointerDownCapture={() => {
        if (active.delete(lease)) active.add(lease);
      }}
    >
      {state === "active" ? (
        <LeaseContext.Provider value={lease}>{children}</LeaseContext.Provider>
      ) : state === "paused" ? (
        <button className="h-full w-full" onClick={activate}>
          {image && <img className="max-h-[85%] object-contain" alt="" src={image} />}
          {t("science.resume")}
        </button>
      ) : (
        t("filePreview.loading")
      )}
    </div>
  );
}
